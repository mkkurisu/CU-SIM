// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type thyristorMem struct {
	latched bool
	lastVd  float64
	lastIa  float64
	lastIg  float64
}

// Thyristor implements SCR ("scr") and Gate Turn-Off Thyristor ("gto") from SCRElm.java.
// External nodes: [0]=A (Anode), [1]=K (Cathode), [2]=G (Gate); 1 internal anode-cathode node.
type Thyristor struct {
	BaseElement
	IsGTO       bool
	TriggerI    float64
	HoldingI    float64
	ROn         float64
	ROff        float64
	GResistance float64
	Vf          float64
	TurnOffGain float64

	satCur        float64
	vCrit         float64
	latched       bool
	lastVd        float64
	lastIa        float64
	lastIg        float64
	turnedOnStep  bool
	turnedOffStep bool
}

// NewThyristor constructs an SCR or GTO thyristor with calibrated anode junction.
func NewThyristor(id, compType string, nA, nK, nG int) *Thyristor {
	t := &Thyristor{
		BaseElement: BaseElement{CompID: id, CompType: compType, ExtNodes: []int{nA, nK, nG}},
		IsGTO:       compType == "gto",
		TriggerI:    0.01,
		HoldingI:    0.01,
		ROn:         0.05,
		ROff:        1e6,
		GResistance: 50.0,
		Vf:          0.7,
		TurnOffGain: 4.0,
	}
	t.Calibrate()
	return t
}

// Calibrate recomputes Shockley Is and critical step voltage from Vf.
func (t *Thyristor) Calibrate() {
	t.satCur = CalibrateIs(t.Vf, 1.0, 0.01)
	t.vCrit = CalcVCrit(t.satCur, 1.0)
}

func (t *Thyristor) InternalNodeCount() int { return 1 }
func (t *Thyristor) IsNonLinear() bool      { return true }
func (t *Thyristor) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{t.ExtNodes[0], t.ExtNodes[1]}, {t.ExtNodes[2], t.ExtNodes[1]}}
}

func (t *Thyristor) mainConductance() float64 {
	if t.IsIsol {
		return DiodeOpenG
	}
	if t.latched {
		return 1.0 / math.Max(1e-4, t.ROn)
	}
	return 1.0 / math.Max(1.0, t.ROff)
}

func (t *Thyristor) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	if t.IsIsol || len(t.IntNodes) < 1 {
		return
	}
	nA, nK, nG, nInt := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.IntNodes[0]
	s.StampResistor(nG, nK, math.Max(1.0, t.GResistance))
	s.StampConductance(nInt, nK, t.mainConductance())
	_, gD := EvalShockley(t.lastVd, t.satCur, 1.0, DiodeRevG, DiodeSubG)
	s.StampConductance(nA, nInt, gD)
}

func (t *Thyristor) StartIteration(_ []float64, _ *solver.StepContext) {
	t.turnedOnStep = false
	t.turnedOffStep = false
	if t.IsIsol {
		t.latched = false
		return
	}
	if t.latched {
		gtoOff := t.IsGTO && -t.lastIg >= math.Max(t.HoldingI, math.Max(0, t.lastIa)/math.Max(1.0, t.TurnOffGain))
		if t.lastIa < t.HoldingI || gtoOff {
			t.latched = false
		}
	}
}

func (t *Thyristor) StampStep(s solver.MatrixStamper, _ *solver.StepContext) {
	if t.IsIsol || len(t.IntNodes) < 1 {
		return
	}
	nA, nInt := t.ExtNodes[0], t.IntNodes[0]
	iD, gD := EvalShockley(t.lastVd, t.satCur, 1.0, DiodeRevG, DiodeSubG)
	s.StampCurrentSource(nA, nInt, iD-gD*t.lastVd)
}

func (t *Thyristor) UpdateNR(v []float64, _ []float64, _ *solver.StepContext) bool {
	if t.IsIsol || len(t.IntNodes) < 1 {
		return false
	}
	nA, nK, nG, nInt := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.IntNodes[0]
	vA, vK, vG, vInt := NodeVolt(v, nA), NodeVolt(v, nK), NodeVolt(v, nG), NodeVolt(v, nInt)

	oldVd := t.lastVd
	t.lastVd = PNJLim(vA-vInt, oldVd, VtThermal, t.vCrit)
	iG := (vG - vK) / math.Max(1.0, t.GResistance)
	iMain := (vInt - vK) * t.mainConductance()
	vAK := vA - vK

	if !t.latched && !t.turnedOffStep && vAK > t.Vf*0.5 && iG >= t.TriggerI {
		t.latched = true
		t.turnedOnStep = true
		return true
	}
	if t.latched && !t.turnedOnStep {
		gtoOff := t.IsGTO && -iG >= math.Max(t.HoldingI, math.Max(0, iMain)/math.Max(1.0, t.TurnOffGain))
		if iMain < t.HoldingI || gtoOff {
			t.latched = false
			t.turnedOffStep = true
			return true
		}
	}
	return math.Abs(t.lastVd-oldVd) > 1e-5
}

func (t *Thyristor) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if t.IsIsol || len(t.IntNodes) < 1 {
		return solver.ElementState{ID: t.CompID, Type: t.CompType, NumPins: 3}
	}
	nA, nK, nG, nInt := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.IntNodes[0]
	vA, vK, vG, vInt := NodeVolt(v, nA), NodeVolt(v, nK), NodeVolt(v, nG), NodeVolt(v, nInt)
	vAK, vGK := vA-vK, vG-vK
	iG := vGK / math.Max(1.0, t.GResistance)
	iA := (vInt - vK) * t.mainConductance()
	iK := -(iA + iG)
	t.lastIa, t.lastIg = iA, iG

	region := "Kesim"
	if t.latched {
		region = "İletimde (Mandallı)"
	}
	pwr := math.Max(0, vAK*iA) + math.Max(0, vGK*iG)
	return solver.ElementState{
		ID: t.CompID, Type: t.CompType, Voltage: vAK, Current: iA, Power: pwr,
		PinCurrents: [6]float64{iA, iK, iG}, NumPins: 3, Conducting: t.latched, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: region, V1: vAK, V2: vGK, I1: iG, I2: iA, I3: iK, Power: pwr,
		},
	}
}

func (t *Thyristor) Reset() {
	t.latched, t.lastVd, t.lastIa, t.lastIg = false, 0, 0, 0
	t.turnedOnStep, t.turnedOffStep = false, false
}

func (t *Thyristor) ResetNonLinear() { t.lastVd = 0 }

func (t *Thyristor) SaveMemory() any {
	return thyristorMem{latched: t.latched, lastVd: t.lastVd, lastIa: t.lastIa, lastIg: t.lastIg}
}

func (t *Thyristor) RestoreMemory(mem any) {
	if m, ok := mem.(thyristorMem); ok {
		t.latched, t.lastVd, t.lastIa, t.lastIg = m.latched, m.lastVd, m.lastIa, m.lastIg
	}
}

func (t *Thyristor) TopologySignature() string {
	return fmt.Sprintf("THY:%s:%d:%d:%d:%.4g:%.4g", t.CompType, t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ROn, t.ROff)
}

func (t *Thyristor) StateSignature(map[string]bool) string {
	if t.latched {
		return "L1"
	}
	return "L0"
}
