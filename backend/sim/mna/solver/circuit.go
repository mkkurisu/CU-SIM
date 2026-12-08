// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

// Circuit describes a compiled netlist ready for MNA simulation.
type Circuit struct {
	NumNodes          int
	Elements          []Element
	Wires             []WireSeg
	Pins              []PinGeom
	Leads             []LeadGeom
	WireNodeIDs       map[string]string
	PinNodeIDs        map[string][]string
	ExplicitGndNetIDs map[string]bool
}

// StepOutput is an immutable snapshot returned by Engine.Step / StepWithWatch.
type StepOutput struct {
	SimTime         float64
	AcFrequency     float64
	NodeVoltages    []float64
	Elements        map[string]ElementState
	ElemAvgV        map[string]float64
	ElemAvgI        map[string]float64
	ElemRmsV        map[string]float64
	ElemRmsI        map[string]float64
	ElemAvgP        map[string]float64
	WireVoltages    map[string]float64
	WireCurrents    map[string]float64
	WireVoltagesRms map[string]float64
	WireCurrentsRms map[string]float64
	WireTypes       map[string]string
	ActiveWires     map[string]int
	Warning         string
	ShortCircuit    *ShortCircuitInfo
	ScopeSamples    map[string][]ScopeSample
	Stats           EngineStats
}

// MaxSourceFreq returns the highest periodic source frequency in Hz across elems.
func MaxSourceFreq(elems []Element) float64 {
	fMax := 0.0
	for _, el := range elems {
		if f := el.MaxFreq(); f > fMax {
			fMax = f
		}
	}
	return fMax
}

// ChooseSubstepping determines adaptive substep size and count from source frequencies
// and LC tank resonance so Backward Euler remains accurate and ringing-free.
func ChooseSubstepping(elems []Element, dt float64, opts SolverOptions) (float64, int) {
	subDt := opts.DefaultSubDt
	if subDt <= 0 {
		subDt = 100e-6
	}
	minDt := opts.MinSubDt
	if minDt <= 0 {
		minDt = 0.5e-6
	}
	maxSteps := opts.MaxSubsteps
	if maxSteps <= 0 {
		maxSteps = 1000
	}
	if dt <= 0 {
		return subDt, 1
	}

	fMax := MaxSourceFreq(elems)
	if fMax > 150.0 {
		cand := 1.0 / (56.0 * fMax)
		if cand < subDt {
			subDt = math.Max(minDt, cand)
		}
	}

	var minC, minL float64
	for _, el := range elems {
		c, l := el.ReactiveValues()
		if c > 0 && (minC == 0 || c < minC) {
			minC = c
		}
		if l > 0 && (minL == 0 || l < minL) {
			minL = l
		}
	}
	if minC > 0 && minL > 0 {
		fLC := 1.0 / (2.0 * math.Pi * math.Sqrt(minL*minC))
		if fLC >= 50.0 && fLC <= 20000.0 {
			candLC := 1.0 / (120.0 * fLC)
			if candLC < subDt {
				subDt = math.Max(math.Max(minDt, 20e-6), candLC)
			}
		}
	}

	if dt <= subDt {
		return dt, 1
	}
	steps := int(math.Ceil(dt / subDt))
	if steps < 1 {
		steps = 1
	}
	if steps > maxSteps {
		steps = maxSteps
	}
	return dt / float64(steps), steps
}

func pwmStateHash(elems []Element, t, subDt float64) uint64 {
	var mask uint64
	bit := uint(0)
	for _, el := range elems {
		isPWM, high := el.PWMStateBit(t, subDt)
		if !isPWM {
			continue
		}
		if high {
			mask |= 1 << (bit & 63)
		}
		bit++
	}
	return mask
}

func nodeVoltFromBuf(x []float64, n int) float64 {
	if n <= 0 || n-1 >= len(x) {
		return 0
	}
	return x[n-1]
}
