// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

const jfetMaxVgs = 0.7

// JFET models N-channel and P-channel junction FETs with gate-channel PN clamp diodes.
type JFET struct {
	BaseElement
	Pol    float64 // +1 for jfet_n, -1 for jfet_p
	Idss   float64
	Vp     float64
	Lambda float64 // Optional channel modulation in AssumptionRealistic

	vgsOp float64
	vdsOp float64
}

// NewJFET constructs a JFET (n0=Gate, n1=Drain, n2=Source).
func NewJFET(id, kind string, nG, nD, nS int) *JFET {
	pol := 1.0
	if kind == "jfet_p" {
		pol = -1.0
	}
	return &JFET{
		BaseElement: BaseElement{CompID: id, CompType: kind, ExtNodes: []int{nG, nD, nS}},
		Pol:         pol,
		Idss:        0.008,
		Vp:          -4.0 * pol,
	}
}

func (j *JFET) IsNonLinear() bool { return true }
func (j *JFET) IsFETGateAnchor() (int, int, bool) {
	return j.ExtNodes[0], j.ExtNodes[2], true
}
func (j *JFET) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{j.ExtNodes[1], j.ExtNodes[2]},
		{j.ExtNodes[0], j.ExtNodes[2]},
	}
}

func evalJFETGateDiode(v float64) (float64, float64) {
	vLin := VtThermal * math.Log(math.Max(10.0, 0.05/DefaultIsSi))
	gLeak := DiodeRevG
	if v >= 0 {
		gLeak = DiodeSubG
	}
	if v <= vLin {
		arg := v / VtThermal
		if arg < -80 {
			return -DefaultIsSi + gLeak*v, gLeak
		}
		ex := math.Exp(arg)
		return DefaultIsSi*(ex-1.0) + gLeak*v, (DefaultIsSi/VtThermal)*ex + gLeak
	}
	exMax := math.Exp(vLin / VtThermal)
	gMax := (DefaultIsSi / VtThermal) * exMax
	iMax := DefaultIsSi * (exMax - 1.0)
	return iMax + gMax*(v-vLin) + gLeak*v, gMax + gLeak
}

type jfetEval struct {
	iD, gm, gds, gdsTotal float64
	iGS, gGS, iGD, gGD    float64
	reversed              bool
	vgsEff, vdsEff        float64
	region                string
}

func (j *JFET) eval(vgs, vds float64, opts solver.SolverOptions) jfetEval {
	vpAbs := math.Max(0.1, math.Abs(j.Vp))
	k := math.Max(1e-9, j.Idss) / (vpAbs * vpAbs)
	vtEff := -vpAbs
	lambda := 0.0
	if opts.Assumption == solver.AssumptionRealistic {
		lambda = j.Lambda
		if lambda <= 0 && opts.Parasitics.EnableEarlyEffect {
			lambda = opts.Parasitics.DefaultChannelLambda
		}
	}

	res := jfetEval{region: "Kesim"}
	vgsEff, vdsEff := vgs, vds
	if vds < 0 {
		res.reversed = true
		vgsEff = vgs - vds
		vdsEff = -vds
	}
	res.vgsEff, res.vdsEff = vgsEff, vdsEff

	vgsCh := vgsEff
	clamped := false
	if vgsCh > jfetMaxVgs {
		vgsCh = jfetMaxVgs
		clamped = true
	}

	vov := math.Min(100.0, vgsCh-vtEff)
	if vov > 0 {
		mod := 1.0 + lambda*vdsEff
		if vdsEff < vov {
			res.region = "Ohmik"
			base := k * (2.0*vov*vdsEff - vdsEff*vdsEff)
			res.iD = base * mod
			if !clamped {
				res.gm = 2.0 * k * vdsEff * mod
			}
			res.gds = 2.0*k*(vov-vdsEff)*mod + base*lambda
		} else {
			res.region = "Doyum"
			base := k * vov * vov
			res.iD = base * mod
			if !clamped {
				res.gm = 2.0 * k * vov * mod
			}
			res.gds = base * lambda
		}
	}
	res.gdsTotal = res.gds + FetChannelG0
	res.iGS, res.gGS = evalJFETGateDiode(vgs)
	res.iGD, res.gGD = evalJFETGateDiode(vgs - vds)
	return res
}

func (j *JFET) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if j.IsIsol {
		return
	}
	nG, nD, nS := j.ExtNodes[0], j.ExtNodes[1], j.ExtNodes[2]
	s.StampConductance(nG, nS, FetGateG)
	ev := j.eval(j.vgsOp, j.vdsOp, ctx.Options)
	nTop, nBot := nD, nS
	if ev.reversed {
		nTop, nBot = nS, nD
	}
	s.StampConductance(nTop, nBot, ev.gdsTotal)
	s.StampVCCS(nTop, nBot, nG, nBot, ev.gm)
	s.StampConductance(nG, nS, ev.gGS)
	s.StampConductance(nG, nD, ev.gGD)
}

func (j *JFET) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if j.IsIsol {
		return
	}
	vgs, vds := j.vgsOp, j.vdsOp
	ev := j.eval(vgs, vds, ctx.Options)
	iChLin := ev.iD + FetChannelG0*ev.vdsEff
	iEqCh := j.Pol * (ev.gm*ev.vgsEff + ev.gdsTotal*ev.vdsEff - iChLin)
	if ev.reversed {
		s.StampCurrentSource(j.ExtNodes[1], j.ExtNodes[2], iEqCh)
	} else {
		s.StampCurrentSource(j.ExtNodes[2], j.ExtNodes[1], iEqCh)
	}
	vgd := vgs - vds
	s.StampCurrentSource(j.ExtNodes[2], j.ExtNodes[0], j.Pol*(ev.gGS*vgs-ev.iGS))
	s.StampCurrentSource(j.ExtNodes[1], j.ExtNodes[0], j.Pol*(ev.gGD*vgd-ev.iGD))
}

func (j *JFET) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if j.IsIsol {
		j.ResetNonLinear()
		return false
	}
	vgsRaw := j.Pol * (NodeVolt(v, j.ExtNodes[0]) - NodeVolt(v, j.ExtNodes[2]))
	vdsRaw := j.Pol * (NodeVolt(v, j.ExtNodes[1]) - NodeVolt(v, j.ExtNodes[2]))
	vgsLim := ClampDelta(vgsRaw, j.vgsOp, 2.0)
	vdsLim := ClampDelta(vdsRaw, j.vdsOp, 5.0)
	vCrit := VtThermal * math.Log(VtThermal/(math.Sqrt2*DefaultIsSi))
	if vgsRaw > 0.5 {
		vgsLim = PNJLim(vgsRaw, j.vgsOp, VtThermal, vCrit)
	}
	vgdRaw := vgsRaw - vdsRaw
	vgdOld := j.vgsOp - j.vdsOp
	if vgdRaw > 0.5 {
		vgdNew := PNJLim(vgdRaw, vgdOld, VtThermal, vCrit)
		vdsLim = ClampDelta(vgsLim-vgdNew, j.vdsOp, 5.0)
	}
	alpha := 1.0
	if ctx.SubIter >= 50 {
		alpha = 0.25
	} else if ctx.SubIter >= 20 {
		alpha = 0.5
	}
	vgsNew := j.vgsOp + alpha*(vgsLim-j.vgsOp)
	vdsNew := j.vdsOp + alpha*(vdsLim-j.vdsOp)
	changed := math.Abs(vgsNew-j.vgsOp) > 1e-6 || math.Abs(vdsNew-j.vdsOp) > 1e-6 ||
		math.Abs(vgsRaw-vgsNew) > 1e-6 || math.Abs(vdsRaw-vdsNew) > 1e-6
	j.vgsOp, j.vdsOp = vgsNew, vdsNew
	return changed
}

func (j *JFET) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if j.IsIsol {
		j.ResetNonLinear()
		return solver.ElementState{ID: j.CompID, Type: j.CompType, NumPins: 3}
	}
	vG := NodeVolt(v, j.ExtNodes[0])
	vD := NodeVolt(v, j.ExtNodes[1])
	vS := NodeVolt(v, j.ExtNodes[2])
	vgsPol := j.Pol * (vG - vS)
	vdsPol := j.Pol * (vD - vS)
	j.vgsOp, j.vdsOp = vgsPol, vdsPol

	ev := j.eval(vgsPol, vdsPol, ctx.Options)
	iGSPhys := j.Pol * ev.iGS
	iGDPhys := j.Pol * ev.iGD
	iG := FetGateG*(vG-vS) + iGSPhys + iGDPhys
	iCh := ev.iD + FetChannelG0*ev.vdsEff
	if ev.reversed {
		iCh = -iCh
	}
	iD := j.Pol*iCh - iGDPhys
	iS := -(iG + iD)

	vgsRep, vdsRep, iDRep, iSRep := vG-vS, vD-vS, iD, -iS
	if ev.reversed && ev.region != "Kesim" {
		vgsRep, vdsRep = vG-vD, vS-vD
		iDRep = j.Pol * (ev.iD + FetChannelG0*ev.vdsEff)
		iSRep = iDRep
	}
	return solver.ElementState{
		ID: j.CompID, Type: j.CompType, Voltage: vdsRep, Current: iDRep, Power: vdsRep * iDRep,
		PinCurrents: [6]float64{iG, iD, iS}, NumPins: 3, Conducting: ev.region != "Kesim", HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: ev.region, V1: vgsRep, V2: vdsRep, I1: iG, I2: iDRep, I3: iSRep, Gm: ev.gm, Power: math.Abs(vdsRep * iDRep),
		},
	}
}

func (j *JFET) Reset()          { j.ResetNonLinear() }
func (j *JFET) ResetNonLinear() { j.vgsOp, j.vdsOp = 0, 0 }
func (j *JFET) SaveMemory() any { return fetMem{vgsOp: j.vgsOp, vdsOp: j.vdsOp} }
func (j *JFET) RestoreMemory(mem any) {
	if fm, ok := mem.(fetMem); ok {
		j.vgsOp, j.vdsOp = fm.vgsOp, fm.vdsOp
	}
}
func (j *JFET) TopologySignature() string {
	return fmt.Sprintf("JFET:%s:%d:%d:%d:%.6g:%.6g",
		j.CompType, j.ExtNodes[0], j.ExtNodes[1], j.ExtNodes[2], j.Idss, j.Vp)
}
