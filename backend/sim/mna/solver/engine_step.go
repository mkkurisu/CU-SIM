// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

func (e *Engine) stepLocked(dt float64, inputs map[string]bool, watchKeys map[string]bool, activeSim bool) StepOutput {
	c := e.circuit
	if c == nil {
		c = &Circuit{}
	}
	out := StepOutput{
		SimTime:         e.simTime,
		AcFrequency:     MaxSourceFreq(e.elems),
		Elements:        make(map[string]ElementState, len(e.elems)),
		ElemAvgV:        make(map[string]float64, len(e.elems)),
		ElemAvgI:        make(map[string]float64, len(e.elems)),
		ElemRmsV:        make(map[string]float64, len(e.elems)),
		ElemRmsI:        make(map[string]float64, len(e.elems)),
		ElemAvgP:        make(map[string]float64, len(e.elems)),
		WireVoltages:    make(map[string]float64, len(c.Wires)),
		WireCurrents:    make(map[string]float64, len(c.Wires)),
		WireVoltagesRms: make(map[string]float64, len(c.Wires)),
		WireCurrentsRms: make(map[string]float64, len(c.Wires)),
		WireTypes:       make(map[string]string, len(c.Wires)),
		ActiveWires:     make(map[string]int),
	}
	if !activeSim {
		for _, w := range c.Wires {
			out.WireTypes[w.ID] = "NONE"
		}
		return out
	}
	if sc := DetectTopologicalShortCircuit(e.totalNodes, e.elems); sc != nil {
		out.ShortCircuit = sc
		return out
	}

	dim := e.totalNodes + e.numBranches
	if dim == 0 {
		if dt > 0 {
			e.simTime += dt
			out.SimTime = e.simTime
		}
		for _, w := range c.Wires {
			out.WireTypes[w.ID] = "GND"
		}
		return out
	}

	nodeGMin, inLoop := ComputeNodeGMin(e.totalNodes, e.elems, inputs)
	UpdateOpenStates(e.elems, inLoop, inputs)
	hasNL := false
	for _, el := range e.elems {
		if el.IsNonLinear() {
			hasNL = true
			break
		}
	}

	subDt, substeps := ChooseSubstepping(e.elems, dt, e.opts)
	e.isDCStep = dt <= 0
	e.stats.LastSubDt = subDt
	e.ensureBuffers(dim)
	topoKey := e.buildTopoKey(e.elems, e.totalNodes, subDt)

	nElems := len(e.elems)
	cSumV := make([]float64, nElems)
	cSumV2 := make([]float64, nElems)
	cSumI := make([]float64, nElems)
	cSumI2 := make([]float64, nElems)
	cSumP := make([]float64, nElems)
	wSumV := make(map[string]float64, len(c.Wires))
	wSumV2 := make(map[string]float64, len(c.Wires))
	wSumI := make(map[string]float64, len(c.Wires))
	wSumI2 := make(map[string]float64, len(c.Wires))
	wireInstI := make(map[string]float64, len(c.Wires))

	if len(c.Wires) > 0 && e.flow == nil {
		e.flow = NewFlowSolver(c.Wires, c.Pins, c.Leads)
		e.flowSig = BuildFlowSig(c.Wires, c.Pins, c.Leads)
	}
	sc := newScopeCapture(watchKeys, substeps)
	preRollStride := computePreRollStride(out.AcFrequency, dt, subDt, substeps)
	prevPwm := pwmStateHash(e.elems, e.simTime, subDt)
	startSimTime := e.simTime
	totalDt := 0.0
	for s := 0; s < substeps; s++ {
		if warn := e.runSubstepAdaptive(topoKey, dim, e.totalNodes, inputs, subDt, nodeGMin, hasNL, dt > 0, 0); warn != "" {
			out.Warning = warn
		}
		wDt := subDt
		if dt <= 0 {
			wDt = 0.001
		}
		totalDt += wDt
		for i, st := range e.elemStates {
			cSumV[i] += st.Voltage * wDt
			cSumV2[i] += st.Voltage * st.Voltage * wDt
			cSumI[i] += st.Current * wDt
			cSumI2[i] += st.Current * st.Current * wDt
			cSumP[i] += st.Power * wDt
		}
		if len(c.Wires) > 0 {
			e.flow.ComputeWireCurrents(e.elemStates, wireInstI)
			for _, w := range c.Wires {
				v := nodeVoltFromBuf(e.xBuf, w.NodeIdx)
				ic := wireInstI[w.ID]
				wSumV[w.ID] += v * wDt
				wSumV2[w.ID] += v * v * wDt
				wSumI[w.ID] += ic * wDt
				wSumI2[w.ID] += ic * ic * wDt
			}
		}
		if dt > 0 && s == substeps-1 {
			e.simTime = startSimTime + dt
		}
		if dt > 0 && (s == substeps-1 || (preRollStride < substeps && s%preRollStride == 0)) {
			e.recordPreRollLocked(c, wireInstI)
		}
		curPwm := pwmStateHash(e.elems, e.simTime, subDt)
		if sc != nil {
			sc.recordSubstep(s, s == substeps-1, e.simTime, e.elemStates, c.Wires, e.xBuf, wireInstI, curPwm != prevPwm)
		}
		prevPwm = curPwm
	}

	for _, el := range e.elems {
		e.elemMem[el.ID()] = el.SaveMemory()
	}
	if dt <= 0 {
		e.rollStats.clear()
	}
	out.SimTime = e.simTime
	out.ScopeSamples = sc.finish()
	out.Stats = e.stats
	out.NodeVoltages = make([]float64, e.totalNodes+1)
	copy(out.NodeVoltages[1:], e.xBuf[:e.totalNodes])
	e.fillStepOutput(c, totalDt, cSumV, cSumV2, cSumI, cSumI2, cSumP, wSumV, wSumV2, wSumI, wSumI2, wireInstI, &out)
	return out
}

func (e *Engine) runSubstepAdaptive(
	topoKey string,
	dim, totalNodes int,
	inputs map[string]bool,
	subDt float64,
	nodeGMin []float64,
	hasNL, dtPositive bool,
	depth int,
) string {
	snapMem, snapX := snapshotElemsState(e.elems, e.xBuf)
	if dtPositive {
		e.simTime += subDt
	}
	if !hasNL {
		if err := e.solveLinearSubstep(topoKey, dim, totalNodes, inputs, subDt, nodeGMin); err != nil {
			restoreElemsState(e.elems, e.xBuf, snapX, snapMem)
			boosted := make([]float64, len(nodeGMin))
			for i, g := range nodeGMin {
				boosted[i] = math.Max(g, GminFloat)
			}
			e.invalidateLocked()
			if err2 := e.solveLinearSubstep(topoKey, dim, totalNodes, inputs, subDt, boosted); err2 != nil {
				restoreElemsState(e.elems, e.xBuf, snapX, snapMem)
				e.commitElems(totalNodes, inputs, subDt, false)
				return "Yakınsama uyarısı: Sayısal kararlılık için önceki geçerli durum korundu."
			}
		}
		e.commitElems(totalNodes, inputs, subDt, dtPositive)
		return ""
	}
	conv, err := e.solveNonlinearSubstep(topoKey, dim, totalNodes, inputs, subDt, nodeGMin)
	if err == nil && conv {
		e.commitElems(totalNodes, inputs, subDt, dtPositive)
		return ""
	}
	if e.opts.EnableAdaptiveDt && dtPositive && subDt*0.5 >= e.opts.MinSubDt && depth < 6 {
		restoreElemsState(e.elems, e.xBuf, snapX, snapMem)
		e.simTime -= subDt
		halfDt := subDt * 0.5
		halfKey := e.buildTopoKey(e.elems, totalNodes, halfDt)
		w1 := e.runSubstepAdaptive(halfKey, dim, totalNodes, inputs, halfDt, nodeGMin, hasNL, dtPositive, depth+1)
		w2 := e.runSubstepAdaptive(halfKey, dim, totalNodes, inputs, halfDt, nodeGMin, hasNL, dtPositive, depth+1)
		if w2 != "" {
			return w2
		}
		return w1
	}
	if err != nil {
		restoreElemsState(e.elems, e.xBuf, snapX, snapMem)
		e.commitElems(totalNodes, inputs, subDt, false)
		return "Yakınsama uyarısı: Sayısal kararlılık için önceki geçerli durum korundu."
	}
	e.commitElems(totalNodes, inputs, subDt, dtPositive)
	return ""
}

func (e *Engine) commitElems(totalNodes int, inputs map[string]bool, subDt float64, updateCompanion bool) {
	ctx := &StepContext{
		Time:            e.simTime,
		Dt:              subDt,
		SrcScale:        1.0,
		IsDC:            e.isDCStep,
		UpdateCompanion: updateCompanion,
		Options:         e.opts,
		Inputs:          inputs,
	}
	vView := e.xBuf[:totalNodes]
	branchI := e.xBuf[totalNodes : totalNodes+e.numBranches]
	for i, el := range e.elems {
		e.elemStates[i] = el.Commit(vView, branchI, ctx)
	}
}

func (e *Engine) fillStepOutput(
	c *Circuit,
	totalDt float64,
	cSumV, cSumV2, cSumI, cSumI2, cSumP []float64,
	wSumV, wSumV2, wSumI, wSumI2, wireInstI map[string]float64,
	out *StepOutput,
) {
	for i, st := range e.elemStates {
		stat := e.rollStats.pushComp(st.ID, signalBucket{
			dt: totalDt, sumV: cSumV[i], sumV2: cSumV2[i], sumI: cSumI[i], sumI2: cSumI2[i], sumP: cSumP[i],
		})
		out.Elements[st.ID] = st
		out.ElemAvgV[st.ID] = stat.avgV
		out.ElemAvgI[st.ID] = stat.avgI
		out.ElemRmsV[st.ID] = stat.rmsV
		out.ElemRmsI[st.ID] = stat.rmsI
		out.ElemAvgP[st.ID] = stat.avgP
	}
	for _, w := range c.Wires {
		stat := e.rollStats.pushWire(w.ID, signalBucket{
			dt: totalDt, sumV: wSumV[w.ID], sumV2: wSumV2[w.ID], sumI: wSumI[w.ID], sumI2: wSumI2[w.ID],
		})
		out.WireVoltages[w.ID] = nodeVoltFromBuf(e.xBuf, w.NodeIdx)
		out.WireCurrents[w.ID] = wireInstI[w.ID]
		out.WireVoltagesRms[w.ID] = stat.rmsV
		out.WireCurrentsRms[w.ID] = stat.rmsI

		if w.NodeIdx == 0 {
			out.WireTypes[w.ID] = "GND"
		} else if stat.rmsV > 0.05 && math.Abs(stat.avgV) < 0.7*stat.rmsV {
			out.WireTypes[w.ID] = "VAC"
		} else if stat.avgV > 0.05 {
			out.WireTypes[w.ID] = "VPOS"
		} else if stat.avgV < -0.05 {
			out.WireTypes[w.ID] = "VNEG"
		} else {
			out.WireTypes[w.ID] = "NONE"
		}
		if stat.rmsI > 1e-7 || math.Abs(wireInstI[w.ID]) > 1e-7 {
			dir := 1
			if wireInstI[w.ID] < -1e-7 || (math.Abs(wireInstI[w.ID]) <= 1e-7 && stat.avgI < -1e-7) {
				dir = -1
			}
			out.ActiveWires[w.ID] = dir
		}
	}
}

func (e *Engine) ensureBuffers(dim int) {
	if cap(e.origA) < dim*dim {
		e.origA = make([]float64, dim*dim)
	} else {
		e.origA = e.origA[:dim*dim]
	}
	if cap(e.workA) < dim*dim {
		e.workA = make([]float64, dim*dim)
	} else {
		e.workA = e.workA[:dim*dim]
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
