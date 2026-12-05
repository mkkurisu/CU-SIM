package sim

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// ProtectionState tracks normalized fuse heat/trips (0..1) and thermal relay heat (0..1).
type ProtectionState struct {
	ThermalHeat   map[string]float64 // thermal relay ID -> 0..1 heat ratio
	FuseHeat      map[string]float64 // fuse / fuse_3ph ID -> 0..1 heat ratio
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
			delete(ps.TrippedLabels, componentMatchTag(c))
		}
	}
}

// ThermalHeatPercent returns 0..100 heat percentages for frontend gauge rendering.
func (ps *ProtectionState) ThermalHeatPercent() map[string]float64 {
	out := make(map[string]float64, len(ps.ThermalHeat))
	for id, v := range ps.ThermalHeat {
		out[id] = math.Min(100.0, math.Max(0.0, v*100.0))
	}
	return out
}

func (ps *ProtectionState) evaluate(
	p models.Project,
	topo TopologyResult,
	branchCur BranchCurrentResult,
	dt float64,
	loadOverrides map[string]float64,
) bool {
	changed := false
	maxJamOverload := 0.0
	for _, v := range loadOverrides {
		if v > 1.0 && (v-1.0) > maxJamOverload {
			maxJamOverload = v - 1.0
		}
	}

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
			ps.FuseHeat[c.ID] = 1.0
			if faultKa > icnKa {
				ps.CriticalFault = fmt.Sprintf(
					"KRİTİK KISA DEVRE! Kısa devre akımı (%.1f kA) sigorta kesme kapasitesini (Icn = %.1f kA) aştı!",
					faultKa, icnKa,
				)
			}
			changed = true
			continue
		}

		cur := maxSliceFloat(branchCur.PoleCurrents[c.ID])
		k := cur / rated
		isSlowCurve := curve == "C" || curve == "G"

		// Instant magnetic trip region: B/L >= 3.0x In, C/G >= 10.0x In (<= 0.01s)
		magThresh := 3.0
		if isSlowCurve {
			magThresh = 10.0
		}
		if k >= magThresh {
			ps.Tripped[c.ID] = true
			ps.FuseHeat[c.ID] = 1.0
			changed = true
			continue
		}

		if dt > 0 {
			fHeat := ps.FuseHeat[c.ID]
			if k > 1.13 {
				var tTrip float64
				if isSlowCurve && k >= 5.0 {
					// Transition region (5.0 <= k < 10.0): 0.8s down to 0.1s
					tTrip = 0.8 - 0.7*((k-5.0)/5.0)
				} else {
					constK := 14.0
					if isSlowCurve {
						constK = 22.0
					}
					tTrip = constK / (k*k - 1.13*1.13)
				}
				fHeat += dt / tTrip
			} else {
				fHeat -= 0.15 * dt
			}
			if fHeat < 0 {
				fHeat = 0
			}
			if fHeat >= 1.0 {
				fHeat = 1.0
				ps.Tripped[c.ID] = true
				changed = true
			}
			ps.FuseHeat[c.ID] = fHeat
		}
	}

	// Update thermal relay normalized heat calibrated to IEC 60947-4-1 Trip Classes (10A, 10, 20, 30)
	for _, c := range p.Components {
		if c.Type != "thermal_relay" {
			continue
		}
		inRated := propFloat(c, "nominalCurrent", 4.8)
		tau := thermalTripTau(propStr(c, "tripClass", "10A"))
		poleCurs := branchCur.PoleCurrents[c.ID]
		cur := maxSliceFloat(poleCurs)
		phaseLoss := hasThermalPhaseLoss(poleCurs)
		heat := ps.ThermalHeat[c.ID]

		if dt > 0 && !ps.Tripped[c.ID] {
			k := cur / inRated
			if k > 1.05 {
				delta := dt * (k*k - 1.05*1.05) / tau
				if phaseLoss {
					delta *= 3.0
				}
				if maxJamOverload > 0 {
					delta *= 1.0 + 5.0*maxJamOverload
				}
				heat += delta
			} else {
				heat -= 0.08 * dt
			}
			if heat < 0 {
				heat = 0
			}
			if heat >= 1.0 {
				heat = 1.0
				ps.Tripped[c.ID] = true
				ps.TrippedLabels[componentMatchTag(c)] = true
				changed = true
			}
			ps.ThermalHeat[c.ID] = heat
		}
	}
	return changed
}

func thermalTripTau(tripClass string) float64 {
	switch tripClass {
	case "10":
		return 406.0
	case "20":
		return 761.0
	case "30":
		return 1218.0
	default: // "10A"
		return 305.0
	}
}

func hasThermalPhaseLoss(poleCurs []float64) bool {
	if len(poleCurs) < 3 {
		return false
	}
	activePoles := 0
	for i := 0; i < 3; i++ {
		if poleCurs[i] > 0.05 {
			activePoles++
		}
	}
	return activePoles > 0 && activePoles < 3
}

func maxSliceFloat(vals []float64) float64 {
	m := 0.0
	for _, v := range vals {
		if v > m {
			m = v
		}
	}
	return m
}
