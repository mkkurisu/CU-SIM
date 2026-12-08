// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type opAmpMem struct {
	region int8
	lastVd float64
}

// OpAmp implements an operational amplifier ("opamp") with rail saturation from OpAmpElm.java.
// Pins: [0]=in_neg (-), [1]=in_pos (+), [2]=out; 1 voltage source branch.
type OpAmp struct {
	BaseElement
	Gain float64 // Open-loop gain AOL (default 1e5)
	VPos float64 // Positive rail saturation voltage (default +15 V)
	VNeg float64 // Negative rail saturation voltage (default -15 V)
	RIn  float64 // Differential input impedance (default 10 MOhm)

	region int8 // 0=Linear, 1=Positive saturation, -1=Negative saturation
	lastVd float64
}

// NewOpAmp constructs an Op-Amp with AOL=1e5, rails=[-15V, +15V], RIn=10 MOhm.
func NewOpAmp(id string, nNeg, nPos, nOut int) *OpAmp {
	return &OpAmp{
		BaseElement: BaseElement{CompID: id, CompType: "opamp", ExtNodes: []int{nNeg, nPos, nOut}},
		Gain:        1e5,
		VPos:        15.0,
		VNeg:        -15.0,
		RIn:         1e7,
	}
}

func (o *OpAmp) VoltageSourceCount() int { return 1 }
func (o *OpAmp) IsNonLinear() bool       { return true }
func (o *OpAmp) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{o.ExtNodes[0], o.ExtNodes[1]},
		{o.ExtNodes[2], 0},
	}
}

func (o *OpAmp) rails(scale float64) (vHi, vLo, vLinHi, vLinLo float64) {
	gain := math.Max(10.0, o.Gain)
	vHi = o.VPos * scale
	vLo = o.VNeg * scale
	if vHi < vLo {
		vHi, vLo = vLo, vHi
	}
	return vHi, vLo, vHi / gain, vLo / gain
}

func (o *OpAmp) linearSegment(ctx *solver.StepContext) (slope, offset float64) {
	vHi, vLo, vLinHi, vLinLo := o.rails(ctx.SrcScale)
	gain := math.Max(10.0, o.Gain)
	const satSlope = 1e-4
	switch o.region {
	case 1:
		return satSlope, vHi - satSlope*vLinHi
	case -1:
		return satSlope, vLo - satSlope*vLinLo
	default:
		return gain, 0
	}
}

func (o *OpAmp) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if o.IsIsol {
		return
	}
	nNeg, nPos, nOut := o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2]
	s.StampResistor(nPos, nNeg, math.Max(1e6, o.RIn))
	slope, offset := o.linearSegment(ctx)
	vn := s.VSRow(o.VsBase)
	s.StampMatrix(nOut, vn, 1.0)
	s.StampMatrix(vn, nOut, 1.0)
	s.StampMatrix(vn, nPos, -slope)
	s.StampMatrix(vn, nNeg, slope)
	if offset != 0 {
		s.StampRightSide(vn, offset)
	}
}

func (o *OpAmp) StartIteration(_ []float64, _ *solver.StepContext) {
	o.region = 0
}

func (o *OpAmp) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if o.IsIsol {
		return false
	}
	nNeg, nPos, nOut := o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2]
	vd := NodeVolt(v, nPos) - NodeVolt(v, nNeg)
	vOut := NodeVolt(v, nOut)
	_, _, vLinHi, vLinLo := o.rails(ctx.SrcScale)

	newReg := int8(0)
	if vd > vLinHi {
		newReg = 1
	} else if vd < vLinLo {
		newReg = -1
	}
	oldReg := o.region
	o.region = newReg
	if ctx.SubIter > 6 && newReg != oldReg {
		o.lastVd = 0.5 * (o.lastVd + vd)
	} else {
		o.lastVd = vd
	}
	slope, offset := o.linearSegment(ctx)
	vExp := slope*vd + offset
	return newReg != oldReg || math.Abs(vOut-vExp) > 1e-4
}

func (o *OpAmp) Commit(v []float64, branchI []float64, _ *solver.StepContext) solver.ElementState {
	if o.IsIsol || o.VsBase >= len(branchI) {
		return solver.ElementState{ID: o.CompID, Type: o.CompType, NumPins: 3}
	}
	nNeg, nPos, nOut := o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2]
	vNeg, vPos, vOut := NodeVolt(v, nNeg), NodeVolt(v, nPos), NodeVolt(v, nOut)
	vd := vPos - vNeg
	rIn := math.Max(1e6, o.RIn)
	iIn := vd / rIn
	iBranch := branchI[o.VsBase]
	iOut := -iBranch

	regStr := "Lineer"
	if o.region > 0 {
		regStr = "Pozitif Doyum"
	} else if o.region < 0 {
		regStr = "Negatif Doyum"
	}
	pwr := math.Abs(vOut * iOut)
	return solver.ElementState{
		ID: o.CompID, Type: o.CompType, Voltage: vOut, Current: iOut, Power: pwr,
		PinCurrents: [6]float64{-iIn, iIn, iBranch}, NumPins: 3, Conducting: true, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: regStr, V1: vd, V2: vOut, I1: iIn, I2: iOut, Gm: o.Gain, Power: pwr,
		},
	}
}

func (o *OpAmp) Reset()          { o.region, o.lastVd = 0, 0 }
func (o *OpAmp) ResetNonLinear() { o.region, o.lastVd = 0, 0 }
func (o *OpAmp) SaveMemory() any { return opAmpMem{region: o.region, lastVd: o.lastVd} }
func (o *OpAmp) RestoreMemory(mem any) {
	if m, ok := mem.(opAmpMem); ok {
		o.region, o.lastVd = m.region, m.lastVd
	}
}
func (o *OpAmp) TopologySignature() string {
	return fmt.Sprintf("OPAMP:%d:%d:%d:%.4g:%.4g:%.4g:%.4g",
		o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2], o.Gain, o.VPos, o.VNeg, o.RIn)
}
func (o *OpAmp) StateSignature(map[string]bool) string {
	return fmt.Sprintf("O%d", o.region)
}
