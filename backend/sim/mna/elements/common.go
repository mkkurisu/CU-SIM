// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

const (
	// VtThermal is kT/q at SPICE nominal 300.15 K (27 C).
	VtThermal         = 0.02585199
	DefaultIsSi       = 3.5e-15
	DiodeRevG         = 1e-12
	DiodeSubG         = 1e-9
	DiodeOpenG        = 1e-13
	DiodePracticalOnG = 20.0
	DiodeIdealOnG     = 1e3
	LedOnG            = 0.2
	SwitchOnG         = 1e3
	FetGateG          = 1e-8
	FetChannelG0      = 1e-12
)

// BaseElement provides default no-op implementations for common solver.Element methods.
type BaseElement struct {
	CompID    string
	CompType  string
	ExtNodes  []int
	IntNodes  []int
	VsBase    int
	IsIsol    bool
	IsOpenPin bool
	IsOpenCkt bool
}

func (b *BaseElement) ID() string                                              { return b.CompID }
func (b *BaseElement) Type() string                                            { return b.CompType }
func (b *BaseElement) Nodes() []int                                            { return b.ExtNodes }
func (b *BaseElement) InternalNodeCount() int                                  { return 0 }
func (b *BaseElement) SetInternalNodes(nodes []int)                            { b.IntNodes = nodes }
func (b *BaseElement) VoltageSourceCount() int                                 { return 0 }
func (b *BaseElement) SetVoltageSourceBase(base int)                           { b.VsBase = base }
func (b *BaseElement) IsNonLinear() bool                                       { return false }
func (b *BaseElement) IsSource() bool                                          { return false }
func (b *BaseElement) IsIdealVoltageSource() bool                              { return false }
func (b *BaseElement) MaxFreq() float64                                        { return 0 }
func (b *BaseElement) ReactiveValues() (float64, float64)                      { return 0, 0 }
func (b *BaseElement) IsFETGateAnchor() (int, int, bool)                       { return 0, 0, false }
func (b *BaseElement) IsOpenableDiode() bool                                   { return false }
func (b *BaseElement) Isolated() bool                                          { return b.IsIsol }
func (b *BaseElement) SetIsolated(iso bool)                                    { b.IsIsol = iso }
func (b *BaseElement) SetOpenPin(open bool)                                    { b.IsOpenPin = open }
func (b *BaseElement) SetOpenCircuit(open bool)                                { b.IsOpenCkt = open }
func (b *BaseElement) StartIteration([]float64, *solver.StepContext)           {}
func (b *BaseElement) StampStep(solver.MatrixStamper, *solver.StepContext)     {}
func (b *BaseElement) UpdateNR([]float64, []float64, *solver.StepContext) bool { return false }
func (b *BaseElement) Reset()                                                  {}
func (b *BaseElement) ResetNonLinear()                                         {}
func (b *BaseElement) SaveMemory() any                                         { return nil }
func (b *BaseElement) RestoreMemory(any)                                       {}
func (b *BaseElement) StateSignature(map[string]bool) string                   { return "" }
func (b *BaseElement) PWMStateBit(float64, float64) (bool, bool)               { return false, false }

// NodeVolt safely reads a 1-based node voltage (ground <= 0 returns 0).
func NodeVolt(v []float64, n int) float64 {
	if n <= 0 || n-1 >= len(v) {
		return 0
	}
	return v[n-1]
}

// PNJLim implements Falstad Diode.limitStep / SPICE pnjlim exponential voltage step limiting.
func PNJLim(vNew, vOld, nVt, vCrit float64) float64 {
	if math.IsNaN(vNew) || math.IsInf(vNew, 0) {
		return vOld
	}
	if vNew > vCrit && math.Abs(vNew-vOld) > 2.0*nVt {
		if vOld > 0 {
			arg := 1.0 + (vNew-vOld)/nVt
			if arg > 0 {
				return vOld + nVt*math.Log(arg)
			}
			return vCrit
		}
		return nVt * math.Log(math.Max(1.0, vNew/nVt))
	}
	return vNew
}

// ClampDelta limits voltage change between NR iterations to [-maxStep, +maxStep].
func ClampDelta(vNew, vOld, maxStep float64) float64 {
	if math.IsNaN(vNew) || math.IsInf(vNew, 0) {
		return vOld
	}
	d := vNew - vOld
	if d > maxStep {
		return vOld + maxStep
	}
	if d < -maxStep {
		return vOld - maxStep
	}
	return vNew
}

// EvalShockley evaluates a Shockley PN junction with safe high-forward linearization.
func EvalShockley(v, is, eta, gRev, gFwd float64) (float64, float64) {
	nVt := math.Max(1e-3, eta) * VtThermal
	vLin := nVt * math.Log(math.Max(10.0, 50.0/math.Max(1e-20, is)))
	gLeak := gRev
	if v >= 0 {
		gLeak = gFwd
	}
	if v <= vLin {
		arg := v / nVt
		if arg < -80 {
			return -is + gLeak*v, gLeak
		}
		ex := math.Exp(arg)
		return is*(ex-1.0) + gLeak*v, (is/nVt)*ex + gLeak
	}
	exMax := math.Exp(vLin / nVt)
	gMax := (is / nVt) * exMax
	iMax := is * (exMax - 1.0)
	return iMax + gMax*(v-vLin) + gLeak*v, gMax + gLeak
}

// CalibrateIs computes saturation current Is so Shockley passes iNom at forward drop vf.
func CalibrateIs(vf, eta, iNom float64) float64 {
	nVt := math.Max(1e-3, eta) * VtThermal
	denom := math.Exp(math.Max(0.1, vf)/nVt) - 1.0
	if denom <= 0 {
		return DefaultIsSi
	}
	return math.Max(1e-20, math.Max(1e-4, iNom)/denom)
}

// CalcVCrit returns the SPICE critical junction voltage for pnjlim.
func CalcVCrit(is, eta float64) float64 {
	nVt := math.Max(1e-3, eta) * VtThermal
	return nVt * math.Log(nVt/(math.Sqrt2*math.Max(1e-20, is)))
}
