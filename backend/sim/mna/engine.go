// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package mna

import (
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// StepResult holds all solved node/branch/wire electrical values and optional scope batches.
type StepResult struct {
	WireNodeIDs       map[string]string
	PinNodeIDs        map[string][]string
	WireTypes         map[string]string
	ComponentStates   map[string]bool
	ActiveWires       map[string]int
	ActiveCompPaths   map[string][]int
	WireCurrents      map[string]float64
	WireVoltages      map[string]float64
	WireCurrentsRms   map[string]float64
	WireVoltagesRms   map[string]float64
	ComponentVoltages map[string]float64
	ComponentCurrents map[string]float64
	CompVoltagesRms   map[string]float64
	CompCurrentsRms   map[string]float64
	ComponentPowers   map[string]float64
	CompPowersAvg     map[string]float64
	PinVoltages       map[string][]float64
	MeterValues       map[string]float64
	LedBrightness     map[string]float64
	SemiStates        map[string]models.SemiState
	AcFrequency       float64
	Warning           string
	ShortCircuit      *models.ShortCircuitInfo
	ScopeSamples      map[string][]models.ScopeSample
}

// Engine adapts CU-SIM models.Project calls to the CU-MNA adapter.Engine.
type Engine struct {
	core *adapter.Engine
}

// NewEngine creates an initialized MNA simulation engine with ideal defaults.
func NewEngine() *Engine {
	return &Engine{core: adapter.NewEngine()}
}

// NewEngineWithOptions creates an initialized MNA simulation engine with custom SolverOptions.
func NewEngineWithOptions(opts solver.SolverOptions) *Engine {
	return &Engine{core: adapter.NewEngineWithOptions(opts)}
}

// SetAssumption switches between AssumptionIdeal and AssumptionRealistic.
func (e *Engine) SetAssumption(mode solver.FidelityMode) {
	e.core.SetAssumption(mode)
}

// SetAssumptionMode switches assumption mode from a string ("ideal" or "realistic").
func (e *Engine) SetAssumptionMode(mode string) {
	if strings.ToLower(strings.TrimSpace(mode)) == string(solver.AssumptionRealistic) {
		e.core.SetAssumption(solver.AssumptionRealistic)
		return
	}
	e.core.SetAssumption(solver.AssumptionIdeal)
}

// Assumption returns the active solver FidelityMode.
func (e *Engine) Assumption() solver.FidelityMode {
	return e.core.Assumption()
}

// SetSourceCurrentPassive toggles whether independent sources use SPICE passive sign convention.
func (e *Engine) SetSourceCurrentPassive(passive bool) {
	e.core.SetSourceCurrentPassive(passive)
}

// SourceCurrentPassive reports whether independent sources use SPICE passive sign convention.
func (e *Engine) SourceCurrentPassive() bool {
	return e.core.SourceCurrentPassive()
}

// SetSimTime sets the engine's monotonic simulation clock in seconds.
func (e *Engine) SetSimTime(t float64) {
	e.core.SetSimTime(t)
}

// SimTime returns the engine's current simulation clock in seconds.
func (e *Engine) SimTime() float64 {
	return e.core.SimTime()
}

// InvalidateFactor marks cached nonlinear and LU factors stale.
func (e *Engine) InvalidateFactor() {
	e.core.InvalidateFactor()
}

// Reset clears transient memory, pre-roll history, simulation time, and LU cache.
func (e *Engine) Reset() {
	e.core.Reset()
}

// PruneMissing drops transient memory and pre-roll history for deleted components/wires.
func (e *Engine) PruneMissing(p models.Project) {
	e.core.PruneMissing(toAdapterProject(p))
}

// UpdateCircuit compiles and installs p for subsequent StepCurrent calls.
func (e *Engine) UpdateCircuit(p models.Project) {
	e.core.UpdateCircuit(toAdapterProject(p))
}

// Step compiles p and advances the circuit by dt seconds.
func (e *Engine) Step(
	p models.Project,
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	return fromAdapterStepResult(e.core.Step(toAdapterProject(p), inputs, dt, activeSim, watchKeys))
}

// StepCurrent advances the currently installed circuit by dt seconds.
func (e *Engine) StepCurrent(
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	return fromAdapterStepResult(e.core.StepCurrent(inputs, dt, activeSim, watchKeys))
}

// PreRoll returns recent background scope history for the requested target keys.
func (e *Engine) PreRoll(keys []string) map[string]models.ScopeSeries {
	return fromAdapterPreRoll(e.core.PreRoll(keys))
}

// Stats returns solver factorization/cache diagnostics.
func (e *Engine) Stats() solver.EngineStats {
	return e.core.Stats()
}

// EstimateFrequency detects signal frequency (Hz) from CU-SIM ScopeSample slices.
func EstimateFrequency(samples []models.ScopeSample) float64 {
	return adapter.EstimateFrequency(toAdapterScopeSamples(samples))
}

// EstimateDutyCycle computes PWM duty cycle (%) over complete rising-to-rising periods.
func EstimateDutyCycle(samples []models.ScopeSample) float64 {
	return adapter.EstimateDutyCycle(toAdapterScopeSamples(samples))
}
