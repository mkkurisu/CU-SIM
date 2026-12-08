// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import (
	"fmt"
	"math"
	"strings"
)

func (e *Engine) buildStateKey(topoKey string, elems []Element, inputs map[string]bool) string {
	var b strings.Builder
	b.Grow(len(topoKey) + len(elems)*2 + 8)
	b.WriteString(topoKey)
	for _, el := range elems {
		if s := el.StateSignature(inputs); s != "" {
			b.WriteString(s)
		}
	}
	return b.String()
}

func (e *Engine) buildTopoKey(elems []Element, numNodes int, subDt float64) string {
	var b strings.Builder
	fmt.Fprintf(&b, "M:%s:%s:DC%t:N%d:%.9g;", e.opts.Assumption, e.opts.Integration, e.isDCStep, numNodes, subDt)
	for _, el := range elems {
		b.WriteString(el.TopologySignature())
		b.WriteByte(';')
	}
	return b.String()
}

func (e *Engine) stampStaticLinear(dim, totalNodes int, subDt float64, nodeGMin []float64, inputs map[string]bool) {
	for i := 0; i < dim*dim; i++ {
		e.origA[i] = 0
	}
	for i := 0; i < totalNodes; i++ {
		g := GminFloat
		if i+1 < len(nodeGMin) {
			g = nodeGMin[i+1]
		}
		e.origA[i*dim+i] = g
	}
	ctx := &StepContext{
		Dt:      subDt,
		IsDC:    e.isDCStep || subDt <= 0,
		Options: e.opts,
		Inputs:  inputs,
	}
	stamper := NewDenseStamper(e.origA, nil, dim, totalNodes)
	for _, el := range e.elems {
		if !el.IsNonLinear() {
			el.StampLinear(stamper, ctx)
		}
	}
}

func (e *Engine) stampAllRHS(dim, totalNodes int, ctx *StepContext) {
	for i := 0; i < dim; i++ {
		e.zBuf[i] = 0
	}
	stamper := NewDenseStamper(nil, e.zBuf, dim, totalNodes)
	for _, el := range e.elems {
		el.StampStep(stamper, ctx)
	}
}

func (e *Engine) solveLinearSubstep(
	topoKey string,
	dim, totalNodes int,
	inputs map[string]bool,
	subDt float64,
	nodeGMin []float64,
) error {
	ctx := &StepContext{
		Time:      e.simTime,
		Dt:        subDt,
		SrcScale:  1.0,
		IsDC:      e.isDCStep,
		Options:   e.opts,
		Inputs:    inputs,
		Converged: true,
	}
	vView := e.xBuf[:totalNodes]
	for _, el := range e.elems {
		el.StartIteration(vView, ctx)
	}
	for iter := 0; iter < 12; iter++ {
		ctx.SubIter = iter
		key := e.buildStateKey(topoKey, e.elems, inputs)
		if key != e.matKey || !e.lu.Valid() {
			e.stampStaticLinear(dim, totalNodes, subDt, nodeGMin, inputs)
			if err := e.lu.Factorize(e.origA, dim); err != nil {
				e.matKey = ""
				return err
			}
			e.matKey = key
			e.stats.FactorCount++
		} else {
			e.stats.CacheHits++
		}
		e.stampAllRHS(dim, totalNodes, ctx)
		e.lu.Solve(e.zBuf, e.xBuf)
		for _, val := range e.xBuf {
			if math.IsNaN(val) || math.IsInf(val, 0) {
				e.matKey = ""
				e.lu.Invalidate()
				return ErrSingularMatrix
			}
		}
		changed := false
		branchI := e.xBuf[totalNodes:dim]
		for _, el := range e.elems {
			if el.UpdateNR(vView, branchI, ctx) {
				changed = true
			}
		}
		e.stats.LastSubIter = iter + 1
		if !changed {
			break
		}
	}
	return nil
}

func (e *Engine) solveNLPass(
	topoKey string,
	dim, totalNodes int,
	inputs map[string]bool,
	subDt float64,
	nodeGMin []float64,
	gBoost, srcScale float64,
	maxIter int,
) (bool, error) {
	canCache := gBoost == 0 && srcScale == 1.0
	linKey := e.buildStateKey(topoKey, e.elems, inputs)
	if !e.linearValid || linKey != e.linearKey {
		e.stampStaticLinear(dim, totalNodes, subDt, nodeGMin, inputs)
		e.linearKey = linKey
		e.linearValid = true
	}

	ctx := &StepContext{
		Time:      e.simTime,
		Dt:        subDt,
		SrcScale:  srcScale,
		GminBoost: gBoost,
		IsDC:      e.isDCStep,
		Options:   e.opts,
		Inputs:    inputs,
	}
	vView := e.xBuf[:totalNodes]
	branchI := e.xBuf[totalNodes:dim]
	key := linKey

	for iter := 0; iter < maxIter; iter++ {
		ctx.SubIter = iter
		ctx.Converged = true
		if iter == 0 && canCache && e.nlFactorValid && key == e.matKey && e.lu.Valid() {
			e.stats.CacheHits++
			e.stampAllRHS(dim, totalNodes, ctx)
		} else {
			if key != e.linearKey {
				e.stampStaticLinear(dim, totalNodes, subDt, nodeGMin, inputs)
				e.linearKey = key
				e.linearValid = true
			}
			copy(e.workA, e.origA)
			if gBoost > 0 {
				for ni := 0; ni < totalNodes; ni++ {
					e.workA[ni*dim+ni] += gBoost
				}
			}
			for i := 0; i < dim; i++ {
				e.zBuf[i] = 0
			}
			stamper := NewDenseStamper(e.workA, e.zBuf, dim, totalNodes)
			for _, el := range e.elems {
				if el.IsNonLinear() {
					el.StampLinear(stamper, ctx)
				}
				el.StampStep(stamper, ctx)
			}
			if err := e.lu.Factorize(e.workA, dim); err != nil {
				e.matKey = ""
				e.nlFactorValid = false
				return false, err
			}
			if canCache {
				e.matKey = key
				e.nlFactorValid = true
			} else {
				e.matKey = ""
				e.nlFactorValid = false
			}
			e.stats.FactorCount++
		}

		e.lu.Solve(e.zBuf, e.xBuf)
		for _, v := range e.xBuf {
			if math.IsNaN(v) || math.IsInf(v, 0) {
				e.nlFactorValid = false
				return false, ErrSingularMatrix
			}
		}

		changed := false
		for _, el := range e.elems {
			if el.UpdateNR(vView, branchI, ctx) {
				changed = true
			}
		}
		e.stats.LastSubIter = iter + 1
		if !changed && ctx.Converged {
			return true, nil
		}
		e.nlFactorValid = false
		key = e.buildStateKey(topoKey, e.elems, inputs)
	}
	return false, nil
}

func (e *Engine) solveNonlinearSubstep(
	topoKey string,
	dim, totalNodes int,
	inputs map[string]bool,
	subDt float64,
	nodeGMin []float64,
) (bool, error) {
	ctx := &StepContext{
		Time:     e.simTime,
		Dt:       subDt,
		SrcScale: 1.0,
		IsDC:     e.isDCStep,
		Options:  e.opts,
		Inputs:   inputs,
	}
	vView := e.xBuf[:totalNodes]
	for _, el := range e.elems {
		el.StartIteration(vView, ctx)
	}

	maxIter := e.opts.MaxNRIter
	if maxIter <= 0 {
		maxIter = 100
	}
	conv, lastErr := e.solveNLPass(topoKey, dim, totalNodes, inputs, subDt, nodeGMin, 0, 1.0, maxIter)
	if err := lastErr; err == nil && conv {
		return true, nil
	}

	if e.opts.EnableGminStepping {
		e.resetAllNonLinear()
		haveSafe := false
		for _, gBoost := range []float64{1e-3, 1e-4, 1e-5, 1e-6, 1e-8, 0} {
			c, err := e.solveNLPass(topoKey, dim, totalNodes, inputs, subDt, nodeGMin, gBoost, 1.0, 35)
			if err == nil && gBoost == 1e-8 {
				haveSafe = true
			}
			if err == nil && gBoost == 0 && c {
				return true, nil
			}
			if err != nil {
				lastErr = err
				if gBoost == 0 && haveSafe {
					if cSafe, errSafe := e.solveNLPass(topoKey, dim, totalNodes, inputs, subDt, nodeGMin, 1e-8, 1.0, 35); errSafe == nil && cSafe {
						return true, nil
					}
				}
			}
		}
	}

	if e.opts.EnableSourceStepping {
		e.resetAllNonLinear()
		for _, scale := range []float64{0.05, 0.2, 0.5, 0.8, 1.0} {
			c, err := e.solveNLPass(topoKey, dim, totalNodes, inputs, subDt, nodeGMin, 0, scale, 40)
			if err != nil {
				c, err = e.solveNLPass(topoKey, dim, totalNodes, inputs, subDt, nodeGMin, 1e-8, scale, 40)
			}
			if err != nil {
				lastErr = err
				break
			}
			if scale == 1.0 && c {
				return true, nil
			}
		}
	}
	return false, lastErr
}
