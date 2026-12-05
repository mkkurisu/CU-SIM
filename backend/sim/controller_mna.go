package sim

import (
	"math"
	"strings"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	elecEmitInterval = 16 * time.Millisecond
	maxScopePending  = 800
	defaultElecSpeed = 0.01
)

var elecSpeeds = []float64{0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 1.0}

func normalizeElecSpeed(speed float64) float64 {
	best := elecSpeeds[2]
	bestDiff := math.Abs(speed - best)
	for _, s := range elecSpeeds {
		if d := math.Abs(speed - s); d < bestDiff {
			bestDiff = d
			best = s
		}
	}
	return best
}

func (c *Controller) isElectronicsLocked() bool {
	return c.project.Meta.Module == "electronics"
}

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
		return
	}
	for k := range c.scopeBuf {
		if !next[k] {
			delete(c.scopeBuf, k)
		}
	}
}

func (c *Controller) analyzeElectronicsLocked(dt float64, activeSim bool) {
	var watch map[string]bool
	if c.scopeEnabled && activeSim && dt > 0 && len(c.scopeWatch) > 0 {
		watch = c.scopeWatch
	}
	c.lastMNA = c.mna.Step(c.project, c.inputs, dt, activeSim, watch)
	if len(c.lastMNA.ScopeSamples) > 0 {
		for k, batch := range c.lastMNA.ScopeSamples {
			buf := append(c.scopeBuf[k], batch...)
			if len(buf) > maxScopePending {
				buf = buf[len(buf)-maxScopePending:]
			}
			c.scopeBuf[k] = buf
		}
	}
}

func (c *Controller) appendElectroScopeSampleLocked() {
	if !c.scopeEnabled || len(c.scopeWatch) == 0 {
		return
	}
	t := round3(c.simTime)
	for key := range c.scopeWatch {
		var v, cur float64
		if strings.HasPrefix(key, "w:") {
			id := strings.TrimPrefix(key, "w:")
			v = c.lastStep.WireVoltages[id]
			cur = c.lastStep.WireCurrents[id]
		} else if strings.HasPrefix(key, "c:") {
			id := strings.TrimPrefix(key, "c:")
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

func (c *Controller) drainScopeBufLocked() map[string][]models.ScopeSample {
	if len(c.scopeBuf) == 0 {
		return nil
	}
	out := make(map[string][]models.ScopeSample, len(c.scopeBuf))
	for k, v := range c.scopeBuf {
		if len(v) > 0 {
			cp := make([]models.ScopeSample, len(v))
			copy(cp, v)
			out[k] = cp
		}
	}
	c.scopeBuf = make(map[string][]models.ScopeSample)
	if len(out) == 0 {
		return nil
	}
	return out
}

func (c *Controller) buildMNASnapshotLocked() models.TickSnapshot {
	return models.TickSnapshot{
		TabID:             c.tabID,
		Status:            c.status,
		Tick:              c.tick,
		SimTime:           round6(c.simTime),
		Speed:             c.speed,
		Warning:           c.lastMNA.Warning,
		PinStates:         map[string]models.PinRuntimeState{},
		WireTypes:         copyMap(c.lastMNA.WireTypes),
		WireNodeIDs:       copyMap(c.lastMNA.WireNodeIDs),
		PinNodeIDs:        copyStringSliceMap(c.lastMNA.PinNodeIDs),
		ComponentStates:   copyMap(c.lastMNA.ComponentStates),
		ActiveWires:       copyMap(c.lastMNA.ActiveWires),
		ActiveCompPaths:   copyIntSliceMap(c.lastMNA.ActiveCompPaths),
		WireCurrents:      copyFloatMap8(c.lastMNA.WireCurrents),
		WireVoltages:      copyFloatMap8(c.lastMNA.WireVoltages),
		WireCurrentsRms:   copyFloatMap8(c.lastMNA.WireCurrentsRms),
		WireVoltagesRms:   copyFloatMap8(c.lastMNA.WireVoltagesRms),
		ComponentVoltages: copyFloatMap8(c.lastMNA.ComponentVoltages),
		ComponentCurrents: copyFloatMap8(c.lastMNA.ComponentCurrents),
		CompCurrentsRms:   copyFloatMap8(c.lastMNA.CompCurrentsRms),
		LedBrightness:     copyFloatMap3(c.lastMNA.LedBrightness),
		AcFrequency:       c.lastMNA.AcFrequency,
		MeterValues:       copyFloatMap8(c.lastMNA.MeterValues),
		SwitchPositions:   map[string]int{},
		ShortCircuit:      c.lastMNA.ShortCircuit,
	}
}
