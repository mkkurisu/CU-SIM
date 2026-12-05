package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	gmin      = 1e-12
	switchOnG = 1e3
	diodeOnG  = 2.0
	ledOnG    = 0.2
	diodeOffG = 1e-9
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
	n0, n1        int
	vBranchIdx    int
	voltage       float64
	vrms          float64
	freq          float64
	phaseRad      float64
	ohms          float64
	cap           float64
	ind           float64
	vf            float64
	nomCur        float64
	defaultClosed bool
	prevV         float64
	prevI         float64
	conducting    bool
	curInst       float64
	voltInst      float64
}

func buildElements(p models.Project, nl *Netlist, mem map[string]elemMemory) ([]Elem, int) {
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
		case "ac_source":
			el.vBranchIdx = numBranches
			numBranches++
			el.vrms = propFloatPos(c, "voltageRms", 12.0)
			el.freq = propFloatPos(c, "frequency", 50.0)
			el.phaseRad = propFloatAny(c, "phaseAngle", 0.0) * math.Pi / 180.0
		case "ammeter":
			el.vBranchIdx = numBranches
			numBranches++
		case "resistor":
			el.ohms = math.Max(1e-6, propFloatPos(c, "ohms", 1000.0))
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
		elems = append(elems, el)
	}
	return elems, numBranches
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
		case "dc_source", "ac_source", "ammeter":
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
		case "ac_source":
			z[numNodes+el.vBranchIdx] = el.vrms * math.Sqrt2 * math.Sin(2.0*math.Pi*el.freq*t+el.phaseRad)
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
