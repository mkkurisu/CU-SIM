package mna

import "math"

const (
	fetGateG   = 1e-8
	jfetMaxVgs = 0.7
)

func isJFETType(t string) bool {
	return t == "jfet_n" || t == "jfet_p"
}

func evalJFETGateDiode(v float64) (float64, float64) {
	vLin := vtThermal * math.Log(math.Max(10.0, 0.05/defaultIsSi))
	gLeak := diodeRevG
	if v >= 0 {
		gLeak = diodeSubG
	}
	if v <= vLin {
		arg := v / vtThermal
		if arg < -80 {
			return -defaultIsSi + gLeak*v, gLeak
		}
		ex := math.Exp(arg)
		return defaultIsSi*(ex-1.0) + gLeak*v, (defaultIsSi/vtThermal)*ex + gLeak
	}
	exMax := math.Exp(vLin / vtThermal)
	gMax := (defaultIsSi / vtThermal) * exMax
	iMax := defaultIsSi * (exMax - 1.0)
	return iMax + gMax*(v-vLin) + gLeak*v, gMax + gLeak
}
