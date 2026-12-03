package sim

import (
	"fmt"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// ProtectionState tracks fuse heat/trips and thermal relay virtualHeat values.
type ProtectionState struct {
	ThermalHeat   map[string]float64 // thermal relay ID -> 0..100 heat %
	FuseHeat      map[string]float64 // fuse / fuse_3ph ID -> 0..100 heat %
	Tripped       map[string]bool    // component ID -> tripped state
	TrippedLabels map[string]bool    // thermal relay label -> tripped state
	CriticalFault string             // set when short-circuit current exceeds Icn
}

// NewProtectionState initializes empty protection state maps.
func NewProtectionState() *ProtectionState {
	ps := &ProtectionState{}
	ps.Reset()
	return ps
}

// Reset clears all fuse trips, fuse heat, and thermal virtualHeat values.
func (ps *ProtectionState) Reset() {
	ps.ThermalHeat = make(map[string]float64)
	ps.FuseHeat = make(map[string]float64)
	ps.Tripped = make(map[string]bool)
	ps.TrippedLabels = make(map[string]bool)
	ps.CriticalFault = ""
}

// ResetDevice resets a single fuse or thermal relay by ID (and label if thermal).
func (ps *ProtectionState) ResetDevice(p models.Project, id string) {
	delete(ps.Tripped, id)
	ps.ThermalHeat[id] = 0
	ps.FuseHeat[id] = 0
	ps.CriticalFault = ""
	for _, c := range p.Components {
		if c.ID == id && c.Type == "thermal_relay" {
			delete(ps.TrippedLabels, c.Label)
		}
	}
}

func (ps *ProtectionState) evaluate(
	p models.Project,
	topo TopologyResult,
	motorCurrents map[string]float64,
	dt float64,
) bool {
	changed := false
	rootCurrent := buildRootLoadCurrents(p, topo, motorCurrents)

	// Check single & 3-pole fuses (IEC/EN 60898-1 curves B/L vs C/G and Icn limit)
	for _, c := range p.Components {
		if (c.Type != "fuse" && c.Type != "fuse_3ph") || ps.Tripped[c.ID] {
			continue
		}
		roots := topo.PinRoots[c.ID]
		rated := propFloat(c, "ratedCurrent", 10.0)
		curve := propStr(c, "curve", "B")
		icnKa := propFloat(c, "icnKa", 6.0)

		shorted := false
		for _, r := range roots {
			if topo.ShortRoots[r] {
				shorted = true
				break
			}
		}
		if shorted {
			faultKa := 3.5
			if c.Type == "fuse_3ph" {
				faultKa = 7.5
			}
			ps.Tripped[c.ID] = true
			ps.FuseHeat[c.ID] = 100
			if faultKa > icnKa {
				ps.CriticalFault = fmt.Sprintf(
					"KRİTİK KISA DEVRE! Kısa devre akımı (%.1f kA) sigorta kesme kapasitesini (Icn = %.1f kA) aştı!",
					faultKa, icnKa,
				)
			}
			changed = true
			continue
		}

		cur := maxPinRootCurrent(roots, rootCurrent)
		magMult := 4.0
		heatGain := 18.0
		if curve == "C" || curve == "G" {
			magMult = 8.0
			heatGain = 2.2
		}

		if cur >= rated*magMult {
			ps.Tripped[c.ID] = true
			ps.FuseHeat[c.ID] = 100
			changed = true
			continue
		}

		if dt > 0 {
			fHeat := ps.FuseHeat[c.ID]
			if cur > rated*1.13 {
				ratio := cur / rated
				fHeat += (ratio*ratio - 1.0) * heatGain * dt
			} else {
				fHeat -= 30.0 * dt
			}
			if fHeat < 0 {
				fHeat = 0
			}
			if fHeat >= 100 {
				fHeat = 100
				ps.Tripped[c.ID] = true
				changed = true
			}
			ps.FuseHeat[c.ID] = fHeat
		}
	}

	// Update thermal relay virtualHeat (I^2 heating when I > In, cooling otherwise)
	for _, c := range p.Components {
		if c.Type != "thermal_relay" {
			continue
		}
		inRated := propFloat(c, "nominalCurrent", 4.5)
		cur := maxPinRootCurrent(topo.PinRoots[c.ID], rootCurrent)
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

func maxPinRootCurrent(pinRoots []int, rootCurrent map[int]float64) float64 {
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

func propStr(c models.Component, key string, fallback string) string {
	if c.Props != nil {
		if v, ok := c.Props[key]; ok {
			if s, ok := v.(string); ok && s != "" {
				return s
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
