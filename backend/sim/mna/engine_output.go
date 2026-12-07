package mna

import (
	"fmt"
	"math"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func initStepResult(p models.Project, nl *Netlist, elems []Elem) StepResult {
	return StepResult{
		WireNodeIDs:       nl.WireNodeIDs,
		PinNodeIDs:        nl.PinNodeIDs,
		WireTypes:         make(map[string]string, len(p.Wires)),
		ComponentStates:   make(map[string]bool, len(p.Components)),
		ActiveWires:       make(map[string]int),
		ActiveCompPaths:   make(map[string][]int),
		WireCurrents:      make(map[string]float64, len(p.Wires)),
		WireVoltages:      make(map[string]float64, len(p.Wires)),
		WireCurrentsRms:   make(map[string]float64, len(p.Wires)),
		WireVoltagesRms:   make(map[string]float64, len(p.Wires)),
		ComponentVoltages: make(map[string]float64, len(p.Components)),
		ComponentCurrents: make(map[string]float64, len(p.Components)),
		CompVoltagesRms:   make(map[string]float64, len(p.Components)),
		CompCurrentsRms:   make(map[string]float64, len(p.Components)),
		ComponentPowers:   make(map[string]float64, len(p.Components)),
		CompPowersAvg:     make(map[string]float64, len(p.Components)),
		PinVoltages:       make(map[string][]float64, len(p.Components)),
		MeterValues:       make(map[string]float64),
		LedBrightness:     make(map[string]float64),
		AcFrequency:       maxSourceFreq(elems),
		Warning:           nl.Warning,
	}
}

func (e *Engine) appendScopeSamples(
	p models.Project,
	elems []Elem,
	wireInstI map[string]float64,
	watchKeys map[string]bool,
	out map[string][]models.ScopeSample,
) {
	tSample := math.Round(e.simTime*1e7) / 1e7
	for _, el := range elems {
		k := "c:" + el.compID
		if watchKeys[k] {
			out[k] = append(out[k], models.ScopeSample{T: tSample, V: el.voltInst, I: e.displayCompCurrent(el)})
		}
	}
	for _, w := range p.Wires {
		k := "w:" + w.ID
		if watchKeys[k] {
			out[k] = append(out[k], models.ScopeSample{
				T: tSample, V: nodeVolt(e.xBuf, e.netlist.WireNodeIdx[w.ID]), I: wireInstI[w.ID],
			})
		}
	}
}

func (e *Engine) populateResults(
	p models.Project,
	elems []Elem,
	inputs map[string]bool,
	totalDt float64,
	cSumV, cSumV2, cSumI, cSumI2, cSumP []float64,
	wSumV, wSumV2, wSumI, wSumI2, wireInstI map[string]float64,
	res *StepResult,
) {
	for i, el := range elems {
		st := e.stats.pushComp(el.compID, signalBucket{
			dt: totalDt, sumV: cSumV[i], sumV2: cSumV2[i], sumI: cSumI[i], sumI2: cSumI2[i], sumP: cSumP[i],
		})
		res.ComponentVoltages[el.compID] = el.voltInst
		res.ComponentCurrents[el.compID] = e.displayCompCurrent(el)
		res.CompVoltagesRms[el.compID] = st.rmsV
		res.CompCurrentsRms[el.compID] = st.rmsI
		res.ComponentPowers[el.compID] = e.displayCompPower(el)
		res.CompPowersAvg[el.compID] = st.avgP

		switch el.compType {
		case "switch_spst":
			res.ComponentStates[el.compID] = isSwitchClosed(el, inputs)
		case "diode":
			res.ComponentStates[el.compID] = el.conducting && el.curInst > 1e-6
		case "led":
			if el.conducting && el.curInst > 1e-6 {
				res.ComponentStates[el.compID] = true
				res.LedBrightness[el.compID] = math.Min(1.0, math.Pow(el.curInst/el.nomCur, 0.65))
			} else {
				res.ComponentStates[el.compID] = false
				res.LedBrightness[el.compID] = 0
			}
		case "voltmeter":
			res.MeterValues[el.compID] = pickDisplayValue(st.avgV, st.rmsV)
		case "ammeter":
			res.MeterValues[el.compID] = pickDisplayValue(st.avgI, st.rmsI)
		}
		if el.compType == "potentiometer" {
			var seq []int
			if math.Abs(el.pinCur[0]) > 1e-7 {
				seq = append(seq, 0, 1)
			}
			if math.Abs(el.pinCur[2]) > 1e-7 {
				seq = append(seq, 1, 2)
			}
			if len(seq) > 0 {
				res.ActiveCompPaths[el.compID] = seq
			}
		} else if st.rmsI > 1e-7 || math.Abs(el.curInst) > 1e-7 {
			res.ActiveCompPaths[el.compID] = []int{0, 1}
		}
	}
	for _, c := range p.Components {
		idxs := e.netlist.PinNodeIdx[c.ID]
		pv := make([]float64, len(idxs))
		for j, ni := range idxs {
			pv[j] = nodeVolt(e.xBuf, ni)
		}
		res.PinVoltages[c.ID] = pv
	}

	gndActive := false
	for _, w := range p.Wires {
		nIdx := e.netlist.WireNodeIdx[w.ID]
		st := e.stats.pushWire(w.ID, signalBucket{
			dt: totalDt, sumV: wSumV[w.ID], sumV2: wSumV2[w.ID], sumI: wSumI[w.ID], sumI2: wSumI2[w.ID],
		})
		res.WireVoltages[w.ID] = nodeVolt(e.xBuf, nIdx)
		res.WireCurrents[w.ID] = wireInstI[w.ID]
		res.WireVoltagesRms[w.ID] = st.rmsV
		res.WireCurrentsRms[w.ID] = st.rmsI

		if nIdx == 0 {
			res.WireTypes[w.ID] = "GND"
		} else if st.rmsV > 0.05 && math.Abs(st.avgV) < 0.7*st.rmsV {
			res.WireTypes[w.ID] = "VAC"
		} else if st.avgV > 0.05 {
			res.WireTypes[w.ID] = "VPOS"
		} else if st.avgV < -0.05 {
			res.WireTypes[w.ID] = "VNEG"
		} else {
			res.WireTypes[w.ID] = "NONE"
		}

		if st.rmsI > 1e-7 || math.Abs(wireInstI[w.ID]) > 1e-7 {
			dir := 1
			if wireInstI[w.ID] < -1e-7 || (math.Abs(wireInstI[w.ID]) <= 1e-7 && st.avgI < -1e-7) {
				dir = -1
			}
			res.ActiveWires[w.ID] = dir
			if nIdx == 0 {
				gndActive = true
			}
		}
	}
	for _, c := range p.Components {
		if (c.Type == "gnd" || c.Type == "ground_pe") && len(e.netlist.PinNodeIdx[c.ID]) > 0 && gndActive {
			res.ActiveCompPaths[c.ID] = []int{-1, 0}
		}
	}
}

func pickDisplayValue(avg, rms float64) float64 {
	if rms > 1e-6 && math.Abs(avg) < 0.7*rms {
		return rms
	}
	return avg
}

func maxSourceFreq(elems []Elem) float64 {
	fMax := 0.0
	for _, el := range elems {
		if (el.compType == "ac_source" || el.compType == "pwm_source") && el.freq > fMax {
			fMax = el.freq
		}
	}
	return fMax
}

func chooseSubstepping(elems []Elem, dt float64) (float64, int) {
	if dt <= 0 {
		return 100e-6, 1
	}
	fMax := maxSourceFreq(elems)
	subDt := 100e-6
	if fMax > 150 {
		cand := 1.0 / (56.0 * fMax)
		if cand < subDt {
			subDt = math.Max(0.5e-6, cand)
		}
	}
	if dt <= subDt {
		return dt, 1
	}
	steps := int(math.Ceil(dt / subDt))
	if steps < 1 {
		steps = 1
	}
	if steps > 1000 {
		steps = 1000
	}
	return dt / float64(steps), steps
}

func computeScopeStride(fMax, dt, subDt float64, substeps int) int {
	if fMax <= 200 && dt > 0 && dt <= 200e-6 {
		return substeps
	}
	targetScopeDt := math.Min(0.001, 1.0/(50.0*math.Max(1.0, fMax)))
	stride := int(math.Floor(targetScopeDt / math.Max(1e-9, subDt)))
	if stride < 1 {
		stride = 1
	}
	minStride := (substeps + 127) / 128
	if stride < minStride {
		stride = minStride
	}
	return stride
}

func pwmStateHash(elems []Elem, t, subDt float64) uint64 {
	var mask uint64
	bit := uint(0)
	tEval := math.Max(0, t-0.5*subDt)
	for _, el := range elems {
		if el.compType != "pwm_source" {
			continue
		}
		phase := math.Mod(tEval*el.freq, 1.0)
		if phase < 0 {
			phase += 1.0
		}
		if el.duty >= 1.0 || (el.duty > 0 && phase < el.duty) {
			mask |= 1 << (bit & 63)
		}
		bit++
	}
	return mask
}

func detectDirectSourceShort(elems []Elem) *models.ShortCircuitInfo {
	for _, el := range elems {
		isIdealV := el.compType == "ac_source" || el.compType == "pwm_source" || (el.compType == "dc_source" && el.rInt <= 1e-9)
		if isIdealV && el.n0 == el.n1 {
			return &models.ShortCircuitInfo{
				Active:  true,
				Message: "Kısa Devre: Gerilim kaynağı uçları doğrudan birleşti!",
			}
		}
	}
	return nil
}

func buildTopologyKey(elems []Elem, numNodes int, subDt float64) string {
	var b strings.Builder
	fmt.Fprintf(&b, "N%d:%.9g;", numNodes, subDt)
	for _, el := range elems {
		fmt.Fprintf(&b, "%s:%d:%d:%d:%.6g:%.6g:%.6g:%.6g:%.6g;", el.compType, el.n0, el.n1, el.n2, el.ohms, el.wiperPos, el.rInt, el.cap, el.ind)
	}
	return b.String()
}

func buildStateKey(topoKey string, elems []Elem, inputs map[string]bool) string {
	var b strings.Builder
	b.Grow(len(topoKey) + len(elems) + 4)
	b.WriteString(topoKey)
	for _, el := range elems {
		switch el.compType {
		case "switch_spst":
			if isSwitchClosed(el, inputs) {
				b.WriteByte('1')
			} else {
				b.WriteByte('0')
			}
		case "diode", "led":
			if el.conducting {
				b.WriteByte('D')
			} else {
				b.WriteByte('d')
			}
		case "dc_current_source":
			if el.openCircuit {
				b.WriteByte('O')
			} else if el.clampState > 0 {
				b.WriteByte('+')
			} else if el.clampState < 0 {
				b.WriteByte('-')
			} else {
				b.WriteByte('C')
			}
		}
	}
	return b.String()
}
