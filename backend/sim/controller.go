package sim

import (
	"sync"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	baseDt          = 0.01                  // 10ms simulated time per tick (100 ticks/s at 1x)
	baseTickDur     = 10 * time.Millisecond // wall-clock interval at 1x speed
	minEmitInterval = 33 * time.Millisecond // ~30 FPS max IPC emit rate
)

// Emitter sends simulation events to the frontend (abstracted for testing).
type Emitter func(event string, data any)

// Controller manages simulation lifecycle, electromechanical state, and throttled emits.
type Controller struct {
	mu       sync.Mutex
	tabID    string
	status   models.SimStatus
	tick     uint64
	simTime  float64
	speed    float64
	project  models.Project
	inputs             map[string]bool
	prevScenarioLimits map[string]bool
	electro            *ElectroState
	scenario           *ScenarioEngine
	lastStep           ElectroStepResult
	emitter            Emitter
	lastEmit           time.Time
	stopCh             chan struct{}
	doneCh             chan struct{}
}

// NewController creates a simulation controller in idle state at 1x speed.
func NewController(emitter Emitter) *Controller {
	return &Controller{
		status:             models.SimIdle,
		speed:              1.0,
		inputs:             make(map[string]bool),
		prevScenarioLimits: make(map[string]bool),
		electro:            NewElectroState(),
		scenario:           NewScenarioEngine(),
		emitter:            emitter,
	}
}

// SetEmitter updates the event emitter callback.
func (c *Controller) SetEmitter(emitter Emitter) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.emitter = emitter
}

// SetTabID assigns the owning tab identifier included in snapshots.
func (c *Controller) SetTabID(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.tabID = id
}

// Status returns the current simulation execution status.
func (c *Controller) Status() models.SimStatus {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.status
}

// SetProject stores the active circuit model and immediately updates topology/colors.
func (c *Controller) SetProject(p models.Project) models.TickSnapshot {
	c.mu.Lock()
	c.project = p
	c.analyzeLocked(0)
	hasFault := c.hasFaultLocked()
	if !hasFault && c.status == models.SimError {
		c.status = models.SimIdle
	}
	shouldStop := hasFault && c.status == models.SimRunning
	if shouldStop {
		c.status = models.SimError
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// SetComponentInput updates an interactive element's state (e.g., pressed button).
func (c *Controller) SetComponentInput(id string, active bool) models.TickSnapshot {
	c.mu.Lock()
	c.inputs[id] = active
	c.analyzeLocked(0)
	shouldStop := false
	if c.hasFaultLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// SetSwitchPosition updates a multi-position switch (e.g., cam switch 0/1/2) during simulation.
func (c *Controller) SetSwitchPosition(id string, pos int) models.TickSnapshot {
	c.mu.Lock()
	c.electro.SwitchPositions[id] = pos
	c.analyzeLocked(0)
	shouldStop := false
	if c.hasFaultLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// UpdateComponentProp updates a single numeric property live (e.g., from Sliders) and re-evaluates.
func (c *Controller) UpdateComponentProp(id string, key string, value float64) models.TickSnapshot {
	c.mu.Lock()
	for i := range c.project.Components {
		if c.project.Components[i].ID == id {
			if c.project.Components[i].Props == nil {
				c.project.Components[i].Props = make(map[string]any)
			}
			c.project.Components[i].Props[key] = value
			break
		}
	}
	c.analyzeLocked(0)
	shouldStop := false
	if c.hasFaultLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// ResetDevice resets a tripped fuse or thermal relay during simulation.
func (c *Controller) ResetDevice(id string) models.TickSnapshot {
	c.mu.Lock()
	c.electro.Protection.ResetDevice(c.project, id)
	c.analyzeLocked(0)
	if !c.hasFaultLocked() && c.status == models.SimError {
		c.status = models.SimPaused
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// ConfigureScenario updates Virtual Plant scenario selection, enable state, and tag bindings.
func (c *Controller) ConfigureScenario(cfg models.ScenarioConfig) models.TickSnapshot {
	c.mu.Lock()
	c.scenario.Configure(cfg)
	c.analyzeLocked(0)
	shouldStop := false
	if c.hasFaultLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	} else if !c.hasFaultLocked() && c.status == models.SimError {
		c.status = models.SimPaused
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// ScenarioAction applies a Virtual Plant control action (reset_box, set_obstacle, set_drain).
func (c *Controller) ScenarioAction(action string, value float64) models.TickSnapshot {
	c.mu.Lock()
	c.scenario.ApplyAction(action, value)
	c.analyzeLocked(0)
	if action == "reset_box" && !c.hasFaultLocked() && c.status == models.SimError {
		c.status = models.SimPaused
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Snapshot returns the current simulation state.
func (c *Controller) Snapshot() models.TickSnapshot {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.snapshotLocked()
}

// Start begins or resumes the simulation loop unless a short circuit is active.
func (c *Controller) Start() models.TickSnapshot {
	c.mu.Lock()
	if c.status == models.SimRunning {
		snap := c.snapshotLocked()
		c.mu.Unlock()
		return snap
	}
	c.status = models.SimRunning
	c.analyzeLocked(0)
	if c.hasFaultLocked() {
		c.status = models.SimError
		snap := c.snapshotLocked()
		c.emitLocked(snap, true)
		c.mu.Unlock()
		return snap
	}
	stopCh, doneCh := make(chan struct{}), make(chan struct{})
	c.stopCh, c.doneCh = stopCh, doneCh
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()

	go c.runLoop(stopCh, doneCh)
	return snap
}

// Pause halts the simulation loop while preserving tick and simTime.
func (c *Controller) Pause() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	if c.status == models.SimRunning {
		c.status = models.SimPaused
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Step advances the simulation by one speed-scaled tick (dt = baseDt * speed).
func (c *Controller) Step() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	c.status = models.SimPaused
	c.advanceTickLocked(baseDt * c.speed)
	if c.hasFaultLocked() {
		c.status = models.SimError
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Reset stops the simulation, clears interactive inputs, coils, timers, and trips.
func (c *Controller) Reset() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	c.status = models.SimIdle
	c.tick = 0
	c.simTime = 0
	c.inputs = make(map[string]bool)
	c.prevScenarioLimits = make(map[string]bool)
	c.electro.Reset()
	c.scenario.ResetState()
	c.analyzeLocked(0)
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// SetSpeed sets the speed multiplier (0.1x, 1x, 2x, 5x).
func (c *Controller) SetSpeed(speed float64) models.TickSnapshot {
	c.mu.Lock()
	c.speed = normalizeSpeed(speed)
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Stop terminates any active background simulation loop.
func (c *Controller) Stop() { c.stopLoop() }
