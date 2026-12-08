// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

const (
	bjtBetaR = 1.0
	bjtLeakG = 1e-12
	bjtCE0G  = 1e-12
)

// BJT models NPN and PNP bipolar junction transistors using Falstad/SPICE Ebers-Moll + Early effect.
type BJT struct {
	BaseElement
	Pol          float64 // +1 for NPN, -1 for PNP
	Beta         float64
	VbeOn        float64
	VceSat       float64
	PcMax        float64
	EarlyVoltage float64 // Optional VAF override (V); 0 uses AssumptionRealistic default
	Cpi          float64 // Phase 2 hook: base-emitter capacitance (F)
	Cmu          float64 // Phase 2 hook: base-collector Miller capacitance (F)

	vbeOp      float64
	vbcOp      float64
	semiRegion int8
}

type bjtMem struct {
	vbeOp      float64
	vbcOp      float64
	semiRegion int8
}

// NewBJT constructs a BJT (n0=Base, n1=Collector, n2=Emitter).
func NewBJT(id, kind string, nB, nC, nE int) *BJT {
	pol := 1.0
	if kind == "bjt_pnp" {
		pol = -1.0
	}
	return &BJT{
		BaseElement: BaseElement{CompID: id, CompType: kind, ExtNodes: []int{nB, nC, nE}},
		Pol:         pol,
		Beta:        100.0,
		VbeOn:       0.7,
		VceSat:      0.3,
		PcMax:       0.5,
	}
}

func (b *BJT) IsNonLinear() bool { return true }
func (b *BJT) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{b.ExtNodes[0], b.ExtNodes[1]},
		{b.ExtNodes[0], b.ExtNodes[2]},
		{b.ExtNodes[1], b.ExtNodes[2]},
	}
}

func (b *BJT) transportIs() (float64, float64) {
	iSF := 1.5e-3 * math.Exp(-b.VbeOn/VtThermal)
	vbcOn := math.Max(0.05, b.VbeOn-b.VceSat)
	iSR := 0.4e-3 * math.Exp(-vbcOn/VtThermal)
	return math.Max(1e-20, iSF), math.Max(1e-20, iSR)
}

func (b *BJT) invEarlyF(opts solver.SolverOptions) float64 {
	if opts.Assumption != solver.AssumptionRealistic {
		return 0
	}
	vaf := b.EarlyVoltage
	if vaf <= 0 && opts.Parasitics.EnableEarlyEffect {
		vaf = opts.Parasitics.DefaultEarlyVoltage
	}
	if vaf <= 0 {
		return 0
	}
	return 1.0 / vaf
}

func (b *BJT) eval(vbe, vbc float64, opts solver.SolverOptions) (iB, iC, iE, gPi, gMu, gM, gO float64) {
	iSF, iSR := b.transportIs()
	iF, gF := EvalShockley(vbe, iSF, 1.0, 0, 0)
	iR, gR := EvalShockley(vbc, iSR, 1.0, 0, 0)

	invVAF := b.invEarlyF(opts)
	denom := math.Max(0.1, 1.0-invVAF*vbc)
	qbInv := 1.0 / denom
	// qb = 1 / qbInv; dqbdvc/qb = invVAF / denom = invVAF * qbInv
	// Only apply Early modulation when denominator is well-behaved (1 - vbc/VAF > 0.1).
	dqTerm := 0.0
	if denom > 0.1 {
		dqTerm = invVAF * qbInv
	}

	gPi = gF/b.Beta + bjtLeakG
	gMu = gR/bjtBetaR + bjtLeakG
	gO = (gR+(iF-iR)*dqTerm)*qbInv + bjtCE0G
	gM = gF*qbInv - gO

	vce := vbe - vbc
	cc := (iF-iR)*qbInv - iR/bjtBetaR
	cb := iF/b.Beta + iR/bjtBetaR + bjtLeakG*(vbe+vbc)
	ccTot := cc - bjtLeakG*vbc + bjtCE0G*vce

	iB = b.Pol * cb
	iC = b.Pol * ccTot
	iE = -(iB + iC)
	return iB, iC, iE, gPi, gMu, gM, gO
}

func (b *BJT) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if b.IsIsol {
		return
	}
	_, _, _, gPi, gMu, gM, gO := b.eval(b.vbeOp, b.vbcOp, ctx.Options)
	nB, nC, nE := b.ExtNodes[0], b.ExtNodes[1], b.ExtNodes[2]

	s.StampMatrix(nC, nC, gMu+gO)
	s.StampMatrix(nC, nB, -gMu+gM)
	s.StampMatrix(nC, nE, -gM-gO)

	s.StampMatrix(nB, nB, gPi+gMu)
	s.StampMatrix(nB, nC, -gMu)
	s.StampMatrix(nB, nE, -gPi)

	s.StampMatrix(nE, nB, -gPi-gM)
	s.StampMatrix(nE, nC, -gO)
	s.StampMatrix(nE, nE, gPi+gM+gO)
}

func (b *BJT) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if b.IsIsol {
		return
	}
	vbe, vbc := b.vbeOp, b.vbcOp
	iB, iC, _, gPi, gMu, gM, gO := b.eval(vbe, vbc, ctx.Options)
	// Equivalent currents flowing OUT of terminals in linearized model:
	// I_C_lin = gM*vbe - (gMu+gO)*vbc + iEqC  => iEqC = I_C_phys - pol*(gM*vbe - (gMu+gO)*vbc)
	// Let's match signs with matrix: I_leaving_node = Y*V - I_entering
	// In matrix row B: gPi*Vbe + gMu*Vbc (times Pol) -> entering RHS at B is Pol*(gPi*vbe + gMu*vbc) - iB
	iEqB := b.Pol*(gPi*vbe+gMu*vbc) - iB
	iEqC := b.Pol*((gM+gO)*vbe-(gMu+gO)*vbc) - iC
	iEqE := -(iEqB + iEqC)
	s.StampRightSide(b.ExtNodes[0], iEqB)
	s.StampRightSide(b.ExtNodes[1], iEqC)
	s.StampRightSide(b.ExtNodes[2], iEqE)
}

func limitBJTJunction(vRaw, vOld, vt, vCrit float64) float64 {
	if math.IsNaN(vRaw) || math.IsInf(vRaw, 0) {
		return vOld
	}
	vLim := PNJLim(vRaw, vOld, vt, vCrit)
	if vOld < vCrit-4.0*vt && vLim > vCrit+2.0*vt {
		vLim = vCrit + 2.0*vt
	}
	if vOld > 0.15 && vLim < vOld-0.15 {
		return vOld - 0.15
	}
	return ClampDelta(vLim, vOld, 5.0)
}

func (b *BJT) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if b.IsIsol {
		b.ResetNonLinear()
		return false
	}
	vbeRaw := b.Pol * (NodeVolt(v, b.ExtNodes[0]) - NodeVolt(v, b.ExtNodes[2]))
	vbcRaw := b.Pol * (NodeVolt(v, b.ExtNodes[0]) - NodeVolt(v, b.ExtNodes[1]))
	iSF, iSR := b.transportIs()
	vCritF := VtThermal * math.Log(VtThermal/(math.Sqrt2*iSF))
	vCritR := VtThermal * math.Log(VtThermal/(math.Sqrt2*iSR))
	vbeLim := limitBJTJunction(vbeRaw, b.vbeOp, VtThermal, vCritF)
	vbcLim := limitBJTJunction(vbcRaw, b.vbcOp, VtThermal, vCritR)

	alpha := 1.0
	if ctx.SubIter >= 40 {
		alpha = 0.25
	} else if ctx.SubIter >= 12 {
		alpha = 0.5
	}
	vbeNew := b.vbeOp + alpha*(vbeLim-b.vbeOp)
	vbcNew := b.vbcOp + alpha*(vbcLim-b.vbcOp)

	changed := math.Abs(vbeNew-b.vbeOp) > 1e-7 || math.Abs(vbcNew-b.vbcOp) > 1e-7 ||
		math.Abs(vbeRaw-vbeNew) > 1e-6 || math.Abs(vbcRaw-vbcNew) > 1e-6
	b.vbeOp = vbeNew
	b.vbcOp = vbcNew
	return changed
}

func (b *BJT) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if b.IsIsol {
		b.ResetNonLinear()
		return solver.ElementState{ID: b.CompID, Type: b.CompType, NumPins: 3}
	}
	vB := NodeVolt(v, b.ExtNodes[0])
	vC := NodeVolt(v, b.ExtNodes[1])
	vE := NodeVolt(v, b.ExtNodes[2])
	vbePol := b.Pol * (vB - vE)
	vbcPol := b.Pol * (vB - vC)
	vcePol := b.Pol * (vC - vE)

	if !math.IsNaN(vbePol) && !math.IsInf(vbePol, 0) {
		if math.Abs(vbePol-b.vbeOp) <= 0.05 {
			b.vbeOp = vbePol
		} else {
			iSF, _ := b.transportIs()
			vCritF := VtThermal * math.Log(VtThermal/(math.Sqrt2*iSF))
			b.vbeOp = limitBJTJunction(vbePol, b.vbeOp, VtThermal, vCritF)
		}
	}
	if !math.IsNaN(vbcPol) && !math.IsInf(vbcPol, 0) {
		if math.Abs(vbcPol-b.vbcOp) <= 0.05 {
			b.vbcOp = vbcPol
		} else {
			_, iSR := b.transportIs()
			vCritR := VtThermal * math.Log(VtThermal/(math.Sqrt2*iSR))
			b.vbcOp = limitBJTJunction(vbcPol, b.vbcOp, VtThermal, vCritR)
		}
	}

	iB, iC, iE, _, _, _, _ := b.eval(vbePol, vbcPol, ctx.Options)
	vbe := vB - vE
	vce := vC - vE

	region := "Kesim"
	b.semiRegion = 0
	if b.Pol*iC > 1e-6 || b.Pol*iB > 1e-7 {
		if math.Abs(vce) <= b.VceSat+0.05 || (vcePol <= b.VceSat+0.15 && vbcPol >= b.VbeOn-b.VceSat-0.04) {
			region = "Doyum"
			b.semiRegion = 2
		} else {
			region = "Aktif"
			b.semiRegion = 1
		}
	}
	pwr := math.Abs(vce * iC)
	return solver.ElementState{
		ID:          b.CompID,
		Type:        b.CompType,
		Voltage:     vce,
		Current:     iC,
		Power:       vce * iC,
		PinCurrents: [6]float64{iB, iC, iE},
		NumPins:     3,
		Conducting:  b.semiRegion != 0,
		HasSemi:     true,
		Semi: &solver.SemiTelemetry{
			Region:   region,
			V1:       vbe,
			V2:       vce,
			I1:       iB,
			I2:       iC,
			I3:       -iE,
			Power:    pwr,
			Overload: b.PcMax > 0 && pwr > b.PcMax,
		},
	}
}

func (b *BJT) Reset()          { b.ResetNonLinear() }
func (b *BJT) ResetNonLinear() { b.vbeOp, b.vbcOp, b.semiRegion = 0, 0, 0 }
func (b *BJT) SaveMemory() any {
	return bjtMem{vbeOp: b.vbeOp, vbcOp: b.vbcOp, semiRegion: b.semiRegion}
}
func (b *BJT) RestoreMemory(m any) {
	if bm, ok := m.(bjtMem); ok {
		b.vbeOp, b.vbcOp, b.semiRegion = bm.vbeOp, bm.vbcOp, bm.semiRegion
	}
}
func (b *BJT) TopologySignature() string {
	return fmt.Sprintf("BJT:%s:%d:%d:%d:%.6g:%.6g:%.6g:%.6g",
		b.CompType, b.ExtNodes[0], b.ExtNodes[1], b.ExtNodes[2], b.Beta, b.VbeOn, b.VceSat, b.EarlyVoltage)
}
