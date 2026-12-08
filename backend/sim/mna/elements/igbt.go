// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type igbtMem struct {
	lastVd, lastVge, lastVds, lastVbd float64
}

// IGBT models an Insulated-Gate Bipolar Transistor ("igbt") combining an insulated
// high-impedance MOSFET gate stage with a low-saturation bipolar output stage.
// External nodes: [0]=G, [1]=C, [2]=E; 1 internal collector-emitter junction node.
type IGBT struct {
	BaseElement
	Vt        float64
	K         float64
	VceSat    float64
	ROn       float64
	BodyDiode bool

	satCur  float64
	vCrit   float64
	bdIs    float64
	bdVCrit float64
	lastVd  float64
	lastVge float64
	lastVds float64
	lastVbd float64
}

// NewIGBT constructs an N-channel IGBT with Vt=4V, VceSat=1.5V, ROn=0.1 Ohm.
func NewIGBT(id string, nG, nC, nE int) *IGBT {
	g := &IGBT{
		BaseElement: BaseElement{CompID: id, CompType: "igbt", ExtNodes: []int{nG, nC, nE}},
		Vt:          4.0,
		K:           1.0,
		VceSat:      1.5,
		ROn:         0.1,
	}
	g.Calibrate()
	return g
}

// Calibrate computes internal bipolar junction saturation current and antiparallel diode parameters.
func (g *IGBT) Calibrate() {
	vfEff := math.Max(0.4, g.VceSat-0.25)
	g.satCur = CalibrateIs(vfEff, 1.5, 1.0)
	g.vCrit = CalcVCrit(g.satCur, 1.5)
	g.bdIs = CalibrateIs(0.7, 1.0, 0.02)
	g.bdVCrit = CalcVCrit(g.bdIs, 1.0)
}

func (g *IGBT) InternalNodeCount() int { return 1 }
func (g *IGBT) IsNonLinear() bool      { return true }
func (g *IGBT) IsFETGateAnchor() (int, int, bool) {
	return g.ExtNodes[0], g.ExtNodes[2], true
}
func (g *IGBT) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{g.ExtNodes[1], g.ExtNodes[2]}}
}

func (g *IGBT) evalChannel(vge, vds float64) (iCh, gds, gm float64, region string) {
	vov := vge - g.Vt
	if vov <= 0 {
		return FetChannelG0 * vds, FetChannelG0, 0, "Kesim"
	}
	if vds <= 0 {
		return FetChannelG0 * vds, FetChannelG0, 0, "Kesim"
	}
	k := math.Max(1e-5, g.K)
	rCh := math.Max(1e-3, g.ROn) + 1.0/(2.0*k*vov)
	gLin := 1.0 / rCh
	iSat := k * vov * vov
	vSat := 2.0 * iSat / gLin

	evalI := func(vg, vd float64) float64 {
		vo := vg - g.Vt
		if vo <= 0 || vd <= 0 {
			return FetChannelG0 * vd
		}
		gl := 1.0 / (math.Max(1e-3, g.ROn) + 1.0/(2.0*k*vo))
		is := k * vo * vo
		vs := 2.0 * is / gl
		if vd < vs {
			return gl*(vd-vd*vd/(2.0*vs)) + FetChannelG0*vd
		}
		return is + FetChannelG0*vd
	}

	iCh = evalI(vge, vds)
	if vds < vSat {
		gds = gLin*(1.0-vds/vSat) + FetChannelG0
		region = "Doyum"
	} else {
		gds = FetChannelG0
		region = "Aktif"
	}
	eps := 1e-4
	gm = math.Max(0, (evalI(vge+eps, vds)-iCh)/eps)
	return iCh, gds, gm, region
}

func (g *IGBT) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if g.IsIsol || len(g.IntNodes) < 1 {
		return
	}
	nG, nC, nE, nInt := g.ExtNodes[0], g.ExtNodes[1], g.ExtNodes[2], g.IntNodes[0]
	s.StampConductance(nG, nE, FetGateG)

	_, gD := EvalShockley(g.lastVd, g.satCur, 1.5, DiodeRevG, DiodeSubG)
	s.StampConductance(nC, nInt, gD)

	_, gds, gm, _ := g.evalChannel(g.lastVge, g.lastVds)
	s.StampConductance(nInt, nE, gds)
	if gm != 0 {
		s.StampVCCS(nInt, nE, nG, nE, gm)
	}
	if g.BodyDiode || ctx.Options.Parasitics.EnableBodyDiode {
		_, gBD := EvalShockley(g.lastVbd, g.bdIs, 1.0, DiodeRevG, DiodeSubG)
		s.StampConductance(nE, nC, gBD)
	}
}

func (g *IGBT) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if g.IsIsol || len(g.IntNodes) < 1 {
		return
	}
	nG, nC, nE, nInt := g.ExtNodes[0], g.ExtNodes[1], g.ExtNodes[2], g.IntNodes[0]
	iD, gD := EvalShockley(g.lastVd, g.satCur, 1.5, DiodeRevG, DiodeSubG)
	s.StampCurrentSource(nC, nInt, iD-gD*g.lastVd)

	iCh, gds, gm, _ := g.evalChannel(g.lastVge, g.lastVds)
	s.StampCurrentSource(nInt, nE, iCh-gds*g.lastVds-gm*g.lastVge)

	if g.BodyDiode || ctx.Options.Parasitics.EnableBodyDiode {
		iBD, gBD := EvalShockley(g.lastVbd, g.bdIs, 1.0, DiodeRevG, DiodeSubG)
		s.StampCurrentSource(nE, nC, iBD-gBD*g.lastVbd)
	}
	_ = nG
}

func (g *IGBT) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if g.IsIsol || len(g.IntNodes) < 1 {
		return false
	}
	nG, nC, nE, nInt := g.ExtNodes[0], g.ExtNodes[1], g.ExtNodes[2], g.IntNodes[0]
	vG, vC, vE, vInt := NodeVolt(v, nG), NodeVolt(v, nC), NodeVolt(v, nE), NodeVolt(v, nInt)

	oldVd, oldVge, oldVds, oldVbd := g.lastVd, g.lastVge, g.lastVds, g.lastVbd
	g.lastVd = PNJLim(vC-vInt, oldVd, 1.5*VtThermal, g.vCrit)
	g.lastVge = ClampDelta(vG-vE, oldVge, 2.0)
	g.lastVds = ClampDelta(vInt-vE, oldVds, 2.0)
	if g.BodyDiode || ctx.Options.Parasitics.EnableBodyDiode {
		g.lastVbd = PNJLim(vE-vC, oldVbd, VtThermal, g.bdVCrit)
	} else {
		g.lastVbd = 0
	}
	return math.Abs(g.lastVd-oldVd) > 1e-5 ||
		math.Abs(g.lastVge-oldVge) > 1e-5 ||
		math.Abs(g.lastVds-oldVds) > 1e-5 ||
		math.Abs(g.lastVbd-oldVbd) > 1e-5
}

func (g *IGBT) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if g.IsIsol || len(g.IntNodes) < 1 {
		return solver.ElementState{ID: g.CompID, Type: g.CompType, NumPins: 3}
	}
	nG, nC, nE, nInt := g.ExtNodes[0], g.ExtNodes[1], g.ExtNodes[2], g.IntNodes[0]
	vG, vC, vE, vInt := NodeVolt(v, nG), NodeVolt(v, nC), NodeVolt(v, nE), NodeVolt(v, nInt)
	vge, vce, vds := vG-vE, vC-vE, vInt-vE
	iG := vge * FetGateG
	iCh, _, gm, region := g.evalChannel(vge, vds)
	iBD := 0.0
	if g.BodyDiode || ctx.Options.Parasitics.EnableBodyDiode {
		iBD, _ = EvalShockley(vE-vC, g.bdIs, 1.0, DiodeRevG, DiodeSubG)
	}
	iC := iCh - iBD
	iE := -(iC + iG)
	pwr := math.Max(0, vce*iC) + math.Abs(vge*iG)
	return solver.ElementState{
		ID: g.CompID, Type: g.CompType, Voltage: vce, Current: iC, Power: pwr,
		PinCurrents: [6]float64{iG, iC, iE}, NumPins: 3, Conducting: region != "Kesim", HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: region, V1: vge, V2: vce, I1: iG, I2: iC, I3: -iE, Gm: gm, Power: pwr,
		},
	}
}

func (g *IGBT) Reset()          { g.ResetNonLinear() }
func (g *IGBT) ResetNonLinear() { g.lastVd, g.lastVge, g.lastVds, g.lastVbd = 0, 0, 0, 0 }
func (g *IGBT) SaveMemory() any {
	return igbtMem{lastVd: g.lastVd, lastVge: g.lastVge, lastVds: g.lastVds, lastVbd: g.lastVbd}
}
func (g *IGBT) RestoreMemory(mem any) {
	if m, ok := mem.(igbtMem); ok {
		g.lastVd, g.lastVge, g.lastVds, g.lastVbd = m.lastVd, m.lastVge, m.lastVds, m.lastVbd
	}
}
func (g *IGBT) TopologySignature() string {
	return fmt.Sprintf("IGBT:%d:%d:%d:%.4g:%.4g:%.4g:%t", g.ExtNodes[0], g.ExtNodes[1], g.ExtNodes[2], g.Vt, g.K, g.VceSat, g.BodyDiode)
}
