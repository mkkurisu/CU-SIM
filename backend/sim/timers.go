package sim

import "github.com/mkkurisu/cu-sim/backend/models"

// TimerEntry tracks ON-delay (TON) or OFF-delay (TOF) state per coil label.
type TimerEntry struct {
	Kind       string // "TON" or "TOF"
	Powered    bool
	WasPowered bool
	Elapsed    float64
	Active     bool
}

func advanceTimerEntries(
	p models.Project,
	timers map[string]*TimerEntry,
	poweredMap map[string]bool,
	dt float64,
) bool {
	changed := false
	seen := make(map[string]bool)

	for _, c := range p.Components {
		if c.Type != "timer_coil" && c.Type != "timer_tof_coil" {
			continue
		}
		kind := "TON"
		if c.Type == "timer_tof_coil" {
			kind = "TOF"
		}
		tag := componentMatchTag(c)
		seen[tag] = true
		entry := timers[tag]
		if entry == nil || entry.Kind != kind {
			entry = &TimerEntry{Kind: kind}
			timers[tag] = entry
		}

		delay := getDelaySeconds(c)
		powered := poweredMap[tag]
		entry.Powered = powered
		prevActive := entry.Active

		if kind == "TON" {
			if powered {
				entry.Elapsed += dt
				if entry.Elapsed > delay {
					entry.Elapsed = delay
				}
				entry.Active = entry.Elapsed >= delay
			} else {
				entry.Elapsed = 0
				entry.Active = false
			}
		} else {
			if powered {
				entry.Active = true
				entry.WasPowered = true
				entry.Elapsed = 0
			} else if entry.WasPowered {
				entry.Elapsed += dt
				if entry.Elapsed >= delay {
					entry.Active = false
					entry.WasPowered = false
					entry.Elapsed = 0
				} else {
					entry.Active = true
				}
			} else {
				entry.Active = false
				entry.Elapsed = 0
			}
		}

		if entry.Active != prevActive {
			changed = true
		}
	}

	for lbl := range timers {
		if !seen[lbl] {
			delete(timers, lbl)
		}
	}
	return changed
}

func poweredTimerMap(p models.Project, topo TopologyResult) map[string]bool {
	nextTimers := make(map[string]bool)
	for _, c := range p.Components {
		if (c.Type == "timer_coil" || c.Type == "timer_tof_coil") && isTwoPinPowered(topo.PinNetTags[c.ID]) {
			nextTimers[componentMatchTag(c)] = true
		}
	}
	return nextTimers
}

func buildTimerProgress(p models.Project, timers map[string]*TimerEntry) map[string]float64 {
	progress := make(map[string]float64)
	for _, c := range p.Components {
		if c.Type == "timer_coil" || c.Type == "timer_tof_coil" {
			if t := timers[componentMatchTag(c)]; t != nil {
				progress[c.ID] = t.Elapsed
			}
		}
	}
	return progress
}
