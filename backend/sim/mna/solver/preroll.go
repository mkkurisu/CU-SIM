// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

const (
	preRollMaxSamples = 1024
	preRollMaxWindow  = 2.0
	preRollTargetDt   = 0.002
)

type preRollRing struct {
	buf   []ScopeSample
	head  int
	count int
	lastT float64
}

func (r *preRollRing) push(s ScopeSample) {
	if math.IsNaN(s.T) || math.IsInf(s.T, 0) || math.IsNaN(s.V) || math.IsInf(s.V, 0) || math.IsNaN(s.I) || math.IsInf(s.I, 0) {
		return
	}
	if r.count > 0 {
		if s.T < r.lastT-1e-9 {
			r.head = 0
			r.count = 0
		} else if s.T <= r.lastT+1e-9 {
			return
		}
	}
	if r.count < preRollMaxSamples {
		if len(r.buf) < preRollMaxSamples {
			r.buf = append(r.buf, s)
		} else {
			idx := (r.head + r.count) % preRollMaxSamples
			r.buf[idx] = s
		}
		r.count++
	} else {
		r.buf[r.head] = s
		r.head = (r.head + 1) % preRollMaxSamples
	}
	r.lastT = s.T
}

func (r *preRollRing) snapshotSeries() ScopeSeries {
	if r.count == 0 {
		return ScopeSeries{}
	}
	cutoff := r.lastT - preRollMaxWindow
	capLen := len(r.buf)
	tOut := make([]float64, 0, r.count)
	vOut := make([]float64, 0, r.count)
	iOut := make([]float64, 0, r.count)
	for i := 0; i < r.count; i++ {
		idx := (r.head + i) % capLen
		s := r.buf[idx]
		if s.T >= cutoff-1e-9 {
			tOut = append(tOut, s.T)
			vOut = append(vOut, s.V)
			iOut = append(iOut, s.I)
		}
	}
	return ScopeSeries{T: tOut, V: vOut, I: iOut}
}

type preRollBuffer struct {
	rings map[string]*preRollRing
}

func newPreRollBuffer() *preRollBuffer {
	return &preRollBuffer{rings: make(map[string]*preRollRing)}
}

func (b *preRollBuffer) clear() {
	if b != nil {
		b.rings = make(map[string]*preRollRing)
	}
}

func (b *preRollBuffer) prune(cPresent, wPresent map[string]bool) {
	if b == nil {
		return
	}
	for k := range b.rings {
		if len(k) > 2 && k[:2] == "c:" {
			if !cPresent[k[2:]] {
				delete(b.rings, k)
			}
		} else if len(k) > 2 && k[:2] == "w:" {
			if !wPresent[k[2:]] {
				delete(b.rings, k)
			}
		} else {
			delete(b.rings, k)
		}
	}
}

func (b *preRollBuffer) push(key string, s ScopeSample) {
	if b == nil {
		return
	}
	r := b.rings[key]
	if r == nil {
		r = &preRollRing{}
		b.rings[key] = r
	}
	r.push(s)
}

func (b *preRollBuffer) snapshotKeys(keys []string) map[string]ScopeSeries {
	if b == nil || len(keys) == 0 {
		return nil
	}
	out := make(map[string]ScopeSeries, len(keys))
	for _, k := range keys {
		r := b.rings[k]
		if r == nil {
			continue
		}
		if series := r.snapshotSeries(); len(series.T) > 0 {
			out[k] = series
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func computePreRollStride(fMax, dt, subDt float64, substeps int) int {
	targetDt := preRollTargetDt
	if fMax > 150 {
		targetDt = math.Min(targetDt, 1.0/(20.0*fMax))
	}
	if dt <= targetDt {
		return substeps
	}
	stride := int(math.Round(targetDt / math.Max(1e-9, subDt)))
	if stride < 1 {
		return 1
	}
	return stride
}

func (e *Engine) recordPreRollLocked(c *Circuit, wireInstI map[string]float64) {
	if e.preRoll == nil || c == nil {
		return
	}
	tSample := math.Round(e.simTime*1e7) / 1e7
	for _, st := range e.elemStates {
		e.preRoll.push("c:"+st.ID, ScopeSample{T: tSample, V: st.Voltage, I: st.Current})
	}
	for _, w := range c.Wires {
		e.preRoll.push("w:"+w.ID, ScopeSample{
			T: tSample,
			V: nodeVoltFromBuf(e.xBuf, w.NodeIdx),
			I: wireInstI[w.ID],
		})
	}
}

// PreRoll returns recent background scope history for the requested target keys.
func (e *Engine) PreRoll(keys []string) map[string]ScopeSeries {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.preRoll.snapshotKeys(keys)
}
