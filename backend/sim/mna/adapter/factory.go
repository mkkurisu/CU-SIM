// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/elements"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func propFloatPos(c Component, key string, fallback float64) float64 {
	if c.Props != nil {
		if f, ok := c.Props[key].(float64); ok && f > 0 && !math.IsNaN(f) && !math.IsInf(f, 0) {
			return f
		}
	}
	return fallback
}

func propFloatAny(c Component, key string, fallback float64) float64 {
	if c.Props != nil {
		if f, ok := c.Props[key].(float64); ok && !math.IsNaN(f) && !math.IsInf(f, 0) {
			return f
		}
	}
	return fallback
}

func propBool(c Component, key string, fallback bool) bool {
	if c.Props != nil {
		if b, ok := c.Props[key].(bool); ok {
			return b
		}
	}
	return fallback
}

func propString(c Component, key, fallback string) string {
	if c.Props != nil {
		if s, ok := c.Props[key].(string); ok && s != "" {
			return s
		}
	}
	return fallback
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

func countNodeComponents(p Project, nl *Netlist) map[string]int {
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

func isSourceCompType(t string) bool {
	return t == "dc_source" || t == "ac_source" || t == "pwm_source" || t == "dc_current_source"
}

// BuildCircuit converts a CU-SIM Project and Netlist into a solver.Circuit.
func BuildCircuit(p Project, nl *Netlist) *solver.Circuit {
	nc := countNodeComponents(p, nl)
	elems := make([]solver.Element, 0, len(p.Components))

	for _, c := range p.Components {
		nodes := nl.PinNodeIdx[c.ID]
		if len(nodes) < 2 {
			continue
		}
		el := makeElement(c, nodes)
		if el == nil {
			continue
		}

		isolated := true
		for j := range nodes {
			if nc[pinNetKey(nl, c.ID, j)] > 1 {
				isolated = false
				break
			}
		}
		if len(nodes) == 2 && isSourceCompType(c.Type) {
			isolated = false
		}
		el.SetIsolated(isolated)
		if el.IsOpenableDiode() && (nc[pinNetKey(nl, c.ID, 0)] <= 1 || nc[pinNetKey(nl, c.ID, 1)] <= 1) {
			el.SetOpenPin(true)
		}
		elems = append(elems, el)
	}

	wires := make([]solver.WireSeg, len(p.Wires))
	for i, w := range p.Wires {
		wires[i] = solver.WireSeg{
			ID: w.ID, X1: w.X1, Y1: w.Y1, X2: w.X2, Y2: w.Y2, NodeIdx: nl.WireNodeIdx[w.ID],
		}
	}
	var pins []solver.PinGeom
	var leads []solver.LeadGeom
	for _, c := range p.Components {
		idxs := nl.PinNodeIdx[c.ID]
		wpts := nl.PinWorldPos[c.ID]
		lsegs := nl.LeadSegs[c.ID]
		isGnd := c.Type == "gnd" || c.Type == "ground_pe"
		for j := range c.Pins {
			if j < len(idxs) && j < len(wpts) {
				pins = append(pins, solver.PinGeom{
					CompID: c.ID, PinIdx: j, X: wpts[j][0], Y: wpts[j][1], NodeIdx: idxs[j], IsGnd: isGnd,
				})
			}
			if j < len(lsegs) && lsegs[j].valid {
				leads = append(leads, solver.LeadGeom{
					CompID: c.ID, PinIdx: j,
					TipX: lsegs[j].tipX, TipY: lsegs[j].tipY,
					InnerX: lsegs[j].innerX, InnerY: lsegs[j].innerY, Valid: true,
				})
			}
		}
	}

	return &solver.Circuit{
		NumNodes:          nl.NumNodes,
		Elements:          elems,
		Wires:             wires,
		Pins:              pins,
		Leads:             leads,
		WireNodeIDs:       nl.WireNodeIDs,
		PinNodeIDs:        nl.PinNodeIDs,
		ExplicitGndNetIDs: nl.ExplicitGndNetIDs,
	}
}

func makeElement(c Component, nodes []int) solver.Element {
	switch c.Type {
	case "dc_source":
		return elements.NewDCVoltageSource(c.ID, nodes[0], nodes[1], propFloatAny(c, "voltage", 5.0), propFloatAny(c, "rInt", 0.0))
	case "dc_current_source":
		return elements.NewDCCurrentSource(c.ID, nodes[0], nodes[1], propFloatAny(c, "current", 0.01))
	case "ac_source":
		return elements.NewACVoltageSource(c.ID, nodes[0], nodes[1],
			propFloatPos(c, "voltageRms", 12.0), propFloatPos(c, "frequency", 50.0),
			propFloatAny(c, "phaseAngle", 0.0), propFloatAny(c, "offset", 0.0))
	case "pwm_source":
		return elements.NewPWMSource(c.ID, nodes[0], nodes[1],
			propFloatAny(c, "vHigh", 5.0), propFloatAny(c, "vLow", 0.0),
			propFloatPos(c, "frequency", 100.0), propFloatAny(c, "dutyCycle", 50.0))
	case "ammeter":
		return elements.NewAmmeter(c.ID, nodes[0], nodes[1])
	case "voltmeter":
		return elements.NewVoltmeter(c.ID, nodes[0], nodes[1])
	case "resistor":
		return elements.NewResistor(c.ID, nodes[0], nodes[1], propFloatPos(c, "ohms", 1000.0))
	case "potentiometer":
		if len(nodes) < 3 {
			return nil
		}
		wp := propFloatAny(c, "wiperPos", 0.5)
		if wp > 1.0 {
			wp /= 100.0
		}
		return elements.NewPotentiometer(c.ID, nodes[0], nodes[1], nodes[2], propFloatPos(c, "ohms", 10000.0), wp)
	case "capacitor":
		return elements.NewCapacitor(c.ID, nodes[0], nodes[1], propFloatPos(c, "capacitance", 100e-6), propFloatAny(c, "esr", 0.0))
	case "inductor":
		return elements.NewInductor(c.ID, nodes[0], nodes[1], propFloatPos(c, "inductance", 10e-3), propFloatAny(c, "rdc", 0.0))
	case "switch_spst":
		return elements.NewSwitchSPST(c.ID, nodes[0], nodes[1], propBool(c, "closed", false))
	case "diode", "led", "zener_diode":
		d := elements.NewDiode(c.ID, c.Type, nodes[0], nodes[1])
		d.Model = propString(c, "diodeModel", "shockley")
		d.Vf = math.Max(0, propFloatAny(c, "forwardVoltage", d.Vf))
		d.Eta = propFloatPos(c, "emissionCoeff", 1.0)
		d.Rd = propFloatPos(c, "rd", 10.0)
		d.Rs = math.Max(0, propFloatAny(c, "rs", 0.0))
		d.PMax = propFloatPos(c, "maxPower", 0.5)
		d.NomCur = math.Max(1e-4, propFloatPos(c, "nominalCurrent", 0.02))
		d.Vz = propFloatPos(c, "zenerVoltage", 5.1)
		d.Zz = math.Max(1e-3, propFloatAny(c, "zenerImpedance", 5.0))
		if isVal := propFloatPos(c, "saturationCurrent", 0); isVal > 0 {
			d.SatCur = math.Max(1e-20, isVal)
		} else {
			d.CalibrateSatCur()
		}
		return d
	case "bjt_npn", "bjt_pnp":
		if len(nodes) < 3 {
			return nil
		}
		b := elements.NewBJT(c.ID, c.Type, nodes[0], nodes[1], nodes[2])
		b.Beta = math.Max(1.0, propFloatPos(c, "beta", 100.0))
		b.VbeOn = math.Max(0.1, propFloatPos(c, "vbeOn", 0.7))
		b.VceSat = math.Max(0.02, propFloatPos(c, "vceSat", 0.3))
		b.PcMax = propFloatPos(c, "pcMax", 0.5)
		b.EarlyVoltage = math.Max(0, propFloatAny(c, "earlyVoltage", 0.0))
		return b
	case "jfet_n", "jfet_p":
		if len(nodes) < 3 {
			return nil
		}
		j := elements.NewJFET(c.ID, c.Type, nodes[0], nodes[1], nodes[2])
		j.Idss = propFloatPos(c, "idss", 0.008)
		j.Vp = propFloatAny(c, "vp", -4.0*j.Pol)
		return j
	case "mosfet_n", "mosfet_p":
		if len(nodes) < 3 {
			return nil
		}
		m := elements.NewMOSFET(c.ID, c.Type, nodes[0], nodes[1], nodes[2])
		m.Mode = propString(c, "mosfetMode", "enhancement")
		m.BodyDiode = propBool(c, "bodyDiode", false)
		m.Idss = propFloatPos(c, "idss", 0.008)
		m.Vp = propFloatAny(c, "vp", -4.0*m.Pol)
		m.Vt = propFloatAny(c, "vt", 2.0*m.Pol)
		m.K = propFloatPos(c, "k", 0.0005)
		m.Lambda = math.Max(0, propFloatAny(c, "lambda", 0.0))
		return m
	default:
		return makePhase2Element(c, nodes)
	}
}
