package mna

import (
	"github.com/mkkurisu/cu-sim/backend/models"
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
	AcFrequency       float64
	Warning           string
	ShortCircuit      *models.ShortCircuitInfo
	ScopeSamples      map[string][]models.ScopeSample
}

// Engine executes pure Go Modified Nodal Analysis with LU caching and transient companion models.
type Engine struct {
	simTime     float64
	netlist     *Netlist
	flow        *flowSolver
	flowSig     string
	elems       []Elem
	elemMem     map[string]elemMemory
	numBranches int
	lu          LUFactor
	matKey      string
	aBuf        []float64
	zBuf        []float64
	xBuf        []float64
	stats                *rollingStats
	preRoll              *preRollBuffer
	sourceCurrentPassive bool
	CacheHits            uint64
	FactorCount          uint64
}

// NewEngine creates an initialized MNA simulation engine.
func NewEngine() *Engine {
	return &Engine{
		elemMem: make(map[string]elemMemory),
		stats:   newRollingStats(0.04),
		preRoll: newPreRollBuffer(),
	}
}

// SetSimTime sets the engine's monotonic simulation clock.
func (e *Engine) SetSimTime(t float64) { e.simTime = t }

// SimTime returns the engine's current simulation clock.
func (e *Engine) SimTime() float64 { return e.simTime }

// PreRoll returns recent background scope history for the requested target keys.
func (e *Engine) PreRoll(keys []string) map[string][]models.ScopeSample {
	return e.preRoll.snapshotKeys(keys)
}

// Reset clears transient capacitor/inductor/diode memory, simulation time, and LU cache.
func (e *Engine) Reset() {
	e.simTime = 0
	e.elemMem = make(map[string]elemMemory)
	e.lu.Invalidate()
	e.matKey = ""
	e.flow = nil
	e.flowSig = ""
	e.stats.clear()
	e.preRoll.clear()
	e.CacheHits = 0
	e.FactorCount = 0
}

// PruneMissing drops transient memory for deleted components.
func (e *Engine) PruneMissing(p models.Project) {
	cPresent := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		cPresent[c.ID] = true
	}
	wPresent := make(map[string]bool, len(p.Wires))
	for _, w := range p.Wires {
		wPresent[w.ID] = true
	}
	for id := range e.elemMem {
		if !cPresent[id] {
			delete(e.elemMem, id)
		} else {
			m := e.elemMem[id]
			m.conducting = false
			e.elemMem[id] = m
		}
	}
	e.stats.prune(cPresent, wPresent)
	e.preRoll.prune(cPresent, wPresent)
	e.lu.Invalidate()
	e.matKey = ""
	e.flow = nil
	e.flowSig = ""
}

// Step advances the circuit by dt (or evaluates static topology when !activeSim) and returns results.
func (e *Engine) Step(
	p models.Project,
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	watchKeys map[string]bool,
) StepResult {
	nl := buildNetlist(p)
	e.netlist = nl
	sig := buildFlowSig(p, nl)
	if e.flow == nil || sig != e.flowSig {
		e.flow = newFlowSolver(p, nl)
		e.flowSig = sig
	}
	elems, numBranches := buildElements(p, nl, e.elemMem)
	updateCurrentSourceOpenState(elems, inputs)
	e.elems = elems
	e.numBranches = numBranches
	for _, el := range elems {
		if el.isolated {
			e.elemMem[el.compID] = elemMemory{}
			e.stats.deleteComp(el.compID)
		}
	}

	res := initStepResult(p, nl, elems)
	if !activeSim {
		for _, el := range elems {
			if el.compType == "switch_spst" {
				res.ComponentStates[el.compID] = isSwitchClosed(el, inputs)
			}
		}
		for _, w := range p.Wires {
			res.WireTypes[w.ID] = "NONE"
		}
		return res
	}
	if sc := detectDirectSourceShort(elems); sc != nil {
		res.ShortCircuit = sc
		return res
	}
	dim := nl.NumNodes + numBranches
	if dim == 0 {
		if dt > 0 {
			e.simTime += dt
		}
		for _, w := range p.Wires {
			res.WireTypes[w.ID] = "GND"
		}
		return res
	}

	subDt, substeps := chooseSubstepping(elems, dt)
	e.ensureBuffers(dim)
	topoKey := buildTopologyKey(elems, nl.NumNodes, subDt)

	nElems := len(elems)
	cSumV, cSumV2, cSumI, cSumI2, cSumP := make([]float64, nElems), make([]float64, nElems), make([]float64, nElems), make([]float64, nElems), make([]float64, nElems)
	wSumV, wSumV2, wSumI, wSumI2 := make(map[string]float64, len(p.Wires)), make(map[string]float64, len(p.Wires)), make(map[string]float64, len(p.Wires)), make(map[string]float64, len(p.Wires))
	wireInstI := make(map[string]float64, len(p.Wires))

	sampleStride := 1
	if len(watchKeys) > 0 {
		sampleStride = computeScopeStride(maxSourceFreq(elems), dt, subDt, substeps)
		res.ScopeSamples = make(map[string][]models.ScopeSample, len(watchKeys))
	}

	preRollStride := computePreRollStride(dt, subDt, substeps)
	prevPwm := pwmStateHash(elems, e.simTime, subDt)
	totalStepDt := 0.0
	for s := 0; s < substeps; s++ {
		if dt > 0 {
			e.simTime += subDt
		}
		if err := e.solveSubstep(topoKey, dim, inputs, subDt); err != nil {
			if dt > 0 {
				e.simTime -= subDt
			}
			res.ShortCircuit = &models.ShortCircuitInfo{
				Active:  true,
				Message: "Kısa Devre / Tekil Döngü: Paralel ideal gerilim kaynakları veya kısa devre ampermetre!",
			}
			return res
		}
		commitSubstep(e.xBuf, nl.NumNodes, elems, inputs, subDt, dt > 0)

		wDt := subDt
		if dt <= 0 {
			wDt = 0.001
		}
		totalStepDt += wDt
		for i, el := range elems {
			dispI := e.displayCompCurrent(el)
			dispP := e.displayCompPower(el)
			cSumV[i] += el.voltInst * wDt
			cSumV2[i] += el.voltInst * el.voltInst * wDt
			cSumI[i] += dispI * wDt
			cSumI2[i] += dispI * dispI * wDt
			cSumP[i] += dispP * wDt
		}
		if len(p.Wires) > 0 {
			e.flow.computeWireCurrents(elems, wireInstI)
			for _, w := range p.Wires {
				v := nodeVolt(e.xBuf, nl.WireNodeIdx[w.ID])
				ic := wireInstI[w.ID]
				wSumV[w.ID] += v * wDt
				wSumV2[w.ID] += v * v * wDt
				wSumI[w.ID] += ic * wDt
				wSumI2[w.ID] += ic * ic * wDt
			}
		}
		if dt > 0 && (s == substeps-1 || (preRollStride < substeps && s%preRollStride == 0)) {
			e.recordPreRoll(p, elems, wireInstI)
		}
		curPwm := pwmStateHash(elems, e.simTime, subDt)
		if len(watchKeys) > 0 && ((sampleStride == substeps && s == substeps-1) || (sampleStride < substeps && (s%sampleStride == 0 || s == substeps-1)) || curPwm != prevPwm) {
			e.appendScopeSamples(p, elems, wireInstI, watchKeys, res.ScopeSamples)
		}
		prevPwm = curPwm
	}

	for _, el := range elems {
		e.elemMem[el.compID] = elemMemory{prevV: el.prevV, prevI: el.prevI, conducting: el.conducting}
	}
	if dt <= 0 {
		e.stats.clear()
	}
	e.populateResults(p, elems, inputs, totalStepDt, cSumV, cSumV2, cSumI, cSumI2, cSumP, wSumV, wSumV2, wSumI, wSumI2, wireInstI, &res)
	return res
}

func (e *Engine) solveSubstep(topoKey string, dim int, inputs map[string]bool, subDt float64) error {
	for iter := 0; iter < 12; iter++ {
		key := buildStateKey(topoKey, e.elems, inputs)
		if key != e.matKey || !e.lu.valid {
			stampMatrix(e.aBuf, dim, e.netlist.NumNodes, e.elems, inputs, subDt)
			if err := e.lu.Factorize(e.aBuf, dim); err != nil {
				e.matKey = ""
				return err
			}
			e.matKey = key
			e.FactorCount++
		} else {
			e.CacheHits++
		}
		stampRHS(e.zBuf, dim, e.netlist.NumNodes, e.elems, e.simTime, subDt)
		e.lu.Solve(e.zBuf, e.xBuf)
		dCh := checkDiodeTransitions(e.xBuf, e.elems)
		cCh := checkCurrentSourceCompliance(e.xBuf, e.elems)
		if !dCh && !cCh {
			break
		}
	}
	return nil
}

func (e *Engine) ensureBuffers(dim int) {
	if cap(e.aBuf) < dim*dim {
		e.aBuf = make([]float64, dim*dim)
	} else {
		e.aBuf = e.aBuf[:dim*dim]
	}
	if cap(e.zBuf) < dim {
		e.zBuf = make([]float64, dim)
	} else {
		e.zBuf = e.zBuf[:dim]
	}
	if cap(e.xBuf) < dim {
		e.xBuf = make([]float64, dim)
	} else {
		e.xBuf = e.xBuf[:dim]
	}
}
