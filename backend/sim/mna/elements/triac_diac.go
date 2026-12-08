// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// TRIAC implements a bidirectional 3-terminal AC thyristor ("triac") from TriacElm.java.
// External nodes: [0]=MT2, [1]=MT1, [2]=G; 1 internal main-terminal node.
type TRIAC struct {
	BaseElement
	TriggerI    float64
	HoldingI    float64
	GResistance float64
	ROn         float64
	ROff        float64
	Vf          float64

	satCur        float64
	vCrit         float64
	latched       bool
	lastVd        float64
	lastI         float64
	turnedOnStep  bool
	turnedOffStep bool
}

// NewTRIAC constructs a symmetric bidirectional TRIAC.
func NewTRIAC(id string, nMT2, nMT1, nG int) *TRIAC {
	tr := &TRIAC{
		BaseElement: BaseElement{CompID: id, CompType: "triac", ExtNodes: []int{nMT2, nMT1, nG}},
		TriggerI:    0.01,
		HoldingI:    0.01,
		GResistance: 50.0,
		ROn:         0.05,
		ROff:        1e6,
		Vf:          0.7,
	}
	tr.Calibrate()
	return tr
}

// Calibrate recomputes antiparallel junction saturation current and vCrit from Vf.
func (tr *TRIAC) Calibrate() {
	tr.satCur = CalibrateIs(tr.Vf, 1.0, 0.01)
	tr.vCrit = CalcVCrit(tr.satCur, 1.0)
}

func (tr *TRIAC) InternalNodeCount() int { return 1 }
func (tr *TRIAC) IsNonLinear() bool      { return true }
func (tr *TRIAC) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{tr.ExtNodes[0], tr.ExtNodes[1]}, {tr.ExtNodes[2], tr.ExtNodes[1]}}
}

func (tr *TRIAC) mainConductance() float64 {
	if tr.IsIsol {
		return DiodeOpenG
	}
	if tr.latched {
		return 1.0 / math.Max(1e-4, tr.ROn)
	}
	return 1.0 / math.Max(1.0, tr.ROff)
}

func (tr *TRIAC) evalAntiParallel(v float64) (float64, float64) {
	ip, gp := EvalShockley(v, tr.satCur, 1.0, DiodeRevG, DiodeSubG)
	in, gn := EvalShockley(-v, tr.satCur, 1.0, DiodeRevG, DiodeSubG)
	return ip - in, gp + gn
}

func (tr *TRIAC) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	if tr.IsIsol || len(tr.IntNodes) < 1 {
		return
	}
	nMT2, nMT1, nG, nInt := tr.ExtNodes[0], tr.ExtNodes[1], tr.ExtNodes[2], tr.IntNodes[0]
	s.StampResistor(nG, nMT1, math.Max(1.0, tr.GResistance))
	s.StampConductance(nInt, nMT1, tr.mainConductance())
	_, gD := tr.evalAntiParallel(tr.lastVd)
	s.StampConductance(nMT2, nInt, gD)
}

func (tr *TRIAC) StartIteration(_ []float64, _ *solver.StepContext) {
	tr.turnedOnStep = false
	tr.turnedOffStep = false
	if tr.IsIsol {
		tr.latched = false
		return
	}
	if tr.latched && math.Abs(tr.lastI) < tr.HoldingI {
		tr.latched = false
	}
}

func (tr *TRIAC) StampStep(s solver.MatrixStamper, _ *solver.StepContext) {
	if tr.IsIsol || len(tr.IntNodes) < 1 {
		return
	}
	iD, gD := tr.evalAntiParallel(tr.lastVd)
	s.StampCurrentSource(tr.ExtNodes[0], tr.IntNodes[0], iD-gD*tr.lastVd)
}

func (tr *TRIAC) UpdateNR(v []float64, _ []float64, _ *solver.StepContext) bool {
	if tr.IsIsol || len(tr.IntNodes) < 1 {
		return false
	}
	nMT2, nMT1, nG, nInt := tr.ExtNodes[0], tr.ExtNodes[1], tr.ExtNodes[2], tr.IntNodes[0]
	vMT2, vMT1, vG, vInt := NodeVolt(v, nMT2), NodeVolt(v, nMT1), NodeVolt(v, nG), NodeVolt(v, nInt)

	oldVd := tr.lastVd
	dv := vMT2 - vInt
	if dv >= 0 {
		tr.lastVd = PNJLim(dv, oldVd, VtThermal, tr.vCrit)
	} else {
		tr.lastVd = -PNJLim(-dv, -oldVd, VtThermal, tr.vCrit)
	}

	iG := (vG - vMT1) / math.Max(1.0, tr.GResistance)
	iMain := (vInt - vMT1) * tr.mainConductance()
	if !tr.latched && !tr.turnedOffStep && math.Abs(vMT2-vMT1) > tr.Vf*0.5 && math.Abs(iG) >= tr.TriggerI {
		tr.latched = true
		tr.turnedOnStep = true
		return true
	}
	if tr.latched && !tr.turnedOnStep && math.Abs(iMain) < tr.HoldingI {
		tr.latched = false
		tr.turnedOffStep = true
		return true
	}
	return math.Abs(tr.lastVd-oldVd) > 1e-5
}

func (tr *TRIAC) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if tr.IsIsol || len(tr.IntNodes) < 1 {
		return solver.ElementState{ID: tr.CompID, Type: tr.CompType, NumPins: 3}
	}
	nMT2, nMT1, nG, nInt := tr.ExtNodes[0], tr.ExtNodes[1], tr.ExtNodes[2], tr.IntNodes[0]
	vMT2, vMT1, vG, vInt := NodeVolt(v, nMT2), NodeVolt(v, nMT1), NodeVolt(v, nG), NodeVolt(v, nInt)
	vMain, vGK := vMT2-vMT1, vG-vMT1
	iG := vGK / math.Max(1.0, tr.GResistance)
	iMain := (vInt - vMT1) * tr.mainConductance()
	iMT1 := -(iMain + iG)
	tr.lastI = iMain

	region := "Kesim"
	if tr.latched {
		region = "İletimde (Mandallı)"
	}
	pwr := math.Abs(vMain*iMain) + math.Abs(vGK*iG)
	return solver.ElementState{
		ID: tr.CompID, Type: tr.CompType, Voltage: vMain, Current: iMain, Power: pwr,
		PinCurrents: [6]float64{iMain, iMT1, iG}, NumPins: 3, Conducting: tr.latched, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: region, V1: vMain, V2: vGK, I1: iG, I2: iMain, I3: iMT1, Power: pwr,
		},
	}
}

func (tr *TRIAC) Reset() {
	tr.latched, tr.lastVd, tr.lastI = false, 0, 0
	tr.turnedOnStep, tr.turnedOffStep = false, false
}
func (tr *TRIAC) ResetNonLinear() { tr.lastVd = 0 }
func (tr *TRIAC) SaveMemory() any {
	return thyristorMem{latched: tr.latched, lastVd: tr.lastVd, lastIa: tr.lastI}
}
func (tr *TRIAC) RestoreMemory(mem any) {
	if m, ok := mem.(thyristorMem); ok {
		tr.latched, tr.lastVd, tr.lastI = m.latched, m.lastVd, m.lastIa
	}
}
func (tr *TRIAC) TopologySignature() string {
	return fmt.Sprintf("TRIAC:%d:%d:%d:%.4g:%.4g", tr.ExtNodes[0], tr.ExtNodes[1], tr.ExtNodes[2], tr.ROn, tr.ROff)
}
func (tr *TRIAC) StateSignature(map[string]bool) string {
	if tr.latched {
		return "T1"
	}
	return "T0"
}
