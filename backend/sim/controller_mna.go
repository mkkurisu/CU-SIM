package sim

import (
	"math"
	"strings"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

const (
	elecEmitInterval = 16 * time.Millisecond
	defaultElecSpeed = 0.01
	minElecSpeed     = 0.0005
	maxElecSpeed     = 1.0
)

func normalizeElecSpeed(speed float64) float64 {
	if math.IsNaN(speed) || math.IsInf(speed, 0) || speed <= 0 {
		return defaultElecSpeed
	}
	if speed < minElecSpeed {
		return minElecSpeed
	}
	if speed > maxElecSpeed {
		return maxElecSpeed
	}
	return speed
}

func (c *Controller) isElectronicsLocked() bool {
	return c.project.Meta.Module == "electronics"
}

func normalizeElectronicAssumption(mode string) string {
	if strings.ToLower(strings.TrimSpace(mode)) == "realistic" {
		return "realistic"
	}
	return "ideal"
}

// ElectronicAssumption returns the active electronics simulation assumption ("ideal" or "realistic").
func (c *Controller) ElectronicAssumption() string {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.electronicAssumption == "realistic" {
		return "realistic"
	}
	return "ideal"
}

// SetElectronicAssumption configures "ideal" or "realistic" MNA physics and refreshes active simulation.
func (c *Controller) SetElectronicAssumption(mode string) {
	norm := normalizeElectronicAssumption(mode)
	c.mu.Lock()
	c.electronicAssumption = norm
	if norm == "realistic" {
		c.mna.SetAssumption(solver.AssumptionRealistic)
	} else {
		c.mna.SetAssumption(solver.AssumptionIdeal)
	}
	c.mna.InvalidateFactor()
	if c.isElectronicsLocked() && c.status != models.SimIdle {
		c.analyzeLocked(0)
		snap := c.snapshotLocked()
		c.emitLocked(snap, true)
	}
	c.mu.Unlock()
}

// SetSourceCurrentPassive configures whether MNA independent sources use SPICE passive current sign.
func (c *Controller) SetSourceCurrentPassive(passive bool) {
	c.mu.Lock()
	c.mna.SetSourceCurrentPassive(passive)
	if c.isElectronicsLocked() && c.status != models.SimIdle {
		c.analyzeLocked(0)
		snap := c.snapshotLocked()
		c.emitLocked(snap, true)
	}
	c.mu.Unlock()
}

func (c *Controller) analyzeElectronicsLocked(dt float64, activeSim bool) {
	var watch map[string]bool
	if c.scopeEnabled && activeSim && dt > 0 && len(c.scopeWatch) > 0 {
		watch = c.scopeWatch
	}
	if !c.mnaSynced {
		c.mna.UpdateCircuit(c.project)
		c.mnaSynced = true
	}
	c.mna.SetSimTime(c.simTime)
	c.lastMNA = c.mna.StepCurrent(c.inputs, dt, activeSim, watch)
	if len(c.lastMNA.ScopeSamples) > 0 {
		for k, batch := range c.lastMNA.ScopeSamples {
			buf := c.scopeBuf[k]
			for _, s := range batch {
				if n := len(buf); n > 0 {
					lastT := buf[n-1].T
					if s.T < lastT-1e-3 {
						buf = buf[:0]
					} else if s.T <= lastT+1e-12 {
						continue
					}
				}
				buf = append(buf, s)
			}
			if len(buf) > maxScopePending {
				buf = buf[len(buf)-maxScopePending:]
			}
			c.scopeBuf[k] = buf
		}
	}
}

func (c *Controller) buildMNASnapshotLocked() models.TickSnapshot {
	return models.TickSnapshot{
		TabID:             c.tabID,
		Seq:               c.seq,
		Status:            c.status,
		Tick:              c.tick,
		SimTime:           round7(c.simTime),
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
		CompVoltagesRms:   copyFloatMap8(c.lastMNA.CompVoltagesRms),
		CompCurrentsRms:   copyFloatMap8(c.lastMNA.CompCurrentsRms),
		ComponentPowers:   copyFloatMap8(c.lastMNA.ComponentPowers),
		CompPowersAvg:     copyFloatMap8(c.lastMNA.CompPowersAvg),
		PinVoltages:       copyFloatSliceMap8(c.lastMNA.PinVoltages),
		LedBrightness:     copyFloatMap3(c.lastMNA.LedBrightness),
		AcFrequency:       c.lastMNA.AcFrequency,
		MeterValues:       copyFloatMap8(c.lastMNA.MeterValues),
		SwitchPositions:   map[string]int{},
		SemiStates:        copySemiStates(c.lastMNA.SemiStates),
		ShortCircuit:      c.lastMNA.ShortCircuit,
	}
}

func copySemiStates(src map[string]models.SemiState) map[string]models.SemiState {
	if len(src) == 0 {
		return nil
	}
	r8 := func(v float64) float64 { return math.Round(v*1e8) / 1e8 }
	out := make(map[string]models.SemiState, len(src))
	for k, s := range src {
		out[k] = models.SemiState{
			Region:   s.Region,
			V1:       r8(s.V1),
			V2:       r8(s.V2),
			I1:       r8(s.I1),
			I2:       r8(s.I2),
			I3:       r8(s.I3),
			Gm:       r8(s.Gm),
			Power:    r8(s.Power),
			Overload: s.Overload,
		}
	}
	return out
}

func copyFloatSliceMap8(src map[string][]float64) map[string][]float64 {
	if len(src) == 0 {
		return nil
	}
	out := make(map[string][]float64, len(src))
	for k, v := range src {
		cp := make([]float64, len(v))
		for i, x := range v {
			cp[i] = math.Round(x*1e8) / 1e8
		}
		out[k] = cp
	}
	return out
}
