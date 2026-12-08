// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import (
	"fmt"
	"strings"
	"sync"
)

// Engine executes thread-safe pure Go Modified Nodal Analysis with LU caching and adaptive stepping.
type Engine struct {
	mu            sync.Mutex
	opts          SolverOptions
	simTime       float64
	isDCStep      bool
	circuit       *Circuit
	elems         []Element
	elemStates    []ElementState
	totalNodes    int
	numBranches   int
	elemMem       map[string]any
	flow          *FlowSolver
	flowSig       string
	lu            LUFactor
	linearKey     string
	matKey        string
	linearValid   bool
	nlFactorValid bool
	lastTopoHash  string
	origA         []float64
	workA         []float64
	zBuf          []float64
	xBuf          []float64
	rollStats     *rollingStats
	preRoll       *preRollBuffer
	stats         EngineStats
}

// NewEngine creates an initialized MNA Engine with AssumptionIdeal defaults.
func NewEngine() *Engine {
	return NewEngineWithOptions(DefaultOptions(AssumptionIdeal))
}

// NewEngineWithOptions creates an initialized MNA Engine with the given SolverOptions.
func NewEngineWithOptions(opts SolverOptions) *Engine {
	if opts.Assumption == "" {
		opts.Assumption = AssumptionIdeal
	}
	if opts.DefaultSubDt <= 0 {
		opts.DefaultSubDt = 100e-6
	}
	if opts.MinSubDt <= 0 {
		opts.MinSubDt = 0.5e-6
	}
	if opts.MaxSubsteps <= 0 {
		opts.MaxSubsteps = 1000
	}
	if opts.MaxNRIter <= 0 {
		opts.MaxNRIter = 100
	}
	return &Engine{
		opts:      opts,
		elemMem:   make(map[string]any),
		rollStats: newRollingStats(0.04),
		preRoll:   newPreRollBuffer(),
	}
}

// SetOptions atomically updates SolverOptions and invalidates cached matrices.
func (e *Engine) SetOptions(opts SolverOptions) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.opts = opts
	e.invalidateLocked()
}

// Options returns a snapshot of the current SolverOptions.
func (e *Engine) Options() SolverOptions {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.opts
}

// SetAssumption switches between AssumptionIdeal and AssumptionRealistic while preserving
// user-specified non-default tolerances and sign convention.
func (e *Engine) SetAssumption(mode FidelityMode) {
	e.mu.Lock()
	defer e.mu.Unlock()
	def := DefaultOptions(mode)
	e.opts.Assumption = def.Assumption
	e.opts.Parasitics = def.Parasitics
	e.invalidateLocked()
}

// Assumption returns the active FidelityMode.
func (e *Engine) Assumption() FidelityMode {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.opts.Assumption
}

// SetSourceCurrentPassive sets generator (false) or SPICE passive (true) source current convention.
func (e *Engine) SetSourceCurrentPassive(passive bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.opts.SourceCurrentPassive != passive {
		e.opts.SourceCurrentPassive = passive
		e.rollStats.clear()
	}
}

// SourceCurrentPassive reports whether source currents use SPICE passive convention.
func (e *Engine) SourceCurrentPassive() bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.opts.SourceCurrentPassive
}

// SetSimTime sets the monotonic simulation clock in seconds.
func (e *Engine) SetSimTime(t float64) {
	e.mu.Lock()
	e.simTime = t
	e.mu.Unlock()
}

// SimTime returns the current simulation clock in seconds.
func (e *Engine) SimTime() float64 {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.simTime
}

// InvalidateCache forces LU re-factorization on the next substep.
func (e *Engine) InvalidateCache() {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.invalidateLocked()
}

func (e *Engine) invalidateLocked() {
	e.lu.Invalidate()
	e.linearKey = ""
	e.matKey = ""
	e.linearValid = false
	e.nlFactorValid = false
}

// Stats returns a snapshot of factorization/cache diagnostics.
func (e *Engine) Stats() EngineStats {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.stats
}

// Reset clears simulation time, element transient memory, rolling stats, and LU caches.
func (e *Engine) Reset() {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.simTime = 0
	e.elemMem = make(map[string]any)
	for _, el := range e.elems {
		el.Reset()
	}
	e.invalidateLocked()
	e.lastTopoHash = ""
	e.flow = nil
	e.flowSig = ""
	e.rollStats.clear()
	e.preRoll.clear()
	e.stats = EngineStats{}
}

// SetCircuit installs a compiled Circuit, allocates internal nodes/branches, and restores memory.
func (e *Engine) SetCircuit(c *Circuit) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.setCircuitLocked(c)
}

func (e *Engine) setCircuitLocked(c *Circuit) {
	if c == nil {
		c = &Circuit{}
	}
	for _, prev := range e.elems {
		e.elemMem[prev.ID()] = prev.SaveMemory()
	}
	e.circuit = c
	e.elems = c.Elements
	nextNode := c.NumNodes
	nextBranch := 0
	presentComp := make(map[string]bool, len(e.elems))
	for _, el := range e.elems {
		presentComp[el.ID()] = true
		if mem, ok := e.elemMem[el.ID()]; ok {
			el.RestoreMemory(mem)
		}
		if ic := el.InternalNodeCount(); ic > 0 {
			inodes := make([]int, ic)
			for k := 0; k < ic; k++ {
				nextNode++
				inodes[k] = nextNode
			}
			el.SetInternalNodes(inodes)
		}
		if vc := el.VoltageSourceCount(); vc > 0 {
			el.SetVoltageSourceBase(nextBranch)
			nextBranch += vc
		}
		if el.Isolated() {
			el.Reset()
			e.elemMem[el.ID()] = el.SaveMemory()
			e.rollStats.deleteComp(el.ID())
		}
	}
	for id := range e.elemMem {
		if !presentComp[id] {
			delete(e.elemMem, id)
		}
	}
	presentWire := make(map[string]bool, len(c.Wires))
	for _, w := range c.Wires {
		presentWire[w.ID] = true
	}
	e.rollStats.prune(presentComp, presentWire)
	e.preRoll.prune(presentComp, presentWire)

	e.totalNodes = nextNode
	e.numBranches = nextBranch
	e.elemStates = make([]ElementState, len(e.elems))

	fSig := BuildFlowSig(c.Wires, c.Pins)
	if e.flow == nil || fSig != e.flowSig {
		e.flow = NewFlowSolver(c.Wires, c.Pins, c.Leads)
		e.flowSig = fSig
	}

	topoHash := buildCircuitTopoHash(e.totalNodes, e.elems)
	if topoHash != e.lastTopoHash {
		e.resetAllNonLinear()
		e.invalidateLocked()
		e.lastTopoHash = topoHash
	}
}

func (e *Engine) resetAllNonLinear() {
	for _, el := range e.elems {
		if el.IsNonLinear() {
			el.ResetNonLinear()
			e.elemMem[el.ID()] = el.SaveMemory()
		}
	}
}

// Step advances the active circuit by dt seconds and returns an immutable StepOutput.
func (e *Engine) Step(dt float64, inputs map[string]bool) StepOutput {
	return e.StepWithWatch(dt, inputs, nil, true)
}

// StepWithWatch advances the active circuit by dt and optionally collects ScopeSamples for watchKeys.
func (e *Engine) StepWithWatch(dt float64, inputs map[string]bool, watchKeys map[string]bool, activeSim bool) StepOutput {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.stepLocked(dt, inputs, watchKeys, activeSim)
}

func buildCircuitTopoHash(totalNodes int, elems []Element) string {
	var b strings.Builder
	fmt.Fprintf(&b, "N%d;E%d;", totalNodes, len(elems))
	for _, el := range elems {
		fmt.Fprintf(&b, "%s:%s:%v:%t;", el.ID(), el.Type(), el.Nodes(), el.Isolated())
	}
	return b.String()
}
