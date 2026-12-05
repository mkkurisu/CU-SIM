package mna

import (
	"fmt"
	"math"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func (e *Engine) populateResults(
	p models.Project,
	elems []Elem,
	inputs map[string]bool,
	totalDt float64,
	cSumV, cSumV2, cSumI, cSumI2 []float64,
	wSumV, wSumV2, wSumI, wSumI2, wireInstI map[string]float64,
	res *StepResult,
) {
	for i, el := range elems {
		st := e.stats.pushComp(el.compID, signalBucket{
			dt: totalDt, sumV: cSumV[i], sumV2: cSumV2[i], sumI: cSumI[i], sumI2: cSumI2[i],
		})
		res.ComponentVoltages[el.compID] = el.voltInst
		res.ComponentCurrents[el.compID] = el.curInst
		res.CompVoltagesRms[el.compID] = st.rmsV
		res.CompCurrentsRms[el.compID] = st.rmsI

		switch el.compType {
		case "switch_spst":
			res.ComponentStates[el.compID] = isSwitchClosed(el, inputs)
		case "diode":
			res.ComponentStates[el.compID] = el.conducting || st.avgI > 1e-4
		case "led":
			iFwd := math.Max(0, st.avgI)
			if totalDt < 0.002 {
				iFwd = math.Max(0, el.curInst)
			}
			if iFwd > 1e-4 {
				res.ComponentStates[el.compID] = true
				res.LedBrightness[el.compID] = math.Min(1.0, math.Pow(iFwd/el.nomCur, 0.65))
			} else {
				res.LedBrightness[el.compID] = 0
			}
		case "voltmeter":
			res.MeterValues[el.compID] = pickDisplayValue(st.avgV, st.rmsV)
		case "ammeter":
			res.MeterValues[el.compID] = pickDisplayValue(st.avgI, st.rmsI)
		}
		if st.rmsI > 1e-7 || math.Abs(el.curInst) > 1e-7 {
			res.ActiveCompPaths[el.compID] = []int{0, 1}
		}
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
		if el.compType == "ac_source" && el.freq > fMax {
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
	if dt <= 100e-6 && fMax <= 500 {
		return dt, 1
	}
	subDt := 100e-6
	if fMax > 200 {
		cand := 1.0 / (40.0 * fMax)
		if cand < subDt {
			subDt = math.Max(5e-6, cand)
		}
	}
	steps := int(math.Round(dt / subDt))
	if steps < 1 {
		steps = 1
	}
	if steps > 600 {
		steps = 600
	}
	return dt / float64(steps), steps
}

func detectDirectSourceShort(elems []Elem) *models.ShortCircuitInfo {
	for _, el := range elems {
		if (el.compType == "dc_source" || el.compType == "ac_source") && el.n0 == el.n1 {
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
		fmt.Fprintf(&b, "%s:%d:%d:%.6g:%.6g:%.6g;", el.compType, el.n0, el.n1, el.ohms, el.cap, el.ind)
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
		}
	}
	return b.String()
}
