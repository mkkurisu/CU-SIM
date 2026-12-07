package mna

import "math"

func (e *Engine) solveSubstep(topoKey string, dim int, inputs map[string]bool, subDt float64, nodeGMin []float64, hasNL bool) error {
	if !hasNL {
		for iter := 0; iter < 12; iter++ {
			key := buildStateKey(topoKey, e.elems, inputs)
			if key != e.matKey || !e.lu.valid {
				stampMatrix(e.aBuf, dim, e.netlist.NumNodes, e.elems, inputs, subDt, nodeGMin)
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
			if !checkCurrentSourceCompliance(e.xBuf, e.elems) {
				break
			}
		}
		return nil
	}

	key := buildStateKey(topoKey, e.elems, inputs)
	for iter := 0; iter < 60; iter++ {
		if iter == 0 && e.nlFactorValid && key == e.matKey && e.lu.valid {
			e.CacheHits++
		} else {
			stampMatrix(e.aBuf, dim, e.netlist.NumNodes, e.elems, inputs, subDt, nodeGMin)
			if err := e.lu.Factorize(e.aBuf, dim); err != nil {
				e.matKey = ""
				e.nlFactorValid = false
				return err
			}
			e.matKey = key
			e.nlFactorValid = true
			e.FactorCount++
		}
		stampRHS(e.zBuf, dim, e.netlist.NumNodes, e.elems, e.simTime, subDt)
		e.lu.Solve(e.zBuf, e.xBuf)
		for _, v := range e.xBuf {
			if math.IsNaN(v) || math.IsInf(v, 0) {
				e.nlFactorValid = false
				return ErrSingularMatrix
			}
		}
		nlCh := checkNonlinearTransitions(e.xBuf, e.elems)
		cCh := checkCurrentSourceCompliance(e.xBuf, e.elems)
		if !nlCh && !cCh {
			break
		}
		e.nlFactorValid = false
		key = buildStateKey(topoKey, e.elems, inputs)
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
