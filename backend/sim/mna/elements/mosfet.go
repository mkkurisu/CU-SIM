// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// MOSFET models N-channel and P-channel Enhancement and Depletion MOSFETs (Falstad MosfetElm.java).
type MOSFET struct {
	BaseElement
	Pol       float64 // +1 for mosfet_n, -1 for mosfet_p
	Mode      string  // "enhancement" or "depletion"
	Vt        float64
	K         float64
	Idss      float64
	Vp        float64
	BodyDiode bool
	Lambda    float64 // Channel-length modulation override (1/V); 0 uses AssumptionRealistic default
	Cgs       float64 // Phase 2 hook: gate-source capacitance (F)
	Cgd       float64 // Phase 2 hook: gate-drain capacitance (F)
	Cds       float64 // Phase 2 hook: drain-source capacitance (F)

	vgsOp float64
	vdsOp float64
}

type fetMem struct {
	vgsOp float64
	vdsOp float64
}

// NewMOSFET constructs an E-MOSFET or D-MOSFET (n0=Gate, n1=Drain, n2=Source).
func NewMOSFET(id, kind string, nG, nD, nS int) *MOSFET {
	pol := 1.0
	if kind == "mosfet_p" {
		pol = -1.0
	}
	return &MOSFET{
		BaseElement: BaseElement{CompID: id, CompType: kind, ExtNodes: []int{nG, nD, nS}},
		Pol:         pol,
		Mode:        "enhancement",
		Vt:          2.0 * pol,
		K:           0.0005,
		Idss:        0.008,
		Vp:          -4.0 * pol,
	}
}

func (m *MOSFET) IsNonLinear() bool { return true }
func (m *MOSFET) IsFETGateAnchor() (int, int, bool) {
	return m.ExtNodes[0], m.ExtNodes[2], true
}
func (m *MOSFET) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{m.ExtNodes[1], m.ExtNodes[2]},
		{m.ExtNodes[0], m.ExtNodes[2]},
	}
}

func (m *MOSFET) effectiveParams(opts solver.SolverOptions) (vtEff, kEff, lambdaEff float64, bodyOn bool) {
	if m.Mode == "depletion" {
		vpAbs := math.Max(0.1, math.Abs(m.Vp))
		kEff = math.Max(1e-9, m.Idss) / (vpAbs * vpAbs)
		vtEff = -vpAbs
	} else {
		vtEff = m.Pol * m.Vt
		kEff = math.Max(1e-9, m.K)
	}
	if opts.Assumption == solver.AssumptionRealistic {
		if m.Lambda > 0 {
			lambdaEff = m.Lambda
		} else {
			lambdaEff = math.Max(0, opts.Parasitics.DefaultChannelLambda)
		}
		bodyOn = m.BodyDiode || opts.Parasitics.EnableBodyDiode
	} else {
		bodyOn = m.BodyDiode
	}
	return vtEff, kEff, lambdaEff, bodyOn
}

type mosEval struct {
	iD       float64
	gm       float64
	gds      float64
	gdsTotal float64
	iBody    float64
	gBody    float64
	reversed bool
	vgsEff   float64
	vdsEff   float64
	region   string
	bodyOn   bool
}

func (m *MOSFET) eval(vgs, vds float64, opts solver.SolverOptions) mosEval {
	vtEff, kEff, lambda, bodyOn := m.effectiveParams(opts)
	res := mosEval{region: "Kesim", bodyOn: bodyOn}
	vgsEff, vdsEff := vgs, vds
	if vds < 0 {
		res.reversed = true
		vgsEff = vgs - vds
		vdsEff = -vds
	}
	res.vgsEff, res.vdsEff = vgsEff, vdsEff

	vov := math.Min(100.0, vgsEff-vtEff)
	if vov > 0 {
		mod := 1.0 + lambda*vdsEff
		if vdsEff < vov {
			res.region = "Ohmik"
			base := kEff * (2.0*vov*vdsEff - vdsEff*vdsEff)
			res.iD = base * mod
			res.gm = 2.0 * kEff * vdsEff * mod
			res.gds = 2.0*kEff*(vov-vdsEff)*mod + base*lambda
		} else {
			res.region = "Doyum"
			base := kEff * vov * vov
			res.iD = base * mod
			res.gm = 2.0 * kEff * vov * mod
			res.gds = base * lambda
		}
	}
	res.gdsTotal = res.gds + FetChannelG0
	if bodyOn {
		res.iBody, res.gBody = EvalShockley(-vds, DefaultIsSi, 1.0, DiodeRevG, DiodeSubG)
	}
	return res
}

func (m *MOSFET) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if m.IsIsol {
		return
	}
	nG, nD, nS := m.ExtNodes[0], m.ExtNodes[1], m.ExtNodes[2]
	s.StampConductance(nG, nS, FetGateG)
	ev := m.eval(m.vgsOp, m.vdsOp, ctx.Options)
	nTop, nBot := nD, nS
	if ev.reversed {
		nTop, nBot = nS, nD
	}
	s.StampConductance(nTop, nBot, ev.gdsTotal)
	s.StampVCCS(nTop, nBot, nG, nBot, ev.gm)
	if ev.bodyOn {
		s.StampConductance(nS, nD, ev.gBody)
	}
}

func (m *MOSFET) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if m.IsIsol {
		return
	}
	vgs, vds := m.vgsOp, m.vdsOp
	ev := m.eval(vgs, vds, ctx.Options)
	iChLin := ev.iD + FetChannelG0*ev.vdsEff
	iEqCh := m.Pol * (ev.gm*ev.vgsEff + ev.gdsTotal*ev.vdsEff - iChLin)
	if ev.reversed {
		s.StampCurrentSource(m.ExtNodes[1], m.ExtNodes[2], iEqCh)
	} else {
		s.StampCurrentSource(m.ExtNodes[2], m.ExtNodes[1], iEqCh)
	}
	if ev.bodyOn {
		vBody := -vds
		iEqBody := m.Pol * (ev.gBody*vBody - ev.iBody)
		s.StampCurrentSource(m.ExtNodes[1], m.ExtNodes[2], iEqBody)
	}
}

func (m *MOSFET) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if m.IsIsol {
		m.ResetNonLinear()
		return false
	}
	vgsRaw := m.Pol * (NodeVolt(v, m.ExtNodes[0]) - NodeVolt(v, m.ExtNodes[2]))
	vdsRaw := m.Pol * (NodeVolt(v, m.ExtNodes[1]) - NodeVolt(v, m.ExtNodes[2]))
	vgsLim := ClampDelta(vgsRaw, m.vgsOp, 2.0)
	vdsLim := ClampDelta(vdsRaw, m.vdsOp, 5.0)
	_, _, _, bodyOn := m.effectiveParams(ctx.Options)
	if bodyOn && -vdsRaw > 0.5 {
		vCrit := VtThermal * math.Log(VtThermal/(math.Sqrt2*DefaultIsSi))
		vdsLim = -PNJLim(-vdsRaw, -m.vdsOp, VtThermal, vCrit)
	}
	alpha := 1.0
	if ctx.SubIter >= 50 {
		alpha = 0.25
	} else if ctx.SubIter >= 20 {
		alpha = 0.5
	}
	vgsNew := m.vgsOp + alpha*(vgsLim-m.vgsOp)
	vdsNew := m.vdsOp + alpha*(vdsLim-m.vdsOp)
	changed := math.Abs(vgsNew-m.vgsOp) > 1e-6 || math.Abs(vdsNew-m.vdsOp) > 1e-6 ||
		math.Abs(vgsRaw-vgsNew) > 1e-6 || math.Abs(vdsRaw-vdsNew) > 1e-6
	m.vgsOp = vgsNew
	m.vdsOp = vdsNew
	return changed
}

func (m *MOSFET) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if m.IsIsol {
		m.ResetNonLinear()
		return solver.ElementState{ID: m.CompID, Type: m.CompType, NumPins: 3}
	}
	vG := NodeVolt(v, m.ExtNodes[0])
	vD := NodeVolt(v, m.ExtNodes[1])
	vS := NodeVolt(v, m.ExtNodes[2])
	vgsPol := m.Pol * (vG - vS)
	vdsPol := m.Pol * (vD - vS)
	m.vgsOp, m.vdsOp = vgsPol, vdsPol

	ev := m.eval(vgsPol, vdsPol, ctx.Options)
	iG := FetGateG * (vG - vS)
	iCh := ev.iD + FetChannelG0*ev.vdsEff
	if ev.reversed {
		iCh = -iCh
	}
	iBodySigned := 0.0
	if ev.bodyOn {
		iBodySigned = -m.Pol * ev.iBody
	}
	iD := m.Pol*iCh + iBodySigned
	iS := -(iG + iD)

	vgsRep, vdsRep, iDRep, iSRep := vG-vS, vD-vS, iD, -iS
	if ev.reversed && ev.region != "Kesim" {
		vgsRep, vdsRep = vG-vD, vS-vD
		iDRep = m.Pol * (ev.iD + FetChannelG0*ev.vdsEff)
		iSRep = iDRep
	}
	return solver.ElementState{
		ID: m.CompID, Type: m.CompType, Voltage: vdsRep, Current: iDRep, Power: vdsRep * iDRep,
		PinCurrents: [6]float64{iG, iD, iS}, NumPins: 3, Conducting: ev.region != "Kesim", HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: ev.region, V1: vgsRep, V2: vdsRep, I1: iG, I2: iDRep, I3: iSRep, Gm: ev.gm, Power: math.Abs(vdsRep * iDRep),
		},
	}
}

func (m *MOSFET) Reset()          { m.ResetNonLinear() }
func (m *MOSFET) ResetNonLinear() { m.vgsOp, m.vdsOp = 0, 0 }
func (m *MOSFET) SaveMemory() any { return fetMem{vgsOp: m.vgsOp, vdsOp: m.vdsOp} }
func (m *MOSFET) RestoreMemory(mem any) {
	if fm, ok := mem.(fetMem); ok {
		m.vgsOp, m.vdsOp = fm.vgsOp, fm.vdsOp
	}
}
func (m *MOSFET) TopologySignature() string {
	return fmt.Sprintf("MOS:%s:%s:%d:%d:%d:%.6g:%.6g:%.6g:%.6g:%t",
		m.CompType, m.Mode, m.ExtNodes[0], m.ExtNodes[1], m.ExtNodes[2], m.Vt, m.K, m.Idss, m.Vp, m.BodyDiode)
}
