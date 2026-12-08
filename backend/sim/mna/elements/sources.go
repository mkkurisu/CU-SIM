// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func displaySourceCurrent(rawPassive float64, opts solver.SolverOptions) float64 {
	if opts.SourceCurrentPassive {
		return rawPassive
	}
	return -rawPassive
}

// DCVoltageSource models an independent DC voltage source with optional internal resistance rInt.
type DCVoltageSource struct {
	BaseElement
	Voltage float64
	RInt    float64
}

func NewDCVoltageSource(id string, nPos, nNeg int, voltage, rInt float64) *DCVoltageSource {
	return &DCVoltageSource{
		BaseElement: BaseElement{CompID: id, CompType: "dc_source", ExtNodes: []int{nPos, nNeg}},
		Voltage:     voltage,
		RInt:        math.Max(0, rInt),
	}
}

func (s *DCVoltageSource) VoltageSourceCount() int    { return 1 }
func (s *DCVoltageSource) IsSource() bool             { return true }
func (s *DCVoltageSource) IsIdealVoltageSource() bool { return s.RInt <= 1e-9 }
func (s *DCVoltageSource) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{s.ExtNodes[0], s.ExtNodes[1]}}
}

func (s *DCVoltageSource) StampLinear(st solver.MatrixStamper, _ *solver.StepContext) {
	st.StampVoltageSource(s.ExtNodes[0], s.ExtNodes[1], s.VsBase, 0, s.RInt)
}

func (s *DCVoltageSource) StampStep(st solver.MatrixStamper, ctx *solver.StepContext) {
	st.UpdateVoltageSource(s.VsBase, s.Voltage*ctx.SrcScale)
}

func (s *DCVoltageSource) Commit(v []float64, branchI []float64, ctx *solver.StepContext) solver.ElementState {
	if s.IsIsol || s.VsBase >= len(branchI) {
		return solver.ElementState{ID: s.CompID, Type: s.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, s.ExtNodes[0]) - NodeVolt(v, s.ExtNodes[1])
	iPass := branchI[s.VsBase]
	cur := displaySourceCurrent(iPass, ctx.Options)
	return solver.ElementState{
		ID: s.CompID, Type: s.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{iPass, -iPass}, NumPins: 2,
	}
}

func (s *DCVoltageSource) TopologySignature() string {
	return fmt.Sprintf("VDC:%d:%d:%.6g", s.ExtNodes[0], s.ExtNodes[1], s.RInt)
}

// ACVoltageSource models a sinusoidal AC source: V = Offset + Vrms * sqrt(2) * sin(2*pi*f*t + phase).
type ACVoltageSource struct {
	BaseElement
	Vrms     float64
	Freq     float64
	PhaseRad float64
	Offset   float64
}

func NewACVoltageSource(id string, nPos, nNeg int, vrms, freq, phaseDeg, offset float64) *ACVoltageSource {
	if freq <= 0 {
		freq = 50.0
	}
	return &ACVoltageSource{
		BaseElement: BaseElement{CompID: id, CompType: "ac_source", ExtNodes: []int{nPos, nNeg}},
		Vrms:        math.Max(0, vrms),
		Freq:        freq,
		PhaseRad:    phaseDeg * math.Pi / 180.0,
		Offset:      offset,
	}
}

func (s *ACVoltageSource) VoltageSourceCount() int    { return 1 }
func (s *ACVoltageSource) IsSource() bool             { return true }
func (s *ACVoltageSource) IsIdealVoltageSource() bool { return true }
func (s *ACVoltageSource) MaxFreq() float64           { return s.Freq }
func (s *ACVoltageSource) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{s.ExtNodes[0], s.ExtNodes[1]}}
}

func (s *ACVoltageSource) StampLinear(st solver.MatrixStamper, _ *solver.StepContext) {
	st.StampVoltageSource(s.ExtNodes[0], s.ExtNodes[1], s.VsBase, 0, 0)
}

func (s *ACVoltageSource) StampStep(st solver.MatrixStamper, ctx *solver.StepContext) {
	v := s.Offset
	if !ctx.IsDC {
		v += s.Vrms * math.Sqrt2 * math.Sin(2.0*math.Pi*s.Freq*ctx.Time+s.PhaseRad)
	}
	st.UpdateVoltageSource(s.VsBase, v*ctx.SrcScale)
}

func (s *ACVoltageSource) Commit(v []float64, branchI []float64, ctx *solver.StepContext) solver.ElementState {
	if s.IsIsol || s.VsBase >= len(branchI) {
		return solver.ElementState{ID: s.CompID, Type: s.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, s.ExtNodes[0]) - NodeVolt(v, s.ExtNodes[1])
	iPass := branchI[s.VsBase]
	cur := displaySourceCurrent(iPass, ctx.Options)
	return solver.ElementState{
		ID: s.CompID, Type: s.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{iPass, -iPass}, NumPins: 2,
	}
}

func (s *ACVoltageSource) TopologySignature() string {
	return fmt.Sprintf("VAC:%d:%d", s.ExtNodes[0], s.ExtNodes[1])
}

// PWMSource models a rectangular pulse-width modulated voltage source.
type PWMSource struct {
	BaseElement
	VHigh float64
	VLow  float64
	Freq  float64
	Duty  float64
}

func NewPWMSource(id string, nPos, nNeg int, vHigh, vLow, freq, dutyPct float64) *PWMSource {
	if freq <= 0 {
		freq = 100.0
	}
	duty := math.Min(1.0, math.Max(0.0, dutyPct/100.0))
	return &PWMSource{
		BaseElement: BaseElement{CompID: id, CompType: "pwm_source", ExtNodes: []int{nPos, nNeg}},
		VHigh:       vHigh,
		VLow:        vLow,
		Freq:        freq,
		Duty:        duty,
	}
}

func (s *PWMSource) VoltageSourceCount() int    { return 1 }
func (s *PWMSource) IsSource() bool             { return true }
func (s *PWMSource) IsIdealVoltageSource() bool { return true }
func (s *PWMSource) MaxFreq() float64           { return s.Freq }
func (s *PWMSource) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{s.ExtNodes[0], s.ExtNodes[1]}}
}

func (s *PWMSource) isHigh(t, dt float64) bool {
	tEval := math.Max(0, t-0.5*dt)
	period := 1.0 / s.Freq
	rem := math.Mod(tEval, period)
	if rem < 0 {
		rem += period
	}
	phase := rem / period
	if phase >= 1.0-1e-12 {
		phase = 0
	}
	return s.Duty >= 1.0 || (s.Duty > 0 && phase < s.Duty)
}

func (s *PWMSource) PWMStateBit(t, dt float64) (bool, bool) {
	return true, s.isHigh(t, dt)
}

func (s *PWMSource) StampLinear(st solver.MatrixStamper, _ *solver.StepContext) {
	st.StampVoltageSource(s.ExtNodes[0], s.ExtNodes[1], s.VsBase, 0, 0)
}

func (s *PWMSource) StampStep(st solver.MatrixStamper, ctx *solver.StepContext) {
	vOut := s.VLow
	if s.isHigh(ctx.Time, ctx.Dt) {
		vOut = s.VHigh
	}
	st.UpdateVoltageSource(s.VsBase, vOut*ctx.SrcScale)
}

func (s *PWMSource) Commit(v []float64, branchI []float64, ctx *solver.StepContext) solver.ElementState {
	if s.IsIsol || s.VsBase >= len(branchI) {
		return solver.ElementState{ID: s.CompID, Type: s.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, s.ExtNodes[0]) - NodeVolt(v, s.ExtNodes[1])
	iPass := branchI[s.VsBase]
	cur := displaySourceCurrent(iPass, ctx.Options)
	return solver.ElementState{
		ID: s.CompID, Type: s.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{iPass, -iPass}, NumPins: 2,
	}
}

func (s *PWMSource) TopologySignature() string {
	return fmt.Sprintf("VPWM:%d:%d", s.ExtNodes[0], s.ExtNodes[1])
}
