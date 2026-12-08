package mna

import "math"

func stampConductance(a []float64, dim, n0, n1 int, g float64) {
	if n0 > 0 {
		i := n0 - 1
		a[i*dim+i] += g
		if n1 > 0 {
			j := n1 - 1
			a[i*dim+j] -= g
			a[j*dim+i] -= g
		}
	}
	if n1 > 0 {
		j := n1 - 1
		a[j*dim+j] += g
	}
}

func stampMatrix(a []float64, dim, numNodes int, elems []Elem, inputs map[string]bool, subDt float64, nodeGMin []float64) {
	for i := 0; i < dim*dim; i++ {
		a[i] = 0
	}
	for i := 0; i < numNodes; i++ {
		g := gminFloat
		if i+1 < len(nodeGMin) {
			g = nodeGMin[i+1]
		}
		a[i*dim+i] = g
	}
	for _, el := range elems {
		switch el.compType {
		case "resistor":
			stampConductance(a, dim, el.n0, el.n1, 1.0/el.ohms)
		case "potentiometer":
			rAW, rWB := potResistances(el.ohms, el.wiperPos)
			stampConductance(a, dim, el.n0, el.n1, 1.0/rAW)
			stampConductance(a, dim, el.n1, el.n2, 1.0/rWB)
		case "dc_current_source":
			stampCurrentSourceMatrix(a, dim, el)
		case "capacitor":
			stampConductance(a, dim, el.n0, el.n1, el.cap/subDt)
		case "inductor":
			stampConductance(a, dim, el.n0, el.n1, subDt/el.ind)
		case "switch_spst":
			if isSwitchClosed(el, inputs) {
				stampConductance(a, dim, el.n0, el.n1, switchOnG)
			} else {
				stampConductance(a, dim, el.n0, el.n1, diodeOffG)
			}
		case "diode", "led", "zener_diode":
			stampDiodeZenerMatrix(a, dim, el)
		case "bjt_npn", "bjt_pnp":
			stampBJTMatrix(a, dim, el)
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			stampFETMatrix(a, dim, el)
		case "dc_source", "ac_source", "pwm_source", "ammeter":
			b := numNodes + el.vBranchIdx
			if el.n0 > 0 {
				i := el.n0 - 1
				a[i*dim+b] += 1.0
				a[b*dim+i] += 1.0
			}
			if el.n1 > 0 {
				j := el.n1 - 1
				a[j*dim+b] -= 1.0
				a[b*dim+j] -= 1.0
			}
			if el.compType == "dc_source" && el.rInt > 0 {
				a[b*dim+b] -= el.rInt
			}
		}
	}
}

func addCurrentSource(z []float64, nFrom, nTo int, val float64) {
	if nFrom > 0 {
		z[nFrom-1] += val
	}
	if nTo > 0 {
		z[nTo-1] -= val
	}
}

func stampRHS(z []float64, dim, numNodes int, elems []Elem, t, subDt, srcScale float64) {
	for i := 0; i < dim; i++ {
		z[i] = 0
	}
	for _, el := range elems {
		switch el.compType {
		case "dc_source":
			z[numNodes+el.vBranchIdx] = el.voltage * srcScale
		case "dc_current_source":
			stampCurrentSourceRHS(z, el, srcScale)
		case "ac_source":
			z[numNodes+el.vBranchIdx] = srcScale * el.vrms * math.Sqrt2 * math.Sin(2.0*math.Pi*el.freq*t+el.phaseRad)
		case "pwm_source":
			tEval := math.Max(0, t-0.5*subDt)
			phase := math.Mod(tEval*el.freq, 1.0)
			if phase < 0 {
				phase += 1.0
			}
			vOut := el.vLow
			if el.duty >= 1.0 || (el.duty > 0 && phase < el.duty) {
				vOut = el.vHigh
			}
			z[numNodes+el.vBranchIdx] = vOut * srcScale
		case "ammeter":
			z[numNodes+el.vBranchIdx] = 0
		case "capacitor":
			addCurrentSource(z, el.n0, el.n1, (el.cap/subDt)*el.prevV)
		case "inductor":
			addCurrentSource(z, el.n1, el.n0, el.prevI)
		case "diode", "led", "zener_diode":
			stampDiodeZenerRHS(z, el)
		case "bjt_npn", "bjt_pnp":
			stampBJTRHS(z, el)
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			stampFETRHS(z, el)
		}
	}
}
