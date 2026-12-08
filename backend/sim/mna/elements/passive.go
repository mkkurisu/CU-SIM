// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// Resistor implements an ideal two-terminal linear resistor.
type Resistor struct {
	BaseElement
	Ohms float64
}

func NewResistor(id string, n0, n1 int, ohms float64) *Resistor {
	return &Resistor{
		BaseElement: BaseElement{CompID: id, CompType: "resistor", ExtNodes: []int{n0, n1}},
		Ohms:        math.Max(1e-6, ohms),
	}
}

func (r *Resistor) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{r.ExtNodes[0], r.ExtNodes[1]}}
}

func (r *Resistor) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	s.StampResistor(r.ExtNodes[0], r.ExtNodes[1], r.Ohms)
}

func (r *Resistor) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if r.IsIsol {
		return solver.ElementState{ID: r.CompID, Type: r.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, r.ExtNodes[0]) - NodeVolt(v, r.ExtNodes[1])
	cur := vd / r.Ohms
	return solver.ElementState{
		ID: r.CompID, Type: r.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2,
	}
}

func (r *Resistor) TopologySignature() string {
	return fmt.Sprintf("R:%d:%d:%.6g", r.ExtNodes[0], r.ExtNodes[1], r.Ohms)
}

// Potentiometer implements a 3-pin A/W/B voltage divider resistor.
type Potentiometer struct {
	BaseElement
	Ohms     float64
	WiperPos float64
}

func NewPotentiometer(id string, nA, nW, nB int, ohms, wiperPos float64) *Potentiometer {
	wp := math.Min(1.0, math.Max(0.0, wiperPos))
	return &Potentiometer{
		BaseElement: BaseElement{CompID: id, CompType: "potentiometer", ExtNodes: []int{nA, nW, nB}},
		Ohms:        math.Max(1e-3, ohms),
		WiperPos:    wp,
	}
}

func (p *Potentiometer) potResistances() (float64, float64) {
	eps := math.Max(1e-6, p.Ohms*1e-6)
	return math.Max(eps, p.Ohms*p.WiperPos), math.Max(eps, p.Ohms*(1.0-p.WiperPos))
}

func (p *Potentiometer) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{p.ExtNodes[0], p.ExtNodes[1]},
		{p.ExtNodes[1], p.ExtNodes[2]},
	}
}

func (p *Potentiometer) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	rAW, rWB := p.potResistances()
	s.StampResistor(p.ExtNodes[0], p.ExtNodes[1], rAW)
	s.StampResistor(p.ExtNodes[1], p.ExtNodes[2], rWB)
}

func (p *Potentiometer) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if p.IsIsol {
		return solver.ElementState{ID: p.CompID, Type: p.CompType, NumPins: 3}
	}
	rAW, rWB := p.potResistances()
	vAW := NodeVolt(v, p.ExtNodes[0]) - NodeVolt(v, p.ExtNodes[1])
	vWB := NodeVolt(v, p.ExtNodes[1]) - NodeVolt(v, p.ExtNodes[2])
	iAW := vAW / rAW
	iWB := vWB / rWB
	return solver.ElementState{
		ID: p.CompID, Type: p.CompType, Voltage: vWB, Current: iAW, Power: vAW*iAW + vWB*iWB,
		PinCurrents: [6]float64{iAW, iWB - iAW, -iWB}, NumPins: 3,
	}
}

func (p *Potentiometer) TopologySignature() string {
	return fmt.Sprintf("P:%d:%d:%d:%.6g:%.6g", p.ExtNodes[0], p.ExtNodes[1], p.ExtNodes[2], p.Ohms, p.WiperPos)
}

// SwitchSPST implements a single-pole single-throw toggle switch.
type SwitchSPST struct {
	BaseElement
	DefaultClosed bool
}

func NewSwitchSPST(id string, n0, n1 int, defaultClosed bool) *SwitchSPST {
	return &SwitchSPST{
		BaseElement:   BaseElement{CompID: id, CompType: "switch_spst", ExtNodes: []int{n0, n1}},
		DefaultClosed: defaultClosed,
	}
}

func (sw *SwitchSPST) IsClosed(inputs map[string]bool) bool {
	return sw.DefaultClosed != inputs[sw.CompID]
}

func (sw *SwitchSPST) ConductiveEdges(inputs map[string]bool) [][2]int {
	if sw.IsClosed(inputs) {
		return [][2]int{{sw.ExtNodes[0], sw.ExtNodes[1]}}
	}
	return nil
}

func (sw *SwitchSPST) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if sw.IsClosed(ctx.Inputs) {
		s.StampConductance(sw.ExtNodes[0], sw.ExtNodes[1], SwitchOnG)
	} else {
		s.StampConductance(sw.ExtNodes[0], sw.ExtNodes[1], DiodeOpenG)
	}
}

func (sw *SwitchSPST) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	closed := sw.IsClosed(ctx.Inputs)
	if sw.IsIsol {
		return solver.ElementState{ID: sw.CompID, Type: sw.CompType, NumPins: 2, Conducting: closed}
	}
	vd := NodeVolt(v, sw.ExtNodes[0]) - NodeVolt(v, sw.ExtNodes[1])
	g := DiodeOpenG
	if closed {
		g = SwitchOnG
	}
	cur := vd * g
	return solver.ElementState{
		ID: sw.CompID, Type: sw.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2, Conducting: closed,
	}
}

func (sw *SwitchSPST) TopologySignature() string {
	return fmt.Sprintf("SW:%d:%d", sw.ExtNodes[0], sw.ExtNodes[1])
}
func (sw *SwitchSPST) StateSignature(inputs map[string]bool) string {
	if sw.IsClosed(inputs) {
		return "1"
	}
	return "0"
}

// Ammeter implements an ideal 0 V current-sensing branch.
type Ammeter struct {
	BaseElement
}

func NewAmmeter(id string, n0, n1 int) *Ammeter {
	return &Ammeter{BaseElement: BaseElement{CompID: id, CompType: "ammeter", ExtNodes: []int{n0, n1}}}
}
func (a *Ammeter) VoltageSourceCount() int { return 1 }
func (a *Ammeter) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{a.ExtNodes[0], a.ExtNodes[1]}}
}
func (a *Ammeter) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	s.StampVoltageSource(a.ExtNodes[0], a.ExtNodes[1], a.VsBase, 0, 0)
}
func (a *Ammeter) Commit(_ []float64, branchI []float64, _ *solver.StepContext) solver.ElementState {
	if a.IsIsol || a.VsBase >= len(branchI) {
		return solver.ElementState{ID: a.CompID, Type: a.CompType, NumPins: 2}
	}
	cur := branchI[a.VsBase]
	return solver.ElementState{
		ID: a.CompID, Type: a.CompType, Current: cur, PinCurrents: [6]float64{cur, -cur}, NumPins: 2,
	}
}
func (a *Ammeter) TopologySignature() string {
	return fmt.Sprintf("AM:%d:%d", a.ExtNodes[0], a.ExtNodes[1])
}

// Voltmeter implements an ideal infinite-impedance probe.
type Voltmeter struct {
	BaseElement
}

func NewVoltmeter(id string, n0, n1 int) *Voltmeter {
	return &Voltmeter{BaseElement: BaseElement{CompID: id, CompType: "voltmeter", ExtNodes: []int{n0, n1}}}
}
func (vm *Voltmeter) ConductiveEdges(map[string]bool) [][2]int              { return nil }
func (vm *Voltmeter) StampLinear(solver.MatrixStamper, *solver.StepContext) {}
func (vm *Voltmeter) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if vm.IsIsol {
		return solver.ElementState{ID: vm.CompID, Type: vm.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, vm.ExtNodes[0]) - NodeVolt(v, vm.ExtNodes[1])
	return solver.ElementState{ID: vm.CompID, Type: vm.CompType, Voltage: vd, NumPins: 2}
}
func (vm *Voltmeter) TopologySignature() string {
	return fmt.Sprintf("VM:%d:%d", vm.ExtNodes[0], vm.ExtNodes[1])
}
