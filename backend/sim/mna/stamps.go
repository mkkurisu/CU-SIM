package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	gmin           = 1e-9
	switchOnG      = 1e3
	diodeOnG       = 2.0
	ledOnG         = 0.2
	diodeOffG      = 1e-13
	currentSourceG = 1e-12
)

type elemMemory struct {
	prevV      float64
	prevI      float64
	conducting bool
}

// Elem holds pre-parsed MNA parameters, node indices, and transient companion state.
type Elem struct {
	compID        string
	compType      string
	n0, n1, n2    int
	numPins       int
	vBranchIdx    int
	voltage       float64
	rInt          float64
	current       float64
	vrms          float64
	freq          float64
	phaseRad      float64
	vHigh         float64
	vLow          float64
	duty          float64
	ohms          float64
	wiperPos      float64
	cap           float64
	ind           float64
	vf            float64
	nomCur        float64
	defaultClosed bool
	prevV         float64
	prevI         float64
	conducting           bool
	openCircuit          bool
	clampState           int8
	isolated, openPin    bool
	curInst       float64
	voltInst      float64
	powerInst     float64
	pinCur        [3]float64
}

func countNodeComponents(p models.Project, nl *Netlist) map[int]int {
	counts := make(map[int]int)
	for _, c := range p.Components {
		seen := make(map[int]bool, len(c.Pins))
		for _, ni := range nl.PinNodeIdx[c.ID] {
			if !seen[ni] {
				seen[ni] = true
				counts[ni]++
			}
		}
	}
	return counts
}

func buildElements(p models.Project, nl *Netlist, mem map[string]elemMemory) ([]Elem, int) {
	nc := countNodeComponents(p, nl)
	elems := make([]Elem, 0, len(p.Components))
	numBranches := 0
	for _, c := range p.Components {
		nodes := nl.PinNodeIdx[c.ID]
		if len(nodes) < 2 {
			continue
		}
		m := mem[c.ID]
		el := Elem{
			compID:     c.ID,
			compType:   c.Type,
			n0:         nodes[0],
			n1:         nodes[1],
			n2:         -1,
			numPins:    2,
			vBranchIdx: -1,
			prevV:      m.prevV,
			prevI:      m.prevI,
			conducting: m.conducting,
		}
		switch c.Type {
		case "dc_source":
			el.vBranchIdx = numBranches
			numBranches++
			el.voltage = propFloatAny(c, "voltage", 5.0)
			el.rInt = math.Max(0, propFloatAny(c, "rInt", 0.0))
		case "dc_current_source":
			el.current = propFloatAny(c, "current", 0.01)
		case "ac_source":
			el.vBranchIdx = numBranches
			numBranches++
			el.vrms = propFloatPos(c, "voltageRms", 12.0)
			el.freq = propFloatPos(c, "frequency", 50.0)
			el.phaseRad = propFloatAny(c, "phaseAngle", 0.0) * math.Pi / 180.0
		case "pwm_source":
			el.vBranchIdx = numBranches
			numBranches++
			el.vHigh = propFloatAny(c, "vHigh", 5.0)
			el.vLow = propFloatAny(c, "vLow", 0.0)
			el.freq = propFloatPos(c, "frequency", 100.0)
			dutyPct := math.Min(100.0, math.Max(0.0, propFloatAny(c, "dutyCycle", 50.0)))
			el.duty = dutyPct / 100.0
		case "ammeter":
			el.vBranchIdx = numBranches
			numBranches++
		case "resistor":
			el.ohms = math.Max(1e-6, propFloatPos(c, "ohms", 1000.0))
		case "potentiometer":
			if len(nodes) < 3 {
				continue
			}
			el.n2 = nodes[2]
			el.numPins = 3
			el.ohms = math.Max(1e-3, propFloatPos(c, "ohms", 10000.0))
			wp := propFloatAny(c, "wiperPos", 0.5)
			if wp > 1.0 {
				wp /= 100.0
			}
			el.wiperPos = math.Min(1.0, math.Max(0.0, wp))
		case "capacitor":
			el.cap = math.Max(1e-12, propFloatPos(c, "capacitance", 100e-6))
		case "inductor":
			el.ind = math.Max(1e-9, propFloatPos(c, "inductance", 10e-3))
		case "diode":
			el.vf = propFloatPos(c, "forwardVoltage", 0.7)
		case "led":
			el.vf = propFloatPos(c, "forwardVoltage", 2.0)
			el.nomCur = math.Max(1e-4, propFloatPos(c, "nominalCurrent", 0.02))
		case "switch_spst":
			el.defaultClosed = propBool(c, "closed", false)
		}
		if c.Type == "potentiometer" {
			el.isolated = nc[el.n0] <= 1 && nc[el.n1] <= 1 && nc[el.n2] <= 1
		} else if !isSourceCompType(c.Type) {
			el.isolated = nc[el.n0] <= 1 && nc[el.n1] <= 1
		}
		if c.Type == "diode" || c.Type == "led" {
			el.openPin = nc[el.n0] <= 1 || nc[el.n1] <= 1
		}
		if el.isolated || el.openPin {
			el.conducting = false
		}
		if el.isolated {
			el.prevV = 0
			el.prevI = 0
		}
		elems = append(elems, el)
	}
	return elems, numBranches
}

func potResistances(ohms, wiperPos float64) (float64, float64) {
	eps := math.Max(1e-6, ohms*1e-6)
	return math.Max(eps, ohms*wiperPos), math.Max(eps, ohms*(1.0-wiperPos))
}

func isSwitchClosed(el Elem, inputs map[string]bool) bool {
	return el.defaultClosed != inputs[el.compID]
}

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

func stampMatrix(a []float64, dim, numNodes int, elems []Elem, inputs map[string]bool, subDt float64) {
	for i := 0; i < dim*dim; i++ {
		a[i] = 0
	}
	for i := 0; i < numNodes; i++ {
		a[i*dim+i] = gmin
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
		case "diode":
			g := diodeOffG
			if el.conducting {
				g = diodeOnG
			}
			stampConductance(a, dim, el.n0, el.n1, g)
		case "led":
			g := diodeOffG
			if el.conducting {
				g = ledOnG
			}
			stampConductance(a, dim, el.n0, el.n1, g)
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

func stampRHS(z []float64, dim, numNodes int, elems []Elem, t, subDt float64) {
	for i := 0; i < dim; i++ {
		z[i] = 0
	}
	for _, el := range elems {
		switch el.compType {
		case "dc_source":
			z[numNodes+el.vBranchIdx] = el.voltage
		case "dc_current_source":
			stampCurrentSourceRHS(z, el)
		case "ac_source":
			z[numNodes+el.vBranchIdx] = el.vrms * math.Sqrt2 * math.Sin(2.0*math.Pi*el.freq*t+el.phaseRad)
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
			z[numNodes+el.vBranchIdx] = vOut
		case "ammeter":
			z[numNodes+el.vBranchIdx] = 0
		case "capacitor":
			addCurrentSource(z, el.n0, el.n1, (el.cap/subDt)*el.prevV)
		case "inductor":
			addCurrentSource(z, el.n1, el.n0, el.prevI)
		case "diode":
			if el.conducting {
				addCurrentSource(z, el.n0, el.n1, diodeOnG*el.vf)
			}
		case "led":
			if el.conducting {
				addCurrentSource(z, el.n0, el.n1, ledOnG*el.vf)
			}
		}
	}
}
