package sim

import (
	"strings"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	scopeEmitInterval    = 33 * time.Millisecond
	maxScopePending      = 4096
	maxScopePacketPoints = 320
)

// SetScopeWatch configures which target keys ("c:<id>" or "w:<id>") collect high-res scope samples.
func (c *Controller) SetScopeWatch(enabled bool, targetKeys []string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.scopeEnabled = enabled
	next := make(map[string]bool, len(targetKeys))
	for _, k := range targetKeys {
		if k != "" {
			next[k] = true
		}
	}
	c.scopeWatch = next
	if !enabled {
		c.scopeBuf = make(map[string][]models.ScopeSample)
		c.lastScopeEmit = time.Time{}
		return
	}
	for k := range c.scopeBuf {
		if !next[k] {
			delete(c.scopeBuf, k)
		}
	}
}

// GetScopePreRoll returns recent background scope history for electronics targets.
func (c *Controller) GetScopePreRoll(targetKeys []string) map[string]models.ScopeSeries {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.isElectronicsLocked() {
		return nil
	}
	return c.mna.PreRoll(targetKeys)
}

func (c *Controller) appendElectroScopeSampleLocked() {
	if !c.scopeEnabled || len(c.scopeWatch) == 0 {
		return
	}
	t := round3(c.simTime)
	for key := range c.scopeWatch {
		var v, cur float64
		if strings.HasPrefix(key, "w:") || strings.HasPrefix(key, "wire:") {
			id := strings.TrimPrefix(strings.TrimPrefix(key, "wire:"), "w:")
			v = c.lastStep.WireVoltages[id]
			cur = c.lastStep.WireCurrents[id]
		} else if strings.HasPrefix(key, "c:") || strings.HasPrefix(key, "comp:") {
			id := strings.TrimPrefix(strings.TrimPrefix(key, "comp:"), "c:")
			if mv, ok := c.lastStep.MeterValues[id]; ok {
				for _, comp := range c.project.Components {
					if comp.ID == id {
						if comp.Type == "ammeter" {
							cur = mv
						} else {
							v = mv
						}
						break
					}
				}
			} else if mc, ok := c.lastStep.MotorCurrents[id]; ok {
				v = c.lastStep.MotorSpeeds[id] * 100
				cur = mc
			} else if h, ok := c.lastStep.ThermalHeat[id]; ok {
				v = h
			} else if c.lastStep.ComponentStates[id] {
				v = 1
			}
		} else {
			continue
		}
		buf := append(c.scopeBuf[key], models.ScopeSample{T: t, V: v, I: cur})
		if len(buf) > maxScopePending {
			buf = buf[len(buf)-maxScopePending:]
		}
		c.scopeBuf[key] = buf
	}
}

func packScopeSeries(samples []models.ScopeSample, maxPts int) models.ScopeSeries {
	n := len(samples)
	if n == 0 {
		return models.ScopeSeries{}
	}
	if n <= maxPts || maxPts < 4 {
		t := make([]float64, 0, n)
		v := make([]float64, 0, n)
		cur := make([]float64, 0, n)
		for _, s := range samples {
			if m := len(t); m > 0 && s.T <= t[m-1]+1e-12 {
				continue
			}
			t = append(t, s.T)
			v = append(v, s.V)
			cur = append(cur, s.I)
		}
		return models.ScopeSeries{T: t, V: v, I: cur}
	}
	bins := (maxPts - 2) / 2
	tOut := make([]float64, 0, maxPts)
	vOut := make([]float64, 0, maxPts)
	iOut := make([]float64, 0, maxPts)
	lastIdx := -1
	emitIdx := func(idx int) {
		if idx <= lastIdx || idx >= n {
			return
		}
		s := samples[idx]
		if len(tOut) > 0 && s.T <= tOut[len(tOut)-1]+1e-12 {
			return
		}
		tOut = append(tOut, s.T)
		vOut = append(vOut, s.V)
		iOut = append(iOut, s.I)
		lastIdx = idx
	}
	emitIdx(0)
	inner := n - 2
	for b := 0; b < bins; b++ {
		lo := 1 + (b*inner)/bins
		hi := 1 + ((b+1)*inner)/bins - 1
		if hi < lo {
			continue
		}
		minVIdx, maxVIdx := lo, lo
		minIIdx, maxIIdx := lo, lo
		for k := lo + 1; k <= hi; k++ {
			if samples[k].V < samples[minVIdx].V {
				minVIdx = k
			}
			if samples[k].V > samples[maxVIdx].V {
				maxVIdx = k
			}
			if samples[k].I < samples[minIIdx].I {
				minIIdx = k
			}
			if samples[k].I > samples[maxIIdx].I {
				maxIIdx = k
			}
		}
		idxA, idxB := minVIdx, maxVIdx
		if samples[maxVIdx].V-samples[minVIdx].V < 1e-9 && samples[maxIIdx].I-samples[minIIdx].I >= 1e-12 {
			idxA, idxB = minIIdx, maxIIdx
		}
		if idxA < idxB {
			emitIdx(idxA)
			emitIdx(idxB)
		} else if idxB < idxA {
			emitIdx(idxB)
			emitIdx(idxA)
		} else {
			emitIdx(idxA)
		}
	}
	emitIdx(n - 1)
	return models.ScopeSeries{T: tOut, V: vOut, I: iOut}
}

func (c *Controller) drainScopeBufLocked() map[string]models.ScopeSeries {
	if len(c.scopeBuf) == 0 {
		return nil
	}
	out := make(map[string]models.ScopeSeries, len(c.scopeBuf))
	for k, v := range c.scopeBuf {
		if len(v) > 0 {
			out[k] = packScopeSeries(v, maxScopePacketPoints)
		}
	}
	c.scopeBuf = make(map[string][]models.ScopeSample)
	if len(out) == 0 {
		return nil
	}
	return out
}
