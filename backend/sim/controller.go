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
	status   models.SimStatus
	tick     uint64
	simTime  float64
	speed    float64
	project  models.Project
	inputs   map[string]bool
	electro  *ElectroState
	lastStep ElectroStepResult
	emitter  Emitter
	lastEmit time.Time
	stopCh   chan struct{}
	doneCh   chan struct{}
}

// NewController creates a simulation controller in idle state at 1x speed.
func NewController(emitter Emitter) *Controller {
	return &Controller{
		status:  models.SimIdle,
		speed:   1.0,
		inputs:  make(map[string]bool),
		electro: NewElectroState(),
		emitter: emitter,
	}
}

// SetEmitter updates the event emitter callback.
func (c *Controller) SetEmitter(emitter Emitter) {
	c.mu.Lock(); defer c.mu.Unlock()
	c.emitter = emitter
}

// SetProject stores the active circuit model and immediately updates topology/colors.
func (c *Controller) SetProject(p models.Project) models.TickSnapshot {
	c.mu.Lock()
	c.project = p
	c.analyzeLocked(0)
	hasShort := c.hasShortLocked()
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
	if shouldStop { c.stopLoop() }
	return snap
}

// SetComponentInput updates an interactive element's state (e.g., pressed button).
func (c *Controller) SetComponentInput(id string, active bool) models.TickSnapshot {
	c.mu.Lock()
	c.inputs[id] = active
	c.analyzeLocked(0)
	shouldStop := false
	if c.hasShortLocked() && c.status == models.SimRunning {
		c.status = models.SimError
		shouldStop = true
	}
	snap := c.snapshotLocked()
	c.emitLocked(snap, true)
	c.mu.Unlock()
	if shouldStop { c.stopLoop() }
	return snap
}

// ResetDevice resets a tripped fuse or thermal relay during simulation.
func (c *Controller) ResetDevice(id string) models.TickSnapshot {
	c.mu.Lock()
	c.electro.Protection.ResetDevice(c.project, id)
	c.analyzeLocked(0)
	if !c.hasShortLocked() && c.status == models.SimError {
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
	if c.hasShortLocked() {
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
	if c.hasShortLocked() {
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
			c.advanceTickLocked(baseDt)
			if c.hasShortLocked() {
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

func (c *Controller) hasShortLocked() bool {
	sc := c.lastStep.Topology.ShortCircuit
	return sc != nil && sc.Active
}

func (c *Controller) analyzeLocked(dt float64) {
	activeSim := c.status == models.SimRunning || c.status == models.SimPaused
	c.lastStep = c.electro.Step(c.project, c.inputs, dt, activeSim)
}

func (c *Controller) advanceTickLocked(dt float64) {
	c.tick++
	c.simTime += dt
	c.analyzeLocked(dt)
}

func (c *Controller) snapshotLocked() models.TickSnapshot {
	return models.TickSnapshot{
		Status: c.status, Tick: c.tick, SimTime: c.simTime, Speed: c.speed,
		PinStates: map[string]models.PinRuntimeState{}, WireTypes: copyMap(c.lastStep.Topology.WireTypes),
		ComponentStates: copyMap(c.lastStep.ComponentStates), MotorDirections: copyMap(c.lastStep.MotorDirections),
		MotorSpeeds: copyMap(c.lastStep.MotorSpeeds), MotorCurrents: copyMap(c.lastStep.MotorCurrents),
		TimerProgress: copyMap(c.lastStep.TimerProgress), ThermalHeat: copyMap(c.lastStep.ThermalHeat),
		TrippedDevices: copyMap(c.lastStep.TrippedDevices), ActiveWires: copyMap(c.lastStep.ActiveWires),
		ShortCircuit: c.lastStep.Topology.ShortCircuit,
	}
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

func copyMap[V any](src map[string]V) map[string]V {
	dst := make(map[string]V, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func normalizeSpeed(speed float64) float64 {
	if speed <= 0.15 { return 0.1 }
	if speed <= 1.5 { return 1.0 }
	if speed <= 3.5 { return 2.0 }
	return 5.0
}
