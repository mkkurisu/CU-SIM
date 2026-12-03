package sim

import "github.com/mkkurisu/cu-sim/backend/models"

// ProtectionState tracks fuse trip flags and thermal relay virtualHeat values.
type ProtectionState struct {
	ThermalHeat   map[string]float64 // component ID -> 0..100 heat %
	Tripped       map[string]bool    // component ID -> tripped state
	TrippedLabels map[string]bool    // thermal relay label -> tripped state
}

// NewProtectionState initializes empty protection state maps.
func NewProtectionState() *ProtectionState {
	ps := &ProtectionState{}
	ps.Reset()
	return ps
}

// Reset clears all fuse trips and thermal virtualHeat values.
func (ps *ProtectionState) Reset() {
	ps.ThermalHeat = make(map[string]float64)
	ps.Tripped = make(map[string]bool)
	ps.TrippedLabels = make(map[string]bool)
}

// ResetDevice resets a single fuse or thermal relay by ID (and label if thermal).
func (ps *ProtectionState) ResetDevice(p models.Project, id string) {
	delete(ps.Tripped, id)
	ps.ThermalHeat[id] = 0
	for _, c := range p.Components {
		if c.ID == id && c.Type == "thermal_relay" {
			delete(ps.TrippedLabels, c.Label)
		}
	}
}

func (ps *ProtectionState) evaluate(p models.Project, topo TopologyResult, dt float64) bool {
	changed := false
	motorCurrents := computeMotorCurrents(p, topo)
	rootCurrent := buildRootLoadCurrents(p, topo, motorCurrents)

	// Check fuses: trip on short circuit or overcurrent (> 1.5 * ratedCurrent)
	for _, c := range p.Components {
		if c.Type != "fuse" || ps.Tripped[c.ID] {
			continue
		}
		roots := topo.PinRoots[c.ID]
		rated := propFloat(c, "ratedCurrent", 10.0)
		for _, r := range roots {
			if topo.ShortRoots[r] || rootCurrent[r] > rated*1.5 {
				ps.Tripped[c.ID] = true
				changed = true
				break
			}
		}
	}

	// Update thermal relay virtualHeat (I^2 heating when I > In, cooling otherwise)
	for _, c := range p.Components {
		if c.Type != "thermal_relay" {
			continue
		}
		inRated := propFloat(c, "nominalCurrent", 4.5)
		cur := maxThermalRelayCurrent(topo.PinRoots[c.ID], rootCurrent)
		heat := ps.ThermalHeat[c.ID]

		if dt > 0 && !ps.Tripped[c.ID] {
			if cur > inRated {
				ratio := cur / inRated
				heat += (ratio*ratio - 1.0) * 25.0 * dt
			} else {
				heat -= 15.0 * dt
			}
			if heat < 0 {
				heat = 0
			}
			if heat >= 100 {
				heat = 100
				ps.Tripped[c.ID] = true
				ps.TrippedLabels[c.Label] = true
				changed = true
			}
			ps.ThermalHeat[c.ID] = heat
		}
	}
	return changed
}

func computeMotorCurrents(p models.Project, topo TopologyResult) map[string]float64 {
	currents := make(map[string]float64)
	for _, c := range p.Components {
		if c.Type != "motor_3ph" {
			continue
		}
		pinTags := topo.PinNetTags[c.ID]
		if len(pinTags) < 3 {
			continue
		}
		phases := map[string]bool{}
		for i := 0; i < 3; i++ {
			t := singleTag(pinTags[i])
			if isPhaseTag(t) {
				phases[t] = true
			}
		}
		baseIn := propFloat(c, "nominalCurrent", 4.5)
		cosPhi := propFloat(c, "cosPhi", 0.85)
		scaledIn := baseIn * (0.85 / cosPhi)

		if len(phases) == 3 {
			currents[c.ID] = scaledIn
		} else if len(phases) == 2 {
			// Phase loss / single-phasing draws heavy overcurrent
			currents[c.ID] = scaledIn * 1.75
		}
	}
	return currents
}

func buildRootLoadCurrents(
	p models.Project,
	topo TopologyResult,
	motorCurrents map[string]float64,
) map[int]float64 {
	rootCur := make(map[int]float64)
	for _, c := range p.Components {
		roots := topo.PinRoots[c.ID]
		switch c.Type {
		case "motor_3ph":
			if cur := motorCurrents[c.ID]; cur > 0 {
				for _, r := range roots {
					rootCur[r] += cur
				}
			}
		case "resistor":
			if isTwoPinPowered(topo.PinNetTags[c.ID]) {
				ohms := propFloat(c, "ohms", 1000.0)
				cur := 220.0 / ohms
				for _, r := range roots {
					rootCur[r] += cur
				}
			}
		}
	}
	return rootCur
}

func isTwoPinPowered(pinTags []map[string]bool) bool {
	if len(pinTags) < 2 {
		return false
	}
	t0, t1 := singleTag(pinTags[0]), singleTag(pinTags[1])
	return t0 != "" && t1 != "" && t0 != t1 && (isPhaseTag(t0) || isPhaseTag(t1))
}

func singleTag(tags map[string]bool) string {
	if len(tags) != 1 {
		return ""
	}
	for k := range tags {
		return k
	}
	return ""
}

func maxThermalRelayCurrent(pinRoots []int, rootCurrent map[int]float64) float64 {
	maxCur := 0.0
	for _, r := range pinRoots {
		if cur := rootCurrent[r]; cur > maxCur {
			maxCur = cur
		}
	}
	return maxCur
}

func propFloat(c models.Component, key string, fallback float64) float64 {
	if c.Props != nil {
		if v, ok := c.Props[key]; ok {
			if f, ok := v.(float64); ok && f > 0 {
				return f
			}
		}
	}
	return fallback
}

func computeActiveWires(p models.Project, topo TopologyResult) map[string]int {
	liveRoots := make(map[int]bool)
	for _, c := range p.Components {
		roots := topo.PinRoots[c.ID]
		switch c.Type {
		case "contactor_coil", "timer_coil", "timer_tof_coil", "signal_lamp", "resistor":
			if isTwoPinPowered(topo.PinNetTags[c.ID]) {
				for _, r := range roots {
					liveRoots[r] = true
				}
			}
		case "motor_3ph":
			if len(topo.PinNetTags[c.ID]) >= 3 {
				cnt := 0
				for i := 0; i < 3; i++ {
					if isPhaseTag(singleTag(topo.PinNetTags[c.ID][i])) {
						cnt++
					}
				}
				if cnt >= 2 {
					for _, r := range roots {
						liveRoots[r] = true
					}
				}
			}
		}
	}
	active := make(map[string]int)
	for _, w := range p.Wires {
		if liveRoots[topo.WireRoots[w.ID]] {
			active[w.ID] = 1
		}
	}
	return active
}

func computeMotorDirections(p models.Project, topo TopologyResult) map[string]int {
	dirs := make(map[string]int)
	for _, c := range p.Components {
		if c.Type != "motor_3ph" || len(topo.PinNetTags[c.ID]) < 3 {
			continue
		}
		pt := topo.PinNetTags[c.ID]
		switch singleTag(pt[0]) + "-" + singleTag(pt[1]) + "-" + singleTag(pt[2]) {
		case "L1-L2-L3", "L2-L3-L1", "L3-L1-L2":
			dirs[c.ID] = 1
		case "L1-L3-L2", "L3-L2-L1", "L2-L1-L3":
			dirs[c.ID] = -1
		default:
			dirs[c.ID] = 0
		}
	}
	return dirs
}

func boolMapsEqual(a, b map[string]bool) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

func copyBoolMap(src map[string]bool) map[string]bool {
	dst := make(map[string]bool, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func copyFloatMap(src map[string]float64) map[string]float64 {
	dst := make(map[string]float64, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}
