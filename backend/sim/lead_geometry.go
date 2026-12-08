package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

type pinEntry struct {
	idx    int
	compID string
	pinIdx int
	x      float64
	y      float64
	tag    string
}

type copperGraph struct {
	uf           *dsu
	pins         []pinEntry
	compPinIdx   map[string][]int
	compPinSlice [][]int
}

func compLocalToWorld(c models.Component, lx, ly float64) (float64, float64) {
	if c.Props != nil {
		if fx, ok := c.Props["flipX"].(bool); ok && fx {
			lx = -lx
		}
		if fy, ok := c.Props["flipY"].(bool); ok && fy {
			ly = -ly
		}
	}
	rot := math.Mod(math.Mod(c.Rotation, 360.0)+360.0, 360.0)
	rad := rot * math.Pi / 180.0
	cos, sin := math.Cos(rad), math.Sin(rad)
	if math.Abs(math.Mod(rot, 90.0)) < 1e-6 {
		cos, sin = math.Round(cos), math.Round(sin)
	}
	return c.X + lx*cos - ly*sin, c.Y + lx*sin + ly*cos
}

func pinExitSpec(c models.Component, pinIdx int) (axis byte, sign float64, bodyEdge float64, ok bool) {
	compType := c.Type
	pinCount := len(c.Pins)
	if pinIdx < 0 || pinIdx >= pinCount {
		return 0, 0, 0, false
	}
	altSign := -1.0
	if pinIdx%2 != 0 {
		altSign = 1.0
	}
	switch compType {
	case "src_l1", "src_l2", "src_l3", "src_n":
		return 'x', 1, 8, true
	case "ground_pe", "gnd":
		return 'y', -1, 2, true
	case "src_3ph":
		return 'y', 1, 20, true
	case "motor_3ph":
		edge := 24.0
		if pinIdx == 1 {
			edge = 10
		}
		return 'x', -1, edge, true
	case "motor_3ph_6pin":
		if pinIdx < 3 {
			edge := 52.0
			if pinIdx == 1 {
				edge = 26
			}
			return 'y', -1, edge, true
		}
		edge := 52.0
		if pinIdx == 4 {
			edge = 26
		}
		return 'x', 1, edge, true
	case "contact_3no", "contact_3nc", "thermal_relay", "jog_4pin":
		return 'x', altSign, 14, true
	case "fuse_3ph":
		return 'x', altSign, 18, true
	case "cam_switch":
		return 'x', altSign, 22, true
	case "jog_3pin", "limit_switch":
		if pinIdx == 0 {
			return 'x', -1, 32, true
		}
		return 'x', 1, 14, true
	case "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
		if pinCount >= 3 {
			switch pinIdx {
			case 0:
				return 'x', -1, 16, true
			case 1, 2:
				relY := c.Pins[pinIdx].RelY
				sign = 1.0
				if relY < 0 {
					sign = -1.0
				} else if relY == 0 {
					isP := compType == "bjt_pnp" || compType == "mosfet_p"
					if (pinIdx == 1 && !isP) || (pinIdx == 2 && isP) {
						sign = -1.0
					}
				}
				return 'y', sign, 20, true
			}
		}
		return 0, 0, 0, false
	default:
		if pinCount != 2 {
			return 0, 0, 0, false
		}
		edge := 12.0
		switch compType {
		case "contactor_coil", "timer_coil", "timer_tof_coil":
			edge = 21
		case "ammeter", "voltmeter", "resistor", "inductor":
			edge = 20
		case "fuse", "dc_source", "ac_source":
			edge = 18
		case "signal_lamp":
			edge = 16
		case "push_button", "push_button_nc", "emergency_stop", "buzzer", "switch_spst":
			edge = 14
		case "capacitor":
			edge = 5
		}
		sign = 1
		if pinIdx == 0 {
			sign = -1
		}
		return 'x', sign, edge, true
	}
}

func pinLeadSegment(c models.Component, pinIdx int) (tipX, tipY, innerX, innerY float64, ok bool) {
	axis, sign, bodyEdge, valid := pinExitSpec(c, pinIdx)
	if !valid {
		return 0, 0, 0, 0, false
	}
	pin := c.Pins[pinIdx]
	if axis == 'x' && pin.RelX*sign <= bodyEdge+2 {
		return 0, 0, 0, 0, false
	}
	if axis == 'y' && pin.RelY*sign <= bodyEdge+2 {
		return 0, 0, 0, 0, false
	}
	tipX, tipY = compLocalToWorld(c, pin.RelX, pin.RelY)
	lx, ly := pin.RelX, pin.RelY
	if axis == 'x' {
		lx = sign * bodyEdge
	} else {
		ly = sign * bodyEdge
	}
	innerX, innerY = compLocalToWorld(c, lx, ly)
	return tipX, tipY, innerX, innerY, true
}

func buildPhysicalCopperDSU(p models.Project) copperGraph {
	numWires := len(p.Wires)
	var pins []pinEntry
	compPinIdx := make(map[string][]int, len(p.Components))
	compPinSlice := make([][]int, len(p.Components))
	var groundIndices []int

	for ci, c := range p.Components {
		idxs := make([]int, len(c.Pins))
		for j, pin := range c.Pins {
			idx := numWires + len(pins)
			wx, wy := pinWorldPos(c, pin)
			pins = append(pins, pinEntry{
				idx: idx, compID: c.ID, pinIdx: j, x: wx, y: wy, tag: sourceTagForPin(c.Type, pin),
			})
			idxs[j] = idx
			if c.Type == "ground_pe" {
				groundIndices = append(groundIndices, idx)
			}
		}
		compPinIdx[c.ID] = idxs
		compPinSlice[ci] = idxs
	}

	uf := newDSU(numWires + len(pins))

	// Union two wires only when an endpoint of one lies on the other (never X-crossing).
	for i := 0; i < numWires; i++ {
		for j := i + 1; j < numWires; j++ {
			if wiresConnect(p.Wires[i], p.Wires[j]) {
				uf.union(i, j)
			}
		}
	}

	for _, pe := range pins {
		for i, w := range p.Wires {
			if pointOnSegment(pe.x, pe.y, w.X1, w.Y1, w.X2, w.Y2) {
				uf.union(pe.idx, i)
			}
		}
	}

	for i := 0; i < len(pins); i++ {
		for j := i + 1; j < len(pins); j++ {
			if math.Abs(pins[i].x-pins[j].x) <= eps && math.Abs(pins[i].y-pins[j].y) <= eps {
				uf.union(pins[i].idx, pins[j].idx)
			}
		}
	}

	// Non-splitting T-junction onto a component's pin lead segment.
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		for j := range c.Pins {
			tipX, tipY, innerX, innerY, ok := pinLeadSegment(c, j)
			if !ok {
				continue
			}
			pIdx := idxs[j]
			for i, w := range p.Wires {
				if pointOnSegment(w.X1, w.Y1, tipX, tipY, innerX, innerY) ||
					pointOnSegment(w.X2, w.Y2, tipX, tipY, innerX, innerY) {
					uf.union(pIdx, i)
				}
			}
			for _, other := range pins {
				if other.compID != c.ID && pointOnSegment(other.x, other.y, tipX, tipY, innerX, innerY) {
					uf.union(pIdx, other.idx)
				}
			}
		}
	}

	for i := 1; i < len(groundIndices); i++ {
		uf.union(groundIndices[0], groundIndices[i])
	}

	return copperGraph{uf: uf, pins: pins, compPinIdx: compPinIdx, compPinSlice: compPinSlice}
}
