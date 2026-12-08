// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type diacMem struct {
	conducting bool
	lastI      float64
}

// DIAC implements a bidirectional two-terminal breakover diode ("diac") from DiacElm.java.
// External nodes: [0]=MT1, [1]=MT2; 1 internal midpoint node.
type DIAC struct {
	BaseElement
	Vbo      float64
	HoldingI float64
	ROn      float64
	ROff     float64

	conducting    bool
	lastI         float64
	turnedOnStep  bool
	turnedOffStep bool
}

// NewDIAC constructs a symmetric bidirectional DIAC.
func NewDIAC(id string, n1, n2 int) *DIAC {
	return &DIAC{
		BaseElement: BaseElement{CompID: id, CompType: "diac", ExtNodes: []int{n1, n2}},
		Vbo:         32.0,
		HoldingI:    0.005,
		ROn:         10.0,
		ROff:        1e7,
	}
}

func (d *DIAC) InternalNodeCount() int { return 1 }
func (d *DIAC) IsNonLinear() bool      { return true }
func (d *DIAC) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{d.ExtNodes[0], d.ExtNodes[1]}}
}

func (d *DIAC) halfConductance() float64 {
	if d.IsIsol {
		return DiodeOpenG
	}
	if d.conducting {
		return 2.0 / math.Max(1e-3, d.ROn)
	}
	return 2.0 / math.Max(1.0, d.ROff)
}

func (d *DIAC) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	if d.IsIsol || len(d.IntNodes) < 1 {
		return
	}
	g := d.halfConductance()
	s.StampConductance(d.ExtNodes[0], d.IntNodes[0], g)
	s.StampConductance(d.IntNodes[0], d.ExtNodes[1], g)
}

func (d *DIAC) StartIteration(_ []float64, _ *solver.StepContext) {
	d.turnedOnStep = false
	d.turnedOffStep = false
	if d.IsIsol {
		d.conducting = false
		return
	}
	if d.conducting && math.Abs(d.lastI) < d.HoldingI {
		d.conducting = false
	}
}

func (d *DIAC) UpdateNR(v []float64, _ []float64, _ *solver.StepContext) bool {
	if d.IsIsol || len(d.IntNodes) < 1 {
		return false
	}
	vd := NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.ExtNodes[1])
	cur := (NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.IntNodes[0])) * d.halfConductance()
	if !d.conducting && !d.turnedOffStep && math.Abs(vd) >= d.Vbo {
		d.conducting = true
		d.turnedOnStep = true
		return true
	}
	if d.conducting && !d.turnedOnStep && math.Abs(cur) < d.HoldingI {
		d.conducting = false
		d.turnedOffStep = true
		return true
	}
	return false
}

func (d *DIAC) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if d.IsIsol || len(d.IntNodes) < 1 {
		return solver.ElementState{ID: d.CompID, Type: d.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.ExtNodes[1])
	cur := (NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.IntNodes[0])) * d.halfConductance()
	d.lastI = cur
	region := "Kesim"
	if d.conducting {
		region = "İletimde"
	}
	return solver.ElementState{
		ID: d.CompID, Type: d.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2, Conducting: d.conducting, HasSemi: true,
		Semi: &solver.SemiTelemetry{Region: region, V1: vd, I1: cur, Power: math.Abs(vd * cur)},
	}
}

func (d *DIAC) Reset() {
	d.conducting, d.lastI, d.turnedOnStep, d.turnedOffStep = false, 0, false, false
}
func (d *DIAC) SaveMemory() any { return diacMem{conducting: d.conducting, lastI: d.lastI} }
func (d *DIAC) RestoreMemory(mem any) {
	if m, ok := mem.(diacMem); ok {
		d.conducting, d.lastI = m.conducting, m.lastI
	}
}
func (d *DIAC) TopologySignature() string {
	return fmt.Sprintf("DIAC:%d:%d:%.4g:%.4g", d.ExtNodes[0], d.ExtNodes[1], d.ROn, d.ROff)
}
func (d *DIAC) StateSignature(map[string]bool) string {
	if d.conducting {
		return "D1"
	}
	return "D0"
}
