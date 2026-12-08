package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	vtThermal         = 0.02585199
	defaultIsSi       = 3.5e-15
	diodeRevG         = 1e-12
	diodeSubG         = 1e-9
	diodeOpenG        = 1e-13
	diodePracticalOnG = 20.0
	diodeIdealOnG     = 1e3
)

func parseDiodeParams(c models.Component, el *Elem) {
	el.diodeModel = propString(c, "diodeModel", "shockley")
	el.vf = math.Max(0, propFloatAny(c, "forwardVoltage", 0.7))
	el.eta = propFloatPos(c, "emissionCoeff", 1.0)
	isVal := propFloatPos(c, "saturationCurrent", 0)
	if isVal <= 0 {
		if math.Abs(el.vf-0.7) < 1e-4 && math.Abs(el.eta-1.0) < 1e-4 {
			isVal = defaultIsSi
		} else {
			isVal = 2.02e-3 * math.Exp(-el.vf/(el.eta*vtThermal))
		}
	}
	el.satCur = math.Max(1e-20, isVal)
	el.rd = propFloatPos(c, "rd", 10.0)
	el.pMax = propFloatPos(c, "maxPower", 0.5)
}

func parseZenerParams(c models.Component, el *Elem) {
	el.vz = propFloatPos(c, "zenerVoltage", 5.1)
	el.zz = math.Max(1e-3, propFloatAny(c, "zenerImpedance", 5.0))
	el.vf = math.Max(0, propFloatAny(c, "forwardVoltage", 0.7))
	el.pMax = propFloatPos(c, "maxPower", 0.5)
}

func pnjlim(vNew, vOld, nVt, vCrit float64) float64 {
	if math.IsNaN(vNew) || math.IsInf(vNew, 0) {
		return vOld
	}
	if vNew > vCrit && math.Abs(vNew-vOld) > 2.0*nVt {
		if vOld > 0 {
			arg := 1.0 + (vNew-vOld)/nVt
			if arg > 0 {
				return vOld + nVt*math.Log(arg)
			}
			return vCrit
		}
		return nVt * math.Log(math.Max(1.0, vNew/nVt))
	}
	return vNew
}

func evalShockleyJunction(v, is, eta float64) (float64, float64) {
	nVt := math.Max(1e-3, eta) * vtThermal
	vLin := nVt * math.Log(math.Max(10.0, 50.0/math.Max(1e-20, is)))
	gLeak := diodeRevG
	if v >= 0 {
		gLeak = diodeSubG
	}
	if v <= vLin {
		arg := v / nVt
		if arg < -80 {
			return -is + gLeak*v, gLeak
		}
		ex := math.Exp(arg)
		return is*(ex-1.0) + gLeak*v, (is/nVt)*ex + gLeak
	}
	exMax := math.Exp(vLin / nVt)
	gMax := (is / nVt) * exMax
	iMax := is * (exMax - 1.0)
	return iMax + gMax*(v-vLin) + gLeak*v, gMax + gLeak
}

func evalDiodeIV(el Elem, v float64) (float64, float64, int8) {
	if el.openPin || el.isolated {
		return diodeOpenG * v, diodeOpenG, 0
	}
	if el.compType == "led" {
		if v < 0 {
			return diodeRevG * v, diodeRevG, -1
		}
		if v < el.vf {
			return diodeSubG * v, diodeSubG, 0
		}
		return diodeSubG*el.vf + ledOnG*(v-el.vf), ledOnG, 1
	}
	switch el.diodeModel {
	case "practical":
		if v < 0 {
			return diodeRevG * v, diodeRevG, -1
		}
		if v < el.vf {
			return diodeSubG * v, diodeSubG, 0
		}
		return diodeSubG*el.vf + diodePracticalOnG*(v-el.vf), diodePracticalOnG, 1
	case "ideal":
		if v < 0 {
			return diodeRevG * v, diodeRevG, -1
		}
		return diodeIdealOnG * v, diodeIdealOnG, 1
	case "complete":
		gOn := 1.0 / math.Max(1e-3, el.rd)
		if v < 0 {
			return diodeRevG * v, diodeRevG, -1
		}
		if v < el.vf {
			return diodeSubG * v, diodeSubG, 0
		}
		return diodeSubG*el.vf + gOn*(v-el.vf), gOn, 1
	default: // shockley
		i, g := evalShockleyJunction(v, el.satCur, el.eta)
		reg := int8(0)
		if i > 1e-6 {
			reg = 1
		} else if v < -0.05 {
			reg = -1
		}
		return i, g, reg
	}
}

func evalZenerIV(el Elem, v float64) (float64, float64, int8) {
	if el.openPin || el.isolated {
		return diodeOpenG * v, diodeOpenG, 0
	}
	if v <= -el.vz {
		gZ := 1.0 / math.Max(1e-3, el.zz)
		return -diodeRevG*el.vz + gZ*(v+el.vz), gZ, 2
	}
	if v < 0 {
		return diodeRevG * v, diodeRevG, 0
	}
	if v < el.vf {
		return diodeSubG * v, diodeSubG, 0
	}
	return diodeSubG*el.vf + diodePracticalOnG*(v-el.vf), diodePracticalOnG, 1
}

func stampDiodeZenerMatrix(a []float64, dim int, el Elem) {
	var g float64
	if el.compType == "zener_diode" {
		_, g, _ = evalZenerIV(el, el.v1Op)
	} else {
		_, g, _ = evalDiodeIV(el, el.v1Op)
	}
	stampConductance(a, dim, el.n0, el.n1, g)
}

func stampDiodeZenerRHS(z []float64, el Elem) {
	var i0, g float64
	if el.compType == "zener_diode" {
		i0, g, _ = evalZenerIV(el, el.v1Op)
	} else {
		i0, g, _ = evalDiodeIV(el, el.v1Op)
	}
	addCurrentSource(z, el.n0, el.n1, g*el.v1Op-i0)
}

func updateDiodeZenerNR(x []float64, el *Elem, iter int) bool {
	if el.isolated || el.openPin {
		changed := el.conducting || el.v1Op != 0
		el.conducting = false
		el.v1Op = 0
		el.semiRegion = 0
		return changed
	}
	vRaw := nodeVolt(x, el.n0) - nodeVolt(x, el.n1)
	if el.compType == "diode" && el.diodeModel == "shockley" {
		nVt := math.Max(1e-3, el.eta) * vtThermal
		vCrit := nVt * math.Log(nVt/(math.Sqrt2*math.Max(1e-20, el.satCur)))
		vLim := pnjlim(vRaw, el.v1Op, nVt, vCrit)
		alpha := 1.0
		if iter >= 50 {
			alpha = 0.25
		} else if iter >= 20 {
			alpha = 0.5
		}
		vNew := el.v1Op + alpha*(vLim-el.v1Op)
		changed := math.Abs(vNew-el.v1Op) > 1e-6 || math.Abs(vRaw-vNew) > 1e-6
		el.v1Op = vNew
		i, _, reg := evalDiodeIV(*el, vNew)
		el.semiRegion = reg
		el.conducting = i > 1e-6
		return changed
	}

	var prevReg, nextReg int8
	if el.compType == "zener_diode" {
		_, _, prevReg = evalZenerIV(*el, el.v1Op)
		_, _, nextReg = evalZenerIV(*el, vRaw)
		el.conducting = nextReg == 1 || nextReg == 2
	} else {
		_, _, prevReg = evalDiodeIV(*el, el.v1Op)
		_, _, nextReg = evalDiodeIV(*el, vRaw)
		el.conducting = nextReg == 1
	}
	vClamped := math.Max(-1e4, math.Min(1e4, vRaw))
	changed := prevReg != nextReg || math.Abs(vClamped-el.v1Op) > 1e-6
	el.v1Op = vClamped
	el.semiRegion = nextReg
	return changed
}

func commitDiodeZener(el *Elem, v float64) {
	el.v1Op = v
	if el.compType == "zener_diode" {
		i, _, reg := evalZenerIV(*el, v)
		el.curInst = i
		el.semiRegion = reg
		el.conducting = reg == 1 || reg == 2
		region := "Kesim"
		if reg == 1 {
			region = "İleri İletim"
		} else if reg == 2 {
			region = "Zener Regülasyon"
		}
		pwr := math.Abs(v * i)
		el.semiState = models.SemiState{
			Region: region, V1: v, I1: i, Power: pwr, Overload: el.pMax > 0 && pwr > el.pMax,
		}
		return
	}
	i, _, reg := evalDiodeIV(*el, v)
	el.curInst = i
	el.semiRegion = reg
	el.conducting = i > 1e-6
	if el.compType == "diode" {
		region := "Kesim"
		if el.conducting {
			region = "İleri İletim"
		}
		pwr := math.Abs(v * i)
		el.semiState = models.SemiState{Region: region, V1: v, I1: i, Power: pwr}
	}
}
