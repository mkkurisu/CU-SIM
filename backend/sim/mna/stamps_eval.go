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

func checkDiodeTransitions(x []float64, elems []Elem) bool {
	changed := false
	for i := range elems {
		el := &elems[i]
		if el.compType != "diode" && el.compType != "led" {
			continue
		}
		if el.isolated || el.openPin {
			if el.conducting {
				el.conducting = false
				changed = true
			}
			continue
		}
		vd := nodeVolt(x, el.n0) - nodeVolt(x, el.n1)
		if !el.conducting && vd > el.vf {
			el.conducting = true
			changed = true
		} else if el.conducting && vd < el.vf-1e-9 {
			el.conducting = false
			changed = true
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
			el.curInst = -el.current + v*currentSourceG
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
		case "diode":
			if el.conducting {
				el.curInst = diodeOnG * (v - el.vf)
			} else {
				el.curInst = diodeOffG * v
			}
		case "led":
			if el.conducting {
				el.curInst = ledOnG * (v - el.vf)
			} else {
				el.curInst = diodeOffG * v
			}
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
