// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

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
	rings   map[string]*preRollRing
	wireSig map[string]string
}

func newPreRollBuffer() *preRollBuffer {
	return &preRollBuffer{
		rings:   make(map[string]*preRollRing),
		wireSig: make(map[string]string),
	}
}

func (b *preRollBuffer) clear() {
	if b != nil {
		b.rings = make(map[string]*preRollRing)
		b.wireSig = make(map[string]string)
	}
}

func buildWireTopologySigs(c *Circuit) map[string]string {
	sigs := make(map[string]string, len(c.Wires))
	nodeComps := make(map[int][]string)
	seenOnNode := make(map[int]map[string]bool)
	for _, p := range c.Pins {
		if p.NodeIdx <= 0 || p.CompID == "" {
			continue
		}
		if seenOnNode[p.NodeIdx] == nil {
			seenOnNode[p.NodeIdx] = make(map[string]bool)
		}
		if !seenOnNode[p.NodeIdx][p.CompID] {
			seenOnNode[p.NodeIdx][p.CompID] = true
			nodeComps[p.NodeIdx] = append(nodeComps[p.NodeIdx], p.CompID)
		}
	}
	for _, comps := range nodeComps {
		sort.Strings(comps)
	}
	for _, w := range c.Wires {
		if w.NodeIdx <= 0 {
			sigs[w.ID] = fmt.Sprintf("g:%.2f,%.2f,%.2f,%.2f", w.X1, w.Y1, w.X2, w.Y2)
			continue
		}
		sigs[w.ID] = fmt.Sprintf("n:%.2f,%.2f,%.2f,%.2f|%s", w.X1, w.Y1, w.X2, w.Y2, strings.Join(nodeComps[w.NodeIdx], ","))
	}
	return sigs
}

func (b *preRollBuffer) syncTopology(c *Circuit) {
	if b == nil || c == nil {
		return
	}
	cPresent := make(map[string]bool, len(c.Elements))
	for _, el := range c.Elements {
		cPresent[el.ID()] = true
	}
	newSigs := buildWireTopologySigs(c)
	for k := range b.rings {
		if strings.HasPrefix(k, "c:") {
			if !cPresent[k[2:]] {
				delete(b.rings, k)
			}
		} else if strings.HasPrefix(k, "w:") {
			id := k[2:]
			sig, exists := newSigs[id]
			if !exists || b.wireSig[id] != sig {
				delete(b.rings, k)
			}
		} else {
			delete(b.rings, k)
		}
	}
	b.wireSig = newSigs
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

func (b *preRollBuffer) lookupRing(key string) *preRollRing {
	if r := b.rings[key]; r != nil {
		return r
	}
	switch {
	case strings.HasPrefix(key, "comp:"):
		return b.rings["c:"+strings.TrimPrefix(key, "comp:")]
	case strings.HasPrefix(key, "wire:"):
		return b.rings["w:"+strings.TrimPrefix(key, "wire:")]
	case !strings.Contains(key, ":"):
		if r := b.rings["c:"+key]; r != nil {
			return r
		}
		return b.rings["w:"+key]
	default:
		return nil
	}
}

func (b *preRollBuffer) snapshotKeys(keys []string) map[string]ScopeSeries {
	if b == nil || len(keys) == 0 {
		return nil
	}
	out := make(map[string]ScopeSeries, len(keys))
	for _, k := range keys {
		r := b.lookupRing(k)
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
