package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	switchOnG = 1e3
	ledOnG    = 0.2
	diodeOffG = 1e-13
)

type elemMemory struct {
	prevV      float64
	prevI      float64
	conducting bool
	v1Op       float64
	v2Op       float64
	semiRegion int8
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
	diodeModel    string
	satCur        float64
	eta           float64
	rd            float64
	vz            float64
	zz            float64
	pMax          float64
	beta          float64
	vceSat        float64
	pol           float64
	idss          float64
	vp            float64
	vt            float64
	k             float64
	vtEff         float64
	gGate         float64
	mosfetMode    string
	bodyDiode     bool
	prevV         float64
	prevI         float64
	v1Op          float64
	v2Op          float64
	semiRegion    int8
	conducting    bool
	openCircuit   bool
	clampState    int8
	isolated      bool
	openPin       bool
	curInst       float64
	voltInst      float64
	powerInst     float64
	pinCur        [3]float64
	semiState     models.SemiState
}

func pinNetKey(nl *Netlist, compID string, pinIdx int) string {
	if list := nl.PinNodeIDs[compID]; pinIdx >= 0 && pinIdx < len(list) {
		id := list[pinIdx]
		if nl.ExplicitGndNetIDs[id] {
			return "__gnd__"
		}
		return id
	}
	return ""
}

func countNodeComponents(p models.Project, nl *Netlist) map[string]int {
	counts := make(map[string]int)
	for _, c := range p.Components {
		seen := make(map[string]bool, len(c.Pins))
		for j := range c.Pins {
			k := pinNetKey(nl, c.ID, j)
			if k != "" && !seen[k] {
				seen[k] = true
				counts[k]++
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
			v1Op:       m.v1Op,
			v2Op:       m.v2Op,
			semiRegion: m.semiRegion,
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
			parseDiodeParams(c, &el)
		case "led":
			el.vf = math.Max(0.1, propFloatPos(c, "forwardVoltage", 2.0))
			el.nomCur = math.Max(1e-4, propFloatPos(c, "nominalCurrent", 0.02))
		case "zener_diode":
			parseZenerParams(c, &el)
		case "bjt_npn", "bjt_pnp":
			if len(nodes) < 3 {
				continue
			}
			el.n2 = nodes[2]
			el.numPins = 3
			parseBJTParams(c, &el)
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			if len(nodes) < 3 {
				continue
			}
			el.n2 = nodes[2]
			el.numPins = 3
			parseFETParams(c, &el)
		case "switch_spst":
			el.defaultClosed = propBool(c, "closed", false)
		}
		k0 := pinNetKey(nl, c.ID, 0)
		k1 := pinNetKey(nl, c.ID, 1)
		k2 := pinNetKey(nl, c.ID, 2)
		if el.numPins >= 3 {
			el.isolated = nc[k0] <= 1 && nc[k1] <= 1 && nc[k2] <= 1
		} else if !isSourceCompType(c.Type) {
			el.isolated = nc[k0] <= 1 && nc[k1] <= 1
		}
		if c.Type == "diode" || c.Type == "led" || c.Type == "zener_diode" {
			el.openPin = nc[k0] <= 1 || nc[k1] <= 1
		}
		if el.isolated || el.openPin {
			el.conducting = false
			el.v1Op = 0
			el.semiRegion = 0
		}
		if el.isolated {
			el.prevV = 0
			el.prevI = 0
			el.v2Op = 0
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
