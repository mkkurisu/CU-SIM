package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	maxDirectScopeSubsteps = 256
	compressedScopeBins    = 128
)

type scopeBinAccum struct {
	hasBin       bool
	binIdx       int
	minVIdx      int
	maxVIdx      int
	minVS        models.ScopeSample
	maxVS        models.ScopeSample
	minIIdx      int
	maxIIdx      int
	minIS        models.ScopeSample
	maxIS        models.ScopeSample
	hasPrev      bool
	prevSample   models.ScopeSample
	hasEmitted   bool
	lastEmittedT float64
	out          []models.ScopeSample
}

func (a *scopeBinAccum) emit(s models.ScopeSample) {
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

func (a *scopeBinAccum) push(s int, substeps int, sample models.ScopeSample, pwmChanged, isLast bool) {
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
	directOut map[string][]models.ScopeSample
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
		sc.directOut = make(map[string][]models.ScopeSample, len(watchKeys))
	} else {
		sc.bins = make(map[string]*scopeBinAccum, len(watchKeys))
		for k := range watchKeys {
			sc.bins[k] = &scopeBinAccum{}
		}
	}
	return sc
}

func (sc *scopeCapture) pushSample(key string, s int, sample models.ScopeSample, pwmChanged, isLast bool) {
	if sc.direct {
		sc.directOut[key] = append(sc.directOut[key], sample)
		return
	}
	b := sc.bins[key]
	if b != nil {
		b.push(s, sc.substeps, sample, pwmChanged, isLast)
	}
}

func (sc *scopeCapture) recordSubstep(
	s int,
	isLast bool,
	simTime float64,
	p models.Project,
	elems []Elem,
	xBuf []float64,
	wireNodeIdx map[string]int,
	wireInstI map[string]float64,
	dispI func(Elem) float64,
	pwmChanged bool,
) {
	tSample := math.Round(simTime*1e7) / 1e7
	for _, el := range elems {
		k := "c:" + el.compID
		if sc.watchKeys[k] {
			sc.pushSample(k, s, models.ScopeSample{T: tSample, V: el.voltInst, I: dispI(el)}, pwmChanged, isLast)
		}
	}
	for _, w := range p.Wires {
		k := "w:" + w.ID
		if sc.watchKeys[k] {
			sc.pushSample(k, s, models.ScopeSample{
				T: tSample,
				V: nodeVolt(xBuf, wireNodeIdx[w.ID]),
				I: wireInstI[w.ID],
			}, pwmChanged, isLast)
		}
	}
}

func (sc *scopeCapture) finish() map[string][]models.ScopeSample {
	if sc == nil {
		return nil
	}
	if sc.direct {
		return sc.directOut
	}
	out := make(map[string][]models.ScopeSample, len(sc.bins))
	for k, b := range sc.bins {
		if len(b.out) > 0 {
			out[k] = b.out
		}
	}
	return out
}
