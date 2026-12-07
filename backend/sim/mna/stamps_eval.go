package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func nodeVolt(x []float64, n int) float64 {
	if n <= 0 || n-1 >= len(x) {
		return 0
	}
	return x[n-1]
}

func hasNonlinearElements(elems []Elem) bool {
	for _, el := range elems {
		switch el.compType {
		case "diode", "led", "zener_diode", "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			return true
		}
	}
	return false
}

func checkNonlinearTransitions(x []float64, elems []Elem, iter int) bool {
	changed := false
	for i := range elems {
		el := &elems[i]
		switch el.compType {
		case "diode", "led", "zener_diode":
			if updateDiodeZenerNR(x, el, iter) {
				changed = true
			}
		case "bjt_npn", "bjt_pnp":
			if updateBJTNR(x, el, iter) {
				changed = true
			}
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			if updateFETNR(x, el, iter) {
				changed = true
			}
		}
	}
	return changed
}

func commitSubstep(x []float64, numNodes int, elems []Elem, inputs map[string]bool, subDt float64, updateCompanion bool) {
	for i := range elems {
		el := &elems[i]
		if el.isolated {
			el.voltInst = 0
			el.curInst = 0
			el.powerInst = 0
			el.pinCur = [3]float64{}
			el.prevV = 0
			el.prevI = 0
			el.conducting = false
			continue
		}
		v := nodeVolt(x, el.n0) - nodeVolt(x, el.n1)
		el.voltInst = v
		switch el.compType {
		case "resistor":
			el.curInst = v / el.ohms
		case "potentiometer":
			rAW, rWB := potResistances(el.ohms, el.wiperPos)
			vAW := v
			vWB := nodeVolt(x, el.n1) - nodeVolt(x, el.n2)
			iAW := vAW / rAW
			iWB := vWB / rWB
			el.voltInst = vWB
			el.curInst = iAW
			el.powerInst = vAW*iAW + vWB*iWB
			el.pinCur = [3]float64{iAW, iWB - iAW, -iWB}
			continue
		case "dc_current_source":
			evalCurrentSource(el, v)
		case "capacitor":
			el.curInst = (el.cap / subDt) * (v - el.prevV)
			if updateCompanion {
				el.prevV = v
			}
		case "inductor":
			el.curInst = el.prevI + (subDt/el.ind)*v
			if updateCompanion {
				el.prevI = el.curInst
			}
		case "switch_spst":
			if isSwitchClosed(*el, inputs) {
				el.curInst = v * switchOnG
			} else {
				el.curInst = v * diodeOffG
			}
		case "diode", "led", "zener_diode":
			commitDiodeZener(el, v)
		case "bjt_npn", "bjt_pnp":
			commitBJT(x, el)
			continue
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			commitFET(x, el)
			continue
		case "dc_source", "ac_source", "pwm_source", "ammeter":
			el.curInst = x[numNodes+el.vBranchIdx]
		case "voltmeter":
			el.curInst = 0
		}
		el.powerInst = el.voltInst * el.curInst
		el.pinCur = [3]float64{el.curInst, -el.curInst, 0}
	}
}

func propFloatPos(c models.Component, key string, fallback float64) float64 {
	if c.Props != nil {
		if f, ok := c.Props[key].(float64); ok && f > 0 && !math.IsNaN(f) && !math.IsInf(f, 0) {
			return f
		}
	}
	return fallback
}

func propFloatAny(c models.Component, key string, fallback float64) float64 {
	if c.Props != nil {
		if f, ok := c.Props[key].(float64); ok && !math.IsNaN(f) && !math.IsInf(f, 0) {
			return f
		}
	}
	return fallback
}

func propBool(c models.Component, key string, fallback bool) bool {
	if c.Props != nil {
		if b, ok := c.Props[key].(bool); ok {
			return b
		}
	}
	return fallback
}

func propString(c models.Component, key string, fallback string) string {
	if c.Props != nil {
		if s, ok := c.Props[key].(string); ok && s != "" {
			return s
		}
	}
	return fallback
}
