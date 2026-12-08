package sim

import (
	"log"
	"math"
	"runtime/debug"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func (c *Controller) withMu(fn func()) {
	c.mu.Lock()
	defer c.mu.Unlock()
	fn()
}

func (c *Controller) recoverSafe(method string, out *models.TickSnapshot) {
	if r := recover(); r != nil {
		log.Printf("[sim.Controller.%s] recovered panic: %v\n%s", method, r, debug.Stack())
		c.mu.Lock()
		if c.status == models.SimRunning {
			c.status = models.SimPaused
		}
		snap := c.snapshotLocked()
		c.emitLocked(snap, true)
		c.mu.Unlock()
		if out != nil {
			*out = snap
		}
	}
}

func (c *Controller) runLoopTickSafe(now time.Time, lastWall *time.Time, simAccum *float64) (shouldExit bool) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[sim.Controller.runLoop] recovered panic: %v\n%s", r, debug.Stack())
			c.mu.Lock()
			if c.status == models.SimRunning {
				c.status = models.SimPaused
			}
			snap := c.snapshotLocked()
			c.emitLocked(snap, true)
			c.mu.Unlock()
			shouldExit = true
		}
	}()

	wallDt := math.Min(0.1, math.Max(0, now.Sub(*lastWall).Seconds()))
	*lastWall = now

	c.mu.Lock()
	defer c.mu.Unlock()
	if c.status != models.SimRunning {
		return true
	}
	*simAccum += wallDt * c.speed
	stepDt := baseDt
	if c.isElectronicsLocked() {
		stepDt = baseDt * c.speed
	}
	if maxAccum := stepDt * 20; *simAccum > maxAccum {
		*simAccum = maxAccum
	}
	stepped := false
	for steps := 0; *simAccum >= stepDt && steps < 20; steps++ {
		*simAccum -= stepDt
		c.advanceTickLocked(stepDt)
		stepped = true
		if c.hasFaultLocked() {
			c.status = models.SimError
			snap := c.snapshotWithScopeLocked()
			c.emitLocked(snap, true)
			return true
		}
	}
	if stepped {
		c.maybeEmitLoopLocked()
	}
	return false
}

// ResetDevice resets a tripped fuse or thermal relay during simulation.
func (c *Controller) ResetDevice(id string) (snap models.TickSnapshot) {
	defer c.recoverSafe("ResetDevice", &snap)
	c.withMu(func() {
		c.electro.Protection.ResetDevice(c.project, id)
		c.analyzeLocked(0)
		if !c.hasFaultLocked() && c.status == models.SimError {
			c.status = models.SimPaused
		}
		snap = c.snapshotWithScopeLocked()
		c.emitLocked(snap, true)
	})
	return snap
}

// ConfigureScenario updates Virtual Plant scenario selection, enable state, and tag bindings.
func (c *Controller) ConfigureScenario(cfg models.ScenarioConfig) (snap models.TickSnapshot) {
	defer c.recoverSafe("ConfigureScenario", &snap)
	var shouldStop bool
	c.withMu(func() {
		c.scenario.Configure(cfg)
		c.analyzeLocked(0)
		if c.hasFaultLocked() && c.status == models.SimRunning {
			c.status = models.SimError
			shouldStop = true
		} else if !c.hasFaultLocked() && c.status == models.SimError {
			c.status = models.SimPaused
		}
		snap = c.snapshotWithScopeLocked()
		c.emitLocked(snap, true)
	})
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// ScenarioAction applies a Virtual Plant control action (reset_box, set_obstacle, set_drain).
func (c *Controller) ScenarioAction(action string, value float64) (snap models.TickSnapshot) {
	defer c.recoverSafe("ScenarioAction", &snap)
	c.withMu(func() {
		c.scenario.ApplyAction(action, value)
		c.analyzeLocked(0)
		if action == "reset_box" && !c.hasFaultLocked() && c.status == models.SimError {
			c.status = models.SimPaused
		}
		snap = c.snapshotWithScopeLocked()
		c.emitLocked(snap, true)
	})
	return snap
}
