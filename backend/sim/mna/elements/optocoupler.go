// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type optoMem struct {
	lastVled, lastVce float64
}

// Optocoupler models an optically coupled isolator ("optocoupler") from OptocouplerElm.java.
// Input LED ([0]=A, [1]=K) and output phototransistor ([2]=C, [3]=E) remain galvanically isolated.
type Optocoupler struct {
	BaseElement
	CTR    float64 // Current Transfer Ratio (default 1.0)
	Vf     float64 // Input LED forward voltage at 10 mA (default 1.2 V)
	VceSat float64 // Output phototransistor saturation Vce(sat) (default 0.2 V)

	satCur   float64
	vCrit    float64
	lastVled float64
	lastVce  float64
}

// NewOptocoupler constructs an optocoupler with CTR=1.0, Vf=1.2V, VceSat=0.2V.
func NewOptocoupler(id string, nA, nK, nC, nE int) *Optocoupler {
	op := &Optocoupler{
		BaseElement: BaseElement{CompID: id, CompType: "optocoupler", ExtNodes: []int{nA, nK, nC, nE}},
		CTR:         1.0,
		Vf:          1.2,
		VceSat:      0.2,
	}
	op.Calibrate()
	return op
}

// Calibrate computes input LED Shockley Is and vCrit from Vf.
func (o *Optocoupler) Calibrate() {
	o.satCur = CalibrateIs(o.Vf, 1.5, 0.01)
	o.vCrit = CalcVCrit(o.satCur, 1.5)
}

func (o *Optocoupler) IsNonLinear() bool { return true }
func (o *Optocoupler) ConductiveEdges(map[string]bool) [][2]int {
	// Galvanically isolated: separate LED and phototransistor conduction edges.
	return [][2]int{
		{o.ExtNodes[0], o.ExtNodes[1]},
		{o.ExtNodes[2], o.ExtNodes[3]},
	}
}

func (o *Optocoupler) evalTransfer(vLed, vce float64) (iLed, gLed, iC, gce, gm float64) {
	iLed, gLed = EvalShockley(vLed, o.satCur, 1.5, DiodeRevG, DiodeSubG)
	if vce < 0 {
		return iLed, gLed, FetChannelG0 * vce, FetChannelG0, 0
	}
	iF := math.Max(0, iLed)
	ctr := math.Max(0, o.CTR)
	iTarget := ctr * iF
	vKnee := math.Max(0.02, 0.6*o.VceSat)
	th := math.Tanh(vce / vKnee)
	dth := (1.0 - th*th) / vKnee
	iC = iTarget*th + FetChannelG0*vce
	gce = iTarget*dth + FetChannelG0
	if iLed > 0 {
		gm = ctr * gLed * th
	}
	return iLed, gLed, iC, gce, gm
}

func (o *Optocoupler) StampLinear(s solver.MatrixStamper, _ *solver.StepContext) {
	if o.IsIsol {
		return
	}
	nA, nK, nC, nE := o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2], o.ExtNodes[3]
	_, gLed, _, gce, gm := o.evalTransfer(o.lastVled, o.lastVce)
	s.StampConductance(nA, nK, gLed)
	s.StampConductance(nC, nE, gce)
	if gm != 0 {
		s.StampVCCS(nC, nE, nA, nK, gm)
	}
}

func (o *Optocoupler) StampStep(s solver.MatrixStamper, _ *solver.StepContext) {
	if o.IsIsol {
		return
	}
	nA, nK, nC, nE := o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2], o.ExtNodes[3]
	iLed, gLed, iC, gce, gm := o.evalTransfer(o.lastVled, o.lastVce)
	s.StampCurrentSource(nA, nK, iLed-gLed*o.lastVled)
	s.StampCurrentSource(nC, nE, iC-gce*o.lastVce-gm*o.lastVled)
}

func (o *Optocoupler) UpdateNR(v []float64, _ []float64, _ *solver.StepContext) bool {
	if o.IsIsol {
		return false
	}
	vLed := NodeVolt(v, o.ExtNodes[0]) - NodeVolt(v, o.ExtNodes[1])
	vce := NodeVolt(v, o.ExtNodes[2]) - NodeVolt(v, o.ExtNodes[3])
	oldLed, oldVce := o.lastVled, o.lastVce
	o.lastVled = PNJLim(vLed, oldLed, 1.5*VtThermal, o.vCrit)
	vKnee := math.Max(0.02, 0.6*o.VceSat)
	if vce < 0 && oldVce > 0 {
		// Prevent jumping across vce=0 from active into cutoff; land inside the saturation knee.
		o.lastVce = 0.5 * o.VceSat
	} else if vce < 3.0*vKnee && oldVce >= 0 {
		o.lastVce = ClampDelta(vce, oldVce, 0.5*vKnee)
	} else {
		o.lastVce = ClampDelta(vce, oldVce, 2.0)
	}
	return math.Abs(o.lastVled-oldLed) > 1e-5 || math.Abs(o.lastVce-oldVce) > 1e-5
}

func (o *Optocoupler) Commit(v []float64, _ []float64, _ *solver.StepContext) solver.ElementState {
	if o.IsIsol {
		return solver.ElementState{ID: o.CompID, Type: o.CompType, NumPins: 4}
	}
	vLed := NodeVolt(v, o.ExtNodes[0]) - NodeVolt(v, o.ExtNodes[1])
	vce := NodeVolt(v, o.ExtNodes[2]) - NodeVolt(v, o.ExtNodes[3])
	iLed, _, iC, _, _ := o.evalTransfer(vLed, vce)
	iF := math.Max(0, iLed)

	region := "Kesim"
	if iF >= 1e-5 {
		if vce <= o.VceSat*1.15 && iC > 1e-5 {
			region = "Doyum"
		} else {
			region = "Aktif"
		}
	}
	pwr := math.Max(0, vLed*iF) + math.Max(0, vce*iC)
	return solver.ElementState{
		ID: o.CompID, Type: o.CompType, Voltage: vce, Current: iC, Power: pwr,
		PinCurrents: [6]float64{iLed, -iLed, iC, -iC}, NumPins: 4, Conducting: iC > 1e-5, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: region, V1: vLed, V2: vce, I1: iF, I2: iC, Gm: o.CTR, Power: pwr,
		},
	}
}

func (o *Optocoupler) Reset()          { o.ResetNonLinear() }
func (o *Optocoupler) ResetNonLinear() { o.lastVled, o.lastVce = 0, 0 }
func (o *Optocoupler) SaveMemory() any { return optoMem{lastVled: o.lastVled, lastVce: o.lastVce} }
func (o *Optocoupler) RestoreMemory(mem any) {
	if m, ok := mem.(optoMem); ok {
		o.lastVled, o.lastVce = m.lastVled, m.lastVce
	}
}
func (o *Optocoupler) TopologySignature() string {
	return fmt.Sprintf("OPTO:%d:%d:%d:%d:%.4g:%.4g:%.4g",
		o.ExtNodes[0], o.ExtNodes[1], o.ExtNodes[2], o.ExtNodes[3], o.CTR, o.Vf, o.VceSat)
}
