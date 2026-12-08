package mna

import (
	"fmt"
	"math"
	"strings"
)

func buildCircuitTopoHash(nl *Netlist, elems []Elem) string {
	var b strings.Builder
	fmt.Fprintf(&b, "N%d;E%d;", nl.NumNodes, len(elems))
	for _, el := range elems {
		fmt.Fprintf(&b, "%s:%s:%d:%d:%d:%t:%t;", el.compID, el.compType, el.n0, el.n1, el.n2, el.isolated, el.openPin)
	}
	return b.String()
}

func isNonlinearType(t string) bool {
	switch t {
	case "diode", "led", "zener_diode", "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
		return true
	}
	return false
}

func clearNonlinearElemGuesses(elems []Elem) {
	for i := range elems {
		el := &elems[i]
		if isNonlinearType(el.compType) {
			el.v1Op = 0
			el.v2Op = 0
			el.conducting = false
			el.semiRegion = 0
			el.clampState = 0
		}
	}
}

func resetNonlinearElems(elems []Elem, mem map[string]elemMemory) {
	clearNonlinearElemGuesses(elems)
	for _, el := range elems {
		if isNonlinearType(el.compType) {
			m := mem[el.compID]
			m.v1Op = 0
			m.v2Op = 0
			m.conducting = false
			m.semiRegion = 0
			mem[el.compID] = m
		}
	}
}

func (e *Engine) solveNLPass(
	topoKey string,
	dim int,
	inputs map[string]bool,
	subDt float64,
	nodeGMin []float64,
	gBoost float64,
	srcScale float64,
	maxIter int,
) (bool, error) {
	canCache := gBoost == 0 && srcScale == 1.0
	key := buildStateKey(topoKey, e.elems, inputs)
	for iter := 0; iter < maxIter; iter++ {
		if iter == 0 && canCache && e.nlFactorValid && key == e.matKey && e.lu.valid {
			e.CacheHits++
		} else {
			stampMatrix(e.aBuf, dim, e.netlist.NumNodes, e.elems, inputs, subDt, nodeGMin)
			if gBoost > 0 {
				for ni := 0; ni < e.netlist.NumNodes; ni++ {
					e.aBuf[ni*dim+ni] += gBoost
				}
			}
			if err := e.lu.Factorize(e.aBuf, dim); err != nil {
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
			e.FactorCount++
		}
		stampRHS(e.zBuf, dim, e.netlist.NumNodes, e.elems, e.simTime, subDt, srcScale)
		e.lu.Solve(e.zBuf, e.xBuf)
		for _, v := range e.xBuf {
			if math.IsNaN(v) || math.IsInf(v, 0) {
				e.nlFactorValid = false
				return false, ErrSingularMatrix
			}
		}
		nlCh := checkNonlinearTransitions(e.xBuf, e.elems, iter)
		cCh := checkCurrentSourceCompliance(e.xBuf, e.elems)
		if !nlCh && !cCh {
			return true, nil
		}
		e.nlFactorValid = false
		key = buildStateKey(topoKey, e.elems, inputs)
	}
	return false, nil
}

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
			stampRHS(e.zBuf, dim, e.netlist.NumNodes, e.elems, e.simTime, subDt, 1.0)
			e.lu.Solve(e.zBuf, e.xBuf)
			if !checkCurrentSourceCompliance(e.xBuf, e.elems) {
				break
			}
		}
		return nil
	}

	if conv, err := e.solveNLPass(topoKey, dim, inputs, subDt, nodeGMin, 0, 1.0, 60); err != nil {
		return err
	} else if conv {
		return nil
	}

	// Pass 2: Gmin stepping from 1e-3 S down to 0
	clearNonlinearElemGuesses(e.elems)
	for _, gBoost := range []float64{1e-3, 1e-4, 1e-5, 1e-6, 1e-8, 0} {
		conv, err := e.solveNLPass(topoKey, dim, inputs, subDt, nodeGMin, gBoost, 1.0, 35)
		if err != nil {
			return err
		}
		if gBoost == 0 && conv {
			return nil
		}
	}

	// Pass 3: Source stepping fallback
	clearNonlinearElemGuesses(e.elems)
	for _, scale := range []float64{0.05, 0.2, 0.5, 0.8, 1.0} {
		conv, err := e.solveNLPass(topoKey, dim, inputs, subDt, nodeGMin, 0, scale, 40)
		if err != nil {
			return err
		}
		if scale == 1.0 && conv {
			return nil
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
