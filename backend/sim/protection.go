package sim

import (
	"fmt"
	"math"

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
	branchCur BranchCurrentResult,
	dt float64,
) bool {
	changed := false

	// Check single & 3-pole fuses (IEC/EN 60898-1 curves B/L vs C/G and Icn limit) using branch currents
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

		cur := maxSliceFloat(branchCur.PoleCurrents[c.ID])
		magMult := 3.2
		isSlowCurve := curve == "C" || curve == "G"
		if isSlowCurve {
			magMult = 8.2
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
				if isSlowCurve {
					// Tolerates brief motor inrush (even 6.5s high-kW ramp) while tripping reliably on sustained >1.13x In overload.
					excess := ratio - 1.13
					rate := 5.0 + 7.0*math.Sqrt(excess)
					if rate > 14.0 {
						rate = 14.0
					}
					fHeat += rate * dt
				} else {
					fHeat += (ratio*ratio - 1.0) * 20.0 * dt
				}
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

	// Update thermal relay virtualHeat calibrated to IEC 60947-4-1 Trip Class 10 and kW-scaled ramps.
	for _, c := range p.Components {
		if c.Type != "thermal_relay" {
			continue
		}
		inRated := propFloat(c, "nominalCurrent", 4.5)
		poleCurs := branchCur.PoleCurrents[c.ID]
		cur := maxSliceFloat(poleCurs)
		phaseLoss := hasThermalPhaseLoss(poleCurs)
		heat := ps.ThermalHeat[c.ID]

		if dt > 0 && !ps.Tripped[c.ID] {
			if cur > inRated*1.05 {
				ratio := cur / inRated
				rate := 2.2*(ratio-1.05) + 0.18*(ratio*ratio-1.1025)
				if phaseLoss {
					rate *= 3.5
				}
				heat += rate * dt
			} else {
				heat -= 8.0 * dt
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
