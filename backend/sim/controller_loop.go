package sim

import (
	"math"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func (c *Controller) stopLoop() {
	c.mu.Lock()
	stopCh, doneCh := c.stopCh, c.doneCh
	c.stopCh, c.doneCh = nil, nil
	c.mu.Unlock()
	if stopCh != nil {
		close(stopCh)
		<-doneCh
	}
}

func (c *Controller) runLoop(stopCh <-chan struct{}, doneCh chan<- struct{}) {
	defer close(doneCh)
	ticker := time.NewTicker(baseTickDur)
	defer ticker.Stop()
	lastWall := time.Now()
	simAccum := 0.0

	for {
		select {
		case <-stopCh:
			return
		case now := <-ticker.C:
			wallDt := math.Min(0.1, math.Max(0, now.Sub(lastWall).Seconds()))
			lastWall = now

			c.mu.Lock()
			if c.status != models.SimRunning {
				c.mu.Unlock()
				return
			}
			simAccum += wallDt * c.speed
			stepDt := baseDt
			if c.isElectronicsLocked() {
				stepDt = baseDt * c.speed
			}
			stepped := false
			for steps := 0; simAccum >= stepDt && steps < 20; steps++ {
				simAccum -= stepDt
				c.advanceTickLocked(stepDt)
				stepped = true
				if c.hasFaultLocked() {
					c.status = models.SimError
					snap := c.snapshotWithScopeLocked()
					c.emitLocked(snap, true)
					c.mu.Unlock()
					return
				}
			}
			if stepped {
				c.maybeEmitLoopLocked()
			}
			c.mu.Unlock()
		}
	}
}

func (c *Controller) hasShortLocked() bool {
	if c.isElectronicsLocked() {
		sc := c.lastMNA.ShortCircuit
		return sc != nil && sc.Active
	}
	sc := c.lastStep.Topology.ShortCircuit
	return sc != nil && sc.Active
}

func (c *Controller) hasFaultLocked() bool {
	if c.isElectronicsLocked() {
		return c.hasShortLocked()
	}
	return c.hasShortLocked() || c.scenario.HasFault()
}

func (c *Controller) finishMutateLocked() models.TickSnapshot {
	shouldStop := false
	if c.hasFaultLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	}
	snap := c.snapshotWithScopeLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

func (c *Controller) syncLatchingLimitsLocked() bool {
	triggered := c.scenario.TriggeredLabels()
	changed := false
	for _, comp := range c.project.Components {
		if comp.Type != "limit_switch" || propStr(comp, "actuationMode", "momentary") != "latching" {
			continue
		}
		now := triggered[componentMatchTag(comp)]
		if now && !c.prevScenarioLimits[comp.ID] {
			if !c.inputs[comp.ID] {
				c.inputs[comp.ID] = true
				changed = true
			}
		}
		c.prevScenarioLimits[comp.ID] = now
	}
	return changed
}

func (c *Controller) analyzeLocked(dt float64) {
	activeSim := c.status == models.SimRunning || c.status == models.SimPaused
	if c.isElectronicsLocked() {
		c.analyzeElectronicsLocked(dt, activeSim)
		return
	}
	if activeSim {
		c.syncLatchingLimitsLocked()
	}
	c.electro.ScenarioTriggeredLabels = c.scenario.TriggeredLabels()
	c.electro.LoadOverrides = c.scenario.MotorLoadOverrides()
	c.lastStep = c.electro.Step(c.project, c.inputs, dt, activeSim)
	scenChanged := c.scenario.Step(c.project, c.lastStep, dt, activeSim)
	latchChanged := activeSim && c.syncLatchingLimitsLocked()
	if (scenChanged || latchChanged) && activeSim {
		c.electro.ScenarioTriggeredLabels = c.scenario.TriggeredLabels()
		c.electro.LoadOverrides = c.scenario.MotorLoadOverrides()
		c.lastStep = c.electro.Step(c.project, c.inputs, 0, activeSim)
		c.scenario.UpdateIndicators(c.project, c.lastStep)
	}
	if activeSim && dt > 0 {
		c.appendElectroScopeSampleLocked()
	}
}

func (c *Controller) advanceTickLocked(dt float64) {
	c.tick++
	if c.isElectronicsLocked() {
		c.mna.SetSimTime(c.simTime)
		c.analyzeLocked(dt)
		c.simTime = c.mna.SimTime()
		return
	}
	c.simTime += dt
	c.analyzeLocked(dt)
}

func (c *Controller) snapshotWithScopeLocked() models.TickSnapshot {
	snap := c.snapshotLocked()
	if c.scopeEnabled {
		snap.ScopeSamples = c.drainScopeBufLocked()
	}
	return snap
}

func (c *Controller) snapshotLocked() models.TickSnapshot {
	c.seq++
	if c.isElectronicsLocked() {
		return c.buildMNASnapshotLocked()
	}
	return models.TickSnapshot{
		TabID: c.tabID, Seq: c.seq, Status: c.status, Tick: c.tick, SimTime: round3(c.simTime), Speed: c.speed,
		PinStates: map[string]models.PinRuntimeState{}, WireTypes: copyMap(c.lastStep.Topology.WireTypes),
		WireNodeIDs: copyMap(c.lastStep.Topology.WireNodeIDs), PinNodeIDs: copyStringSliceMap(c.lastStep.Topology.PinNodeIDs),
		ComponentStates: copyMap(c.lastStep.ComponentStates), MotorDirections: copyMap(c.lastStep.MotorDirections),
		MotorLastDirections: copyMap(c.lastStep.MotorLastDirections),
		MotorSpeeds:         copyFloatMap3(c.lastStep.MotorSpeeds), MotorCurrents: copyFloatMap3(c.lastStep.MotorCurrents),
		MotorModes:    copyMap(c.lastStep.MotorModes),
		TimerProgress: copyFloatMap3(c.lastStep.TimerProgress), ThermalHeat: copyFloatMap3(c.lastStep.ThermalHeat),
		TrippedDevices: copyMap(c.lastStep.TrippedDevices), ActiveWires: copyMap(c.lastStep.ActiveWires),
		ActiveCompPaths: copyIntSliceMap(c.lastStep.ActiveCompPaths),
		WireCurrents:    copyFloatMap3(c.lastStep.WireCurrents), WireVoltages: copyFloatMap3(c.lastStep.WireVoltages),
		MeterValues: copyFloatMap3(c.lastStep.MeterValues), SwitchPositions: copyMap(c.lastStep.SwitchPositions),
		ShortCircuit: c.lastStep.Topology.ShortCircuit,
		Scenario:     c.scenario.Snapshot(),
	}
}

func (c *Controller) maybeEmitLoopLocked() {
	if c.emitter == nil {
		return
	}
	interval := minEmitInterval
	if c.isElectronicsLocked() {
		interval = elecEmitInterval
	}
	if now := time.Now(); c.lastEmit.IsZero() || now.Sub(c.lastEmit) >= interval {
		c.lastEmit = now
		c.emitter("sim:tick", c.snapshotWithScopeLocked())
	}
}

func (c *Controller) emitLocked(snap models.TickSnapshot, force bool) {
	if c.emitter == nil {
		return
	}
	interval := minEmitInterval
	if c.isElectronicsLocked() {
		interval = elecEmitInterval
	}
	if now := time.Now(); force || c.lastEmit.IsZero() || now.Sub(c.lastEmit) >= interval {
		c.lastEmit = now
		c.emitter("sim:tick", snap)
	}
}
