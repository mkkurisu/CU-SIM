package sim

import (
	"math"
	"sync"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna"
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
	mu                   sync.Mutex
	tabID                string
	status               models.SimStatus
	tick                 uint64
	seq                  uint64
	simTime              float64
	speed                float64
	elecSpeedInit        bool
	project              models.Project
	inputs               map[string]bool
	prevScenarioLimits   map[string]bool
	electro              *ElectroState
	mna                  *mna.Engine
	electronicAssumption string
	mnaSynced            bool
	scenario             *ScenarioEngine
	lastStep             ElectroStepResult
	lastMNA              mna.StepResult
	scopeEnabled         bool
	scopeWatch           map[string]bool
	scopeBuf             map[string][]models.ScopeSample
	emitter              Emitter
	lastEmit             time.Time
	lastScopeEmit        time.Time
	stopCh               chan struct{}
	doneCh               chan struct{}
}

// NewController creates a simulation controller in idle state at 1x speed.
func NewController(emitter Emitter) *Controller {
	return &Controller{
		status:               models.SimIdle,
		speed:                1.0,
		inputs:               make(map[string]bool),
		prevScenarioLimits:   make(map[string]bool),
		electro:              NewElectroState(),
		mna:                  mna.NewEngine(),
		electronicAssumption: "ideal",
		scenario:             NewScenarioEngine(),
		scopeWatch:           make(map[string]bool),
		scopeBuf:             make(map[string][]models.ScopeSample),
		emitter:              emitter,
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

// SetProject stores a deep copy of the active circuit model and immediately updates topology/colors.
func (c *Controller) SetProject(p models.Project) (snap models.TickSnapshot) {
	defer c.recoverSafe("SetProject", &snap)
	cp := p.Clone()
	var shouldStop bool
	c.withMu(func() {
		c.project = cp
		c.mnaSynced = false
		pruneMissingBoolMaps(cp, c.inputs, c.prevScenarioLimits)
		c.electro.PruneMissing(cp)
		if c.isElectronicsLocked() {
			if !c.elecSpeedInit {
				c.speed = defaultElecSpeed
				c.elecSpeedInit = true
			}
			c.mna.PruneMissing(cp)
			c.mnaSynced = true
		}
		c.analyzeLocked(0)
		if !c.hasFaultLocked() && c.status == models.SimError {
			c.status = models.SimIdle
		}
		snap, shouldStop = c.finishMutateStateLocked()
	})
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// SetComponentInput updates an interactive element's state (e.g., pressed button).
func (c *Controller) SetComponentInput(id string, active bool) (snap models.TickSnapshot) {
	defer c.recoverSafe("SetComponentInput", &snap)
	var shouldStop bool
	c.withMu(func() {
		c.inputs[id] = active
		c.analyzeLocked(0)
		snap, shouldStop = c.finishMutateStateLocked()
	})
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// SetSwitchPosition updates a multi-position switch (e.g., cam switch 0/1/2) during simulation.
func (c *Controller) SetSwitchPosition(id string, pos int) (snap models.TickSnapshot) {
	defer c.recoverSafe("SetSwitchPosition", &snap)
	var shouldStop bool
	c.withMu(func() {
		c.electro.SwitchPositions[id] = pos
		c.analyzeLocked(0)
		snap, shouldStop = c.finishMutateStateLocked()
	})
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// UpdateComponentProp updates a single numeric property live (e.g., from Sliders) and re-evaluates.
func (c *Controller) UpdateComponentProp(id string, key string, value float64) (snap models.TickSnapshot) {
	defer c.recoverSafe("UpdateComponentProp", &snap)
	var shouldStop bool
	c.withMu(func() {
		if !math.IsNaN(value) && !math.IsInf(value, 0) {
			for i := range c.project.Components {
				if c.project.Components[i].ID == id {
					if c.project.Components[i].Props == nil {
						c.project.Components[i].Props = make(map[string]any)
					}
					c.project.Components[i].Props[key] = value
					break
				}
			}
			if c.isElectronicsLocked() {
				c.mnaSynced = false
				c.mna.InvalidateFactor()
			}
		}
		c.analyzeLocked(0)
		snap, shouldStop = c.finishMutateStateLocked()
	})
	if shouldStop {
		c.stopLoop()
	}
	return snap
}

// Snapshot returns the current simulation state.
func (c *Controller) Snapshot() models.TickSnapshot {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.snapshotLocked()
}

// Start begins or resumes the simulation loop unless a short circuit is active.
func (c *Controller) Start() (snap models.TickSnapshot) {
	defer c.recoverSafe("Start", &snap)
	var stopCh, doneCh chan struct{}
	c.withMu(func() {
		if c.status == models.SimRunning {
			snap = c.snapshotLocked()
			return
		}
		c.status = models.SimRunning
		c.analyzeLocked(0)
		if c.hasFaultLocked() {
			c.status = models.SimError
			snap = c.snapshotLocked()
			c.emitLocked(snap, true)
			return
		}
		stopCh, doneCh = make(chan struct{}), make(chan struct{})
		c.stopCh, c.doneCh = stopCh, doneCh
		snap = c.snapshotLocked()
		c.emitLocked(snap, true)
	})
	if stopCh != nil {
		go c.runLoop(stopCh, doneCh)
	}
	return snap
}

// Pause halts the simulation loop while preserving tick and simTime.
func (c *Controller) Pause() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	if c.status == models.SimRunning {
		c.status = models.SimPaused
	}
	snap := c.snapshotWithScopeLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Step advances the simulation by one speed-scaled tick (dt = baseDt * speed).
func (c *Controller) Step() (snap models.TickSnapshot) {
	defer c.recoverSafe("Step", &snap)
	c.stopLoop()
	c.withMu(func() {
		c.status = models.SimPaused
		c.advanceTickLocked(baseDt * c.speed)
		if c.hasFaultLocked() {
			c.status = models.SimError
		}
		snap = c.snapshotWithScopeLocked()
		c.emitLocked(snap, true)
	})
	return snap
}

// Reset stops the simulation, clears interactive inputs, coils, timers, and trips.
func (c *Controller) Reset() (snap models.TickSnapshot) {
	defer c.recoverSafe("Reset", &snap)
	c.stopLoop()
	c.withMu(func() {
		c.status = models.SimIdle
		c.tick = 0
		c.simTime = 0
		c.inputs = make(map[string]bool)
		c.prevScenarioLimits = make(map[string]bool)
		c.electro.Reset()
		c.mna.Reset()
		c.mnaSynced = false
		c.scopeBuf = make(map[string][]models.ScopeSample)
		c.lastScopeEmit = time.Time{}
		c.scenario.ResetState()
		c.analyzeLocked(0)
		snap = c.snapshotLocked()
		c.emitLocked(snap, true)
	})
	return snap
}

// SetSpeed sets the speed multiplier (0.1x..5x electromechanical; 1ms/s..1x electronics).
func (c *Controller) SetSpeed(speed float64) models.TickSnapshot {
	c.mu.Lock()
	if c.isElectronicsLocked() {
		c.speed = normalizeElecSpeed(speed)
		c.elecSpeedInit = true
	} else {
		c.speed = normalizeSpeed(speed)
	}
	snap := c.snapshotWithScopeLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Stop terminates any active background simulation loop.
func (c *Controller) Stop() { c.stopLoop() }
