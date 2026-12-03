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
	mu              sync.Mutex
	status          models.SimStatus
	tick            uint64
	simTime         float64
	speed           float64
	project         models.Project
	inputs          map[string]bool
	electro         *ElectroState
	wireTypes       map[string]string
	componentStates map[string]bool
	motorDirections map[string]int
	timerProgress   map[string]float64
	shortCircuit    *models.ShortCircuitInfo
	emitter         Emitter
	lastEmit        time.Time
	stopCh          chan struct{}
	doneCh          chan struct{}
}

// NewController creates a simulation controller in idle state at 1x speed.
func NewController(emitter Emitter) *Controller {
	return &Controller{
		status:          models.SimIdle,
		speed:           1.0,
		inputs:          make(map[string]bool),
		electro:         NewElectroState(),
		wireTypes:       make(map[string]string),
		componentStates: make(map[string]bool),
		motorDirections: make(map[string]int),
		timerProgress:   make(map[string]float64),
		emitter:         emitter,
	}
}

// SetEmitter updates the event emitter callback.
func (c *Controller) SetEmitter(emitter Emitter) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.emitter = emitter
}

// SetProject stores the active circuit model and immediately updates topology/colors.
func (c *Controller) SetProject(p models.Project) models.TickSnapshot {
	c.mu.Lock()
	c.project = p
	c.analyzeLocked(0)
	hasShort := c.shortCircuit != nil && c.shortCircuit.Active
	if !hasShort && c.status == models.SimError {
		c.status = models.SimIdle
	}
	shouldStop := hasShort && c.status == models.SimRunning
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

// SetComponentInput updates an interactive element's state (e.g., pressed push button).
func (c *Controller) SetComponentInput(id string, active bool) models.TickSnapshot {
	c.mu.Lock()
	c.inputs[id] = active
	c.analyzeLocked(0)
	shouldStop := false
	if c.shortCircuit != nil && c.shortCircuit.Active && c.status == models.SimRunning {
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
	if c.shortCircuit != nil && c.shortCircuit.Active {
		c.status = models.SimError
		snap := c.snapshotLocked()
		c.emitLocked(snap, true)
		c.mu.Unlock()
		return snap
	}
	stopCh := make(chan struct{})
	doneCh := make(chan struct{})
	c.stopCh = stopCh
	c.doneCh = doneCh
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

// Step advances the simulation by a single tick when paused or idle.
func (c *Controller) Step() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	c.status = models.SimPaused
	c.advanceTickLocked()
	if c.shortCircuit != nil && c.shortCircuit.Active {
		c.status = models.SimError
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	return snap
}

// Reset stops the simulation, clears interactive inputs, coils, and timers.
func (c *Controller) Reset() models.TickSnapshot {
	c.stopLoop()
	c.mu.Lock()
	c.status = models.SimIdle
	c.tick = 0
	c.simTime = 0
	c.inputs = make(map[string]bool)
	c.electro.Reset()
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
	for {
		c.mu.Lock()
		if c.status != models.SimRunning {
			c.mu.Unlock()
			return
		}
		interval := time.Duration(float64(baseTickDur) / c.speed)
		if interval < time.Millisecond {
			interval = time.Millisecond
		}
		c.mu.Unlock()

		timer := time.NewTimer(interval)
		select {
		case <-stopCh:
			timer.Stop()
			return
		case <-timer.C:
			c.mu.Lock()
			if c.status != models.SimRunning {
				c.mu.Unlock()
				return
			}
			c.advanceTickLocked()
			if c.shortCircuit != nil && c.shortCircuit.Active {
				c.status = models.SimError
				snap := c.snapshotLocked()
				c.emitLocked(snap, true)
				c.mu.Unlock()
				return
			}
			snap := c.snapshotLocked()
			c.emitLocked(snap, false)
			c.mu.Unlock()
		}
	}
}

func (c *Controller) analyzeLocked(dt float64) {
	activeSim := c.status == models.SimRunning || c.status == models.SimPaused
	res := c.electro.Step(c.project, c.inputs, dt, activeSim)
	c.wireTypes = res.Topology.WireTypes
	c.shortCircuit = res.Topology.ShortCircuit
	c.componentStates = res.ComponentStates
	c.motorDirections = res.MotorDirections
	c.timerProgress = res.TimerProgress
}

func (c *Controller) advanceTickLocked() {
	c.tick++
	c.simTime += baseDt
	c.analyzeLocked(baseDt)
}

func (c *Controller) snapshotLocked() models.TickSnapshot {
	return models.TickSnapshot{
		Status: c.status, Tick: c.tick, SimTime: c.simTime, Speed: c.speed,
		PinStates: map[string]models.PinRuntimeState{}, WireTypes: copyMap(c.wireTypes),
		ComponentStates: copyMap(c.componentStates), MotorDirections: copyMap(c.motorDirections),
		TimerProgress: copyMap(c.timerProgress), ShortCircuit: c.shortCircuit,
	}
}

func copyMap[V any](src map[string]V) map[string]V {
	dst := make(map[string]V, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func (c *Controller) emitLocked(snap models.TickSnapshot, force bool) {
	if c.emitter == nil {
		return
	}
	if now := time.Now(); force || c.lastEmit.IsZero() || now.Sub(c.lastEmit) >= minEmitInterval {
		c.lastEmit = now
		c.emitter("sim:tick", snap)
	}
}

func normalizeSpeed(speed float64) float64 {
	if speed <= 0.15 {
		return 0.1
	} else if speed <= 1.5 {
		return 1.0
	} else if speed <= 3.5 {
		return 2.0
	}
	return 5.0
}
