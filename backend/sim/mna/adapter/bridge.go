// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

import (
	"sync"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// Engine bridges CU-SIM Project schemas to the pure Go solver.Engine.
type Engine struct {
	mu   sync.Mutex
	core *solver.Engine
	proj Project
	nl   *Netlist
}

// NewEngine creates an adapter Engine using AssumptionIdeal defaults.
func NewEngine() *Engine {
	return NewEngineWithOptions(solver.DefaultOptions(solver.AssumptionIdeal))
}

// NewEngineWithOptions creates an adapter Engine with custom SolverOptions.
func NewEngineWithOptions(opts solver.SolverOptions) *Engine {
	return &Engine{
		core: solver.NewEngineWithOptions(opts),
		proj: NewEmptyProject("electronics"),
		nl:   &Netlist{},
	}
}

// SetOptions updates SolverOptions atomically.
func (e *Engine) SetOptions(opts solver.SolverOptions) { e.core.SetOptions(opts) }

// Options returns the active SolverOptions snapshot.
func (e *Engine) Options() solver.SolverOptions { return e.core.Options() }

// SetAssumption switches between AssumptionIdeal and AssumptionRealistic.
func (e *Engine) SetAssumption(mode solver.FidelityMode) { e.core.SetAssumption(mode) }

// Assumption returns the active FidelityMode.
func (e *Engine) Assumption() solver.FidelityMode { return e.core.Assumption() }

// SetSourceCurrentPassive switches source current convention (false=generator, true=SPICE passive).
func (e *Engine) SetSourceCurrentPassive(passive bool) { e.core.SetSourceCurrentPassive(passive) }

// SourceCurrentPassive reports the active source current convention.
func (e *Engine) SourceCurrentPassive() bool { return e.core.SourceCurrentPassive() }

// SimTime returns the monotonic simulation clock in seconds.
func (e *Engine) SimTime() float64 { return e.core.SimTime() }

// SetSimTime sets the monotonic simulation clock in seconds.
func (e *Engine) SetSimTime(t float64) { e.core.SetSimTime(t) }

// InvalidateFactor marks cached LU factors stale.
func (e *Engine) InvalidateFactor() { e.core.InvalidateCache() }

// Stats returns solver factorization/cache diagnostics.
func (e *Engine) Stats() solver.EngineStats { return e.core.Stats() }

// Reset clears simulation time, transient memory, pre-roll history, and LU caches.
func (e *Engine) Reset() {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.core.Reset()
}

// PruneMissing removes pre-roll and solver memory for deleted components/wires.
func (e *Engine) PruneMissing(p Project) {
	pCopy := p.Clone()
	e.mu.Lock()
	defer e.mu.Unlock()
	e.updateLocked(pCopy)
	e.core.InvalidateCache()
}

// UpdateCircuit compiles and installs a deep-cloned snapshot of p for subsequent StepCurrent calls.
func (e *Engine) UpdateCircuit(p Project) {
	pCopy := p.Clone()
	e.mu.Lock()
	defer e.mu.Unlock()
	e.updateLocked(pCopy)
}

func (e *Engine) updateLocked(p Project) {
	e.proj = p
	e.nl = BuildNetlist(p)
	e.core.SetCircuit(BuildCircuit(p, e.nl))
}

// PreRoll returns recent background scope history for the requested target keys.
func (e *Engine) PreRoll(keys []string) map[string]ScopeSeries {
	raw := e.core.PreRoll(keys)
	if len(raw) == 0 {
		return nil
	}
	out := make(map[string]ScopeSeries, len(raw))
	for k, s := range raw {
		out[k] = ScopeSeries{T: s.T, V: s.V, I: s.I}
	}
	return out
}

// Step compiles p and advances the simulation by dt seconds, returning a CU-SIM StepResult.
func (e *Engine) Step(
	p Project,
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	pCopy := p.Clone()
	inCopy := cloneBoolMap(inputs)
	watchCopy := cloneBoolMap(watchKeys)

	e.mu.Lock()
	defer e.mu.Unlock()
	e.updateLocked(pCopy)
	return e.stepLocked(inCopy, dt, activeSim, watchCopy)
}

// StepCurrent advances the currently installed circuit (via UpdateCircuit) by dt seconds.
func (e *Engine) StepCurrent(
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	inCopy := cloneBoolMap(inputs)
	watchCopy := cloneBoolMap(watchKeys)

	e.mu.Lock()
	defer e.mu.Unlock()
	return e.stepLocked(inCopy, dt, activeSim, watchCopy)
}

func (e *Engine) stepLocked(
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	out := e.core.StepWithWatch(dt, inputs, watchKeys, activeSim)
	return e.buildStepResult(inputs, dt, activeSim, out)
}

func cloneBoolMap(m map[string]bool) map[string]bool {
	if m == nil {
		return nil
	}
	out := make(map[string]bool, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}

// EstimateFrequency detects waveform frequency (Hz) from adapter.ScopeSample slices.
func EstimateFrequency(samples []ScopeSample) float64 {
	if len(samples) == 0 {
		return 0
	}
	s := make([]solver.ScopeSample, len(samples))
	for i, v := range samples {
		s[i] = solver.ScopeSample{T: v.T, V: v.V, I: v.I}
	}
	return solver.EstimateFrequency(s)
}

// EstimateDutyCycle computes PWM duty cycle (%) over complete rising-to-rising periods.
func EstimateDutyCycle(samples []ScopeSample) float64 {
	if len(samples) == 0 {
		return 0
	}
	s := make([]solver.ScopeSample, len(samples))
	for i, v := range samples {
		s[i] = solver.ScopeSample{T: v.T, V: v.V, I: v.I}
	}
	return solver.EstimateDutyCycle(s)
}
