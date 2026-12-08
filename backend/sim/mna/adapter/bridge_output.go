// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func (e *Engine) buildStepResult(
	inputs map[string]bool,
	dt float64,
	activeSim bool,
	out solver.StepOutput,
) StepResult {
	p := e.proj
	nl := e.nl
	res := StepResult{
		WireNodeIDs:       nl.WireNodeIDs,
		PinNodeIDs:        nl.PinNodeIDs,
		WireTypes:         out.WireTypes,
		ComponentStates:   make(map[string]bool, len(p.Components)),
		ActiveWires:       out.ActiveWires,
		ActiveCompPaths:   make(map[string][]int),
		WireCurrents:      out.WireCurrents,
		WireVoltages:      out.WireVoltages,
		WireCurrentsRms:   out.WireCurrentsRms,
		WireVoltagesRms:   out.WireVoltagesRms,
		ComponentVoltages: make(map[string]float64, len(p.Components)),
		ComponentCurrents: make(map[string]float64, len(p.Components)),
		CompVoltagesRms:   out.ElemRmsV,
		CompCurrentsRms:   out.ElemRmsI,
		ComponentPowers:   make(map[string]float64, len(p.Components)),
		CompPowersAvg:     out.ElemAvgP,
		PinVoltages:       make(map[string][]float64, len(p.Components)),
		MeterValues:       make(map[string]float64),
		LedBrightness:     make(map[string]float64),
		SemiStates:        make(map[string]SemiState),
		AcFrequency:       out.AcFrequency,
		Warning:           pickStepWarning(out.Warning, nl.Warning),
	}
	if out.ShortCircuit != nil {
		res.ShortCircuit = &ShortCircuitInfo{
			Active:  out.ShortCircuit.Active,
			Message: out.ShortCircuit.Message,
		}
		return res
	}
	if !activeSim {
		for _, c := range p.Components {
			if c.Type == "switch_spst" {
				res.ComponentStates[c.ID] = propBool(c, "closed", false) != inputs[c.ID]
			}
		}
		return res
	}

	passiveSign := e.core.SourceCurrentPassive()
	activeCopper := make(map[string]bool)
	anyExplicitGndActive := false
	for _, w := range p.Wires {
		if _, ok := out.ActiveWires[w.ID]; ok {
			if wNet := nl.WireNodeIDs[w.ID]; wNet != "" {
				activeCopper[wNet] = true
				if nl.ExplicitGndNetIDs[wNet] {
					anyExplicitGndActive = true
				}
			}
		}
	}

	for _, c := range p.Components {
		idxs := nl.PinNodeIdx[c.ID]
		pv := make([]float64, len(idxs))
		for j, ni := range idxs {
			if ni > 0 && ni < len(out.NodeVoltages) {
				pv[j] = out.NodeVoltages[ni]
			}
		}
		res.PinVoltages[c.ID] = pv

		if (c.Type == "gnd" || c.Type == "ground_pe") && len(nl.PinNodeIDs[c.ID]) > 0 {
			pinNet := nl.PinNodeIDs[c.ID][0]
			if activeCopper[pinNet] || anyExplicitGndActive {
				res.ActiveCompPaths[c.ID] = []int{-1, 0}
			}
			continue
		}

		st, ok := out.Elements[c.ID]
		if !ok {
			continue
		}
		res.ComponentVoltages[c.ID] = st.Voltage
		res.ComponentCurrents[c.ID] = st.Current
		res.ComponentPowers[c.ID] = st.Power

		rmsV := out.ElemRmsV[c.ID]
		rmsI := out.ElemRmsI[c.ID]
		switch c.Type {
		case "switch_spst":
			res.ComponentStates[c.ID] = st.Conducting
		case "led":
			res.ComponentStates[c.ID] = st.Conducting
			res.LedBrightness[c.ID] = st.LedBrightness
			if st.HasSemi && st.Semi != nil {
				res.SemiStates[c.ID] = toSemiState(st.Semi)
			}
		case "voltmeter":
			res.MeterValues[c.ID] = pickDisplayValue(out.ElemAvgV[c.ID], rmsV)
		case "ammeter":
			res.MeterValues[c.ID] = pickDisplayValue(out.ElemAvgI[c.ID], rmsI)
		default:
			if st.HasSemi && st.Semi != nil {
				res.ComponentStates[c.ID] = st.Conducting
				res.SemiStates[c.ID] = toSemiState(st.Semi)
			}
		}

		res.ActiveCompPaths[c.ID] = activePathsForComp(c.Type, st, rmsI, passiveSign)
		if len(res.ActiveCompPaths[c.ID]) == 0 {
			delete(res.ActiveCompPaths, c.ID)
		}
	}

	if len(out.ScopeSamples) > 0 {
		res.ScopeSamples = make(map[string][]ScopeSample, len(out.ScopeSamples))
		for k, list := range out.ScopeSamples {
			conv := make([]ScopeSample, len(list))
			for i, s := range list {
				conv[i] = ScopeSample{T: s.T, V: s.V, I: s.I}
			}
			res.ScopeSamples[k] = conv
		}
	}
	return res
}

func toSemiState(s *solver.SemiTelemetry) SemiState {
	return SemiState{
		Region:   s.Region,
		V1:       s.V1,
		V2:       s.V2,
		I1:       s.I1,
		I2:       s.I2,
		I3:       s.I3,
		Gm:       s.Gm,
		Power:    s.Power,
		Overload: s.Overload,
	}
}

func pickDisplayValue(inst, rms float64) float64 {
	if rms > 1e-6 && math.Abs(inst) < 0.7*rms {
		return rms
	}
	return inst
}

func activePathsForComp(compType string, st solver.ElementState, rmsI float64, passiveSign bool) []int {
	const thr = 1e-7
	switch compType {
	case "potentiometer":
		var seq []int
		if math.Abs(st.PinCurrents[0]) > thr {
			seq = append(seq, 0, 1)
		}
		if math.Abs(st.PinCurrents[2]) > thr {
			seq = append(seq, 1, 2)
		}
		return seq
	case "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p", "igbt":
		var seq []int
		if math.Abs(st.PinCurrents[0]) > thr {
			seq = append(seq, 0, 2)
		}
		if math.Abs(st.PinCurrents[1]) > thr || math.Abs(st.PinCurrents[2]) > thr {
			seq = append(seq, 1, 2)
		}
		return seq
	case "scr", "gto", "triac":
		var seq []int
		if math.Abs(st.PinCurrents[0]) > thr {
			seq = append(seq, 0, 1)
		}
		if math.Abs(st.PinCurrents[2]) > thr {
			seq = append(seq, 2, 1)
		}
		return seq
	case "transformer_1ph", "optocoupler":
		var seq []int
		if math.Abs(st.PinCurrents[0]) > thr {
			seq = append(seq, 0, 1)
		}
		if math.Abs(st.PinCurrents[2]) > thr {
			seq = append(seq, 2, 3)
		}
		return seq
	case "transformer_ct":
		var seq []int
		if math.Abs(st.PinCurrents[0]) > thr {
			seq = append(seq, 0, 1)
		}
		if math.Abs(st.PinCurrents[2]) > thr {
			seq = append(seq, 2, 3)
		}
		if math.Abs(st.PinCurrents[4]) > thr {
			seq = append(seq, 3, 4)
		}
		return seq
	case "reg_78xx", "reg_lm317":
		if math.Abs(st.PinCurrents[0]) > thr || math.Abs(st.PinCurrents[2]) > thr {
			return []int{0, 2}
		}
		return nil
	case "opamp":
		if math.Abs(st.PinCurrents[2]) > thr {
			return []int{-1, 2}
		}
		return nil
	default:
		if rmsI > thr || math.Abs(st.Current) > thr {
			if isSourceCompType(compType) && !passiveSign {
				return []int{1, 0}
			}
			return []int{0, 1}
		}
		return nil
	}
}

func pickStepWarning(solverWarn, netWarn string) string {
	if solverWarn != "" {
		return solverWarn
	}
	return netWarn
}
