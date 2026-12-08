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
	regRegulate int8 = iota
	regDropout
	regCurrentLimit
	regCutoff
)

// LinearRegulator implements fixed 78xx ("reg_78xx") and adjustable LM317 ("reg_lm317")
// positive linear voltage regulators with dropout and current-limit folding.
// Pins: [0]=IN, [1]=GND(78xx)/ADJ(LM317), [2]=OUT; 1 pass voltage/current branch.
type LinearRegulator struct {
	BaseElement
	IsLM317  bool
	VOut     float64 // 78xx target regulated voltage (default 5.0 V)
	VRef     float64 // LM317 OUT-ADJ reference voltage (default 1.25 V)
	IAdj     float64 // LM317 ADJ pin bias current (default 50 uA)
	VDropout float64 // Minimum Vin - Vout headroom (default 2.0 V)
	IMax     float64 // Current limit (default 1.0 A for 78xx, 1.5 A for LM317)

	mode         int8
	modeSwitches int
}

// NewLinearRegulator constructs a reg_78xx or reg_lm317 element.
func NewLinearRegulator(id, compType string, nIn, nRef, nOut int) *LinearRegulator {
	is317 := compType == "reg_lm317"
	iMax := 1.0
	if is317 {
		iMax = 1.5
	}
	return &LinearRegulator{
		BaseElement: BaseElement{CompID: id, CompType: compType, ExtNodes: []int{nIn, nRef, nOut}},
		IsLM317:     is317,
		VOut:        5.0,
		VRef:        1.25,
		IAdj:        50e-6,
		VDropout:    2.0,
		IMax:        iMax,
	}
}

func (r *LinearRegulator) VoltageSourceCount() int { return 1 }
func (r *LinearRegulator) IsNonLinear() bool       { return true }
func (r *LinearRegulator) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{r.ExtNodes[0], r.ExtNodes[2]},
		{r.ExtNodes[0], r.ExtNodes[1]},
		{r.ExtNodes[2], r.ExtNodes[1]},
	}
}

func (r *LinearRegulator) targetV() float64 {
	if r.IsLM317 {
		return r.VRef
	}
	return r.VOut
}

func (r *LinearRegulator) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	if r.IsIsol {
		return
	}
	nIn, nRef, nOut := r.ExtNodes[0], r.ExtNodes[1], r.ExtNodes[2]
	vn := s.VSRow(r.VsBase)
	const rOut = 1e-3

	s.StampConductance(nOut, nRef, 1e-7)
	s.StampMatrix(nIn, vn, 1.0)
	s.StampMatrix(nOut, vn, -1.0)

	switch r.mode {
	case regRegulate:
		s.StampMatrix(vn, nOut, 1.0)
		s.StampMatrix(vn, nRef, -1.0)
		s.StampMatrix(vn, vn, rOut)
	case regDropout:
		s.StampMatrix(vn, nIn, 1.0)
		s.StampMatrix(vn, nOut, -1.0)
		s.StampMatrix(vn, vn, -rOut)
	case regCurrentLimit, regCutoff:
		s.StampMatrix(vn, vn, 1.0)
	}
}

func (r *LinearRegulator) StartIteration(_ []float64, _ *solver.StepContext) {
	r.mode = regRegulate
	r.modeSwitches = 0
}

func (r *LinearRegulator) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if r.IsIsol {
		return
	}
	nIn, nRef := r.ExtNodes[0], r.ExtNodes[1]
	vn := s.VSRow(r.VsBase)
	if r.IsLM317 && r.mode != regCutoff && r.IAdj != 0 {
		s.StampCurrentSource(nIn, nRef, r.IAdj*ctx.SrcScale)
	}
	switch r.mode {
	case regRegulate:
		s.StampRightSide(vn, r.targetV()*ctx.SrcScale)
	case regDropout:
		s.StampRightSide(vn, r.VDropout*ctx.SrcScale)
	case regCurrentLimit:
		s.StampRightSide(vn, r.IMax*ctx.SrcScale)
	}
}

func (r *LinearRegulator) UpdateNR(v []float64, branchI []float64, ctx *solver.StepContext) bool {
	if r.IsIsol || r.VsBase >= len(branchI) {
		return false
	}
	nIn, nRef, nOut := r.ExtNodes[0], r.ExtNodes[1], r.ExtNodes[2]
	vIn, vRef, vOut := NodeVolt(v, nIn), NodeVolt(v, nRef), NodeVolt(v, nOut)
	vInOut, vInRef, vOutRef := vIn-vOut, vIn-vRef, vOut-vRef
	iPass := branchI[r.VsBase]
	vTarget := r.targetV() * ctx.SrcScale
	vDrop := r.VDropout * ctx.SrcScale
	iMax := r.IMax * ctx.SrcScale

	next := r.mode
	if !r.IsLM317 && vInRef <= vDrop {
		next = regCutoff
	} else {
		switch r.mode {
		case regRegulate:
			if iPass > iMax+1e-5 {
				next = regCurrentLimit
			} else if vInOut < vDrop-1e-4 {
				next = regDropout
			}
		case regDropout:
			if iPass > iMax+1e-5 {
				next = regCurrentLimit
			} else if vOutRef > vTarget+1e-4 {
				next = regRegulate
			}
		case regCurrentLimit:
			if vOutRef > vTarget+1e-4 {
				next = regRegulate
			} else if vInOut < vDrop-1e-4 {
				next = regDropout
			}
		case regCutoff:
			if r.IsLM317 || vInRef > vDrop+1e-3 {
				next = regRegulate
			}
		}
	}
	if next != r.mode && r.modeSwitches < 6 {
		r.mode = next
		r.modeSwitches++
		return true
	}
	return false
}

func (r *LinearRegulator) Commit(v []float64, branchI []float64, ctx *solver.StepContext) solver.ElementState {
	if r.IsIsol || oobBranch(r.VsBase, branchI) {
		return solver.ElementState{ID: r.CompID, Type: r.CompType, NumPins: 3}
	}
	nIn, nRef, nOut := r.ExtNodes[0], r.ExtNodes[1], r.ExtNodes[2]
	vIn, vRef, vOut := NodeVolt(v, nIn), NodeVolt(v, nRef), NodeVolt(v, nOut)
	iPass := branchI[r.VsBase]
	iAdj := 0.0
	if r.IsLM317 && r.mode != regCutoff {
		iAdj = r.IAdj * ctx.SrcScale
	}
	iIn := iPass + iAdj

	regStr := "Regülasyon"
	switch r.mode {
	case regDropout:
		regStr = "Dropout"
	case regCurrentLimit:
		regStr = "Akım Sınırı"
	case regCutoff:
		regStr = "Kesim"
	}
	vOutDisplay := vOut
	if !r.IsLM317 {
		vOutDisplay = vOut - vRef
	}
	pwr := math.Max(0, (vIn-vOut)*iPass)
	return solver.ElementState{
		ID: r.CompID, Type: r.CompType, Voltage: vOutDisplay, Current: iPass, Power: pwr,
		PinCurrents: [6]float64{iIn, -iAdj, -iPass}, NumPins: 3,
		Conducting: r.mode != regCutoff && math.Abs(iPass) > 1e-6, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: regStr, V1: vIn, V2: vOutDisplay, I1: iPass, I2: iIn, I3: iAdj,
			Power: pwr, Overload: r.mode == regCurrentLimit,
		},
	}
}

func oobBranch(idx int, b []float64) bool { return idx < 0 || idx >= len(b) }

func (r *LinearRegulator) Reset()          { r.mode, r.modeSwitches = regRegulate, 0 }
func (r *LinearRegulator) ResetNonLinear() { r.mode, r.modeSwitches = regRegulate, 0 }
func (r *LinearRegulator) TopologySignature() string {
	return fmt.Sprintf("REG:%s:%d:%d:%d:%.4g:%.4g:%.4g:%.4g",
		r.CompType, r.ExtNodes[0], r.ExtNodes[1], r.ExtNodes[2], r.VOut, r.VRef, r.VDropout, r.IMax)
}
func (r *LinearRegulator) StateSignature(map[string]bool) string {
	return fmt.Sprintf("R%d", r.mode)
}
