// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

const (
	maxDirectScopeSubsteps = 160
	compressedScopeBins    = 76
)

// ScopeSample stores a single time-domain oscilloscope measurement.
type ScopeSample struct {
	T float64
	V float64
	I float64
}

// ScopeSeries stores parallel time, voltage, and current arrays for bulk transfer.
type ScopeSeries struct {
	T []float64
	V []float64
	I []float64
}

type scopeBinAccum struct {
	hasBin       bool
	binIdx       int
	minVIdx      int
	maxVIdx      int
	minVS        ScopeSample
	maxVS        ScopeSample
	minIIdx      int
	maxIIdx      int
	minIS        ScopeSample
	maxIS        ScopeSample
	hasPrev      bool
	prevSample   ScopeSample
	hasEmitted   bool
	lastEmittedT float64
	out          []ScopeSample
}

func (a *scopeBinAccum) emit(s ScopeSample) {
	if !a.hasEmitted || s.T > a.lastEmittedT+1e-9 {
		a.out = append(a.out, s)
		a.lastEmittedT = s.T
		a.hasEmitted = true
	}
}

func (a *scopeBinAccum) flushBin() {
	if !a.hasBin {
		return
	}
	idxA, sA, idxB, sB := a.minVIdx, a.minVS, a.maxVIdx, a.maxVS
	if a.maxVS.V-a.minVS.V < 1e-9 && a.maxIS.I-a.minIS.I >= 1e-12 {
		idxA, sA, idxB, sB = a.minIIdx, a.minIS, a.maxIIdx, a.maxIS
	}
	if idxA < idxB {
		a.emit(sA)
		a.emit(sB)
	} else if idxB < idxA {
		a.emit(sB)
		a.emit(sA)
	} else {
		a.emit(sA)
	}
	a.hasBin = false
}

func (a *scopeBinAccum) push(s, substeps int, sample ScopeSample, pwmChanged, isLast bool) {
	bIdx := (s * compressedScopeBins) / substeps
	if a.hasBin && bIdx != a.binIdx {
		a.flushBin()
	}
	if pwmChanged {
		a.flushBin()
		if a.hasPrev {
			a.emit(a.prevSample)
		}
		a.emit(sample)
	} else if !a.hasBin {
		a.hasBin = true
		a.binIdx = bIdx
		a.minVIdx, a.maxVIdx = s, s
		a.minVS, a.maxVS = sample, sample
		a.minIIdx, a.maxIIdx = s, s
		a.minIS, a.maxIS = sample, sample
	} else {
		if sample.V < a.minVS.V {
			a.minVIdx, a.minVS = s, sample
		}
		if sample.V > a.maxVS.V {
			a.maxVIdx, a.maxVS = s, sample
		}
		if sample.I < a.minIS.I {
			a.minIIdx, a.minIS = s, sample
		}
		if sample.I > a.maxIS.I {
			a.maxIIdx, a.maxIS = s, sample
		}
	}
	a.prevSample = sample
	a.hasPrev = true
	if isLast {
		a.flushBin()
		a.emit(sample)
	}
}

type scopeCapture struct {
	watchKeys map[string]bool
	direct    bool
	substeps  int
	directOut map[string][]ScopeSample
	bins      map[string]*scopeBinAccum
}

func newScopeCapture(watchKeys map[string]bool, substeps int) *scopeCapture {
	if len(watchKeys) == 0 {
		return nil
	}
	direct := substeps <= maxDirectScopeSubsteps
	sc := &scopeCapture{
		watchKeys: watchKeys,
		direct:    direct,
		substeps:  substeps,
	}
	if direct {
		sc.directOut = make(map[string][]ScopeSample, len(watchKeys))
	} else {
		sc.bins = make(map[string]*scopeBinAccum, len(watchKeys))
		for k := range watchKeys {
			sc.bins[k] = &scopeBinAccum{}
		}
	}
	return sc
}

func (sc *scopeCapture) pushSample(key string, s int, sample ScopeSample, pwmChanged, isLast bool) {
	if sc.direct {
		arr := sc.directOut[key]
		if n := len(arr); n > 0 && sample.T <= arr[n-1].T+1e-9 {
			return
		}
		sc.directOut[key] = append(arr, sample)
		return
	}
	if b := sc.bins[key]; b != nil {
		b.push(s, sc.substeps, sample, pwmChanged, isLast)
	}
}

func (sc *scopeCapture) emitMatchedWatchKeys(prefix, altPrefix, id string, s int, sample ScopeSample, pwmChanged, isLast bool) {
	if k := prefix + id; sc.watchKeys[k] {
		sc.pushSample(k, s, sample, pwmChanged, isLast)
	}
	if altPrefix != "" {
		if k := altPrefix + id; sc.watchKeys[k] {
			sc.pushSample(k, s, sample, pwmChanged, isLast)
		}
	}
	if sc.watchKeys[id] {
		sc.pushSample(id, s, sample, pwmChanged, isLast)
	}
}

func (sc *scopeCapture) recordSubstep(
	s int,
	isLast bool,
	simTime float64,
	states []ElementState,
	wires []WireSeg,
	xBuf []float64,
	wireInstI map[string]float64,
	pwmChanged bool,
) {
	tSample := math.Round(simTime*1e7) / 1e7
	for _, st := range states {
		sc.emitMatchedWatchKeys("c:", "comp:", st.ID, s, ScopeSample{T: tSample, V: st.Voltage, I: st.Current}, pwmChanged, isLast)
	}
	for _, w := range wires {
		sc.emitMatchedWatchKeys("w:", "wire:", w.ID, s, ScopeSample{
			T: tSample,
			V: nodeVoltFromBuf(xBuf, w.NodeIdx),
			I: wireInstI[w.ID],
		}, pwmChanged, isLast)
	}
}

func (sc *scopeCapture) finish() map[string][]ScopeSample {
	if sc == nil {
		return nil
	}
	if sc.direct {
		return sc.directOut
	}
	out := make(map[string][]ScopeSample, len(sc.bins))
	for k, b := range sc.bins {
		if len(b.out) > 0 {
			out[k] = b.out
		}
	}
	return out
}
