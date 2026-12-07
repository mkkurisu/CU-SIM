package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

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

func propFloatClamp(c models.Component, key string, fallback, minVal, maxVal float64) float64 {
	if c.Props != nil {
		if v, ok := c.Props[key]; ok {
			if f, ok := v.(float64); ok {
				if f < minVal {
					return minVal
				}
				if f > maxVal {
					return maxVal
				}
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

func propBool(c models.Component, key string, fallback bool) bool {
	if c.Props != nil {
		if v, ok := c.Props[key]; ok {
			if b, ok := v.(bool); ok {
				return b
			}
		}
	}
	return fallback
}

func computeLiveRoots(p models.Project, topo TopologyResult) map[int]bool {
	liveRoots := make(map[int]bool)
	for _, c := range p.Components {
		roots := topo.PinRoots[c.ID]
		switch c.Type {
		case "contactor_coil", "timer_coil", "timer_tof_coil", "signal_lamp", "buzzer", "resistor":
			if isTwoPinPowered(topo.PinNetTags[c.ID]) {
				for _, r := range roots {
					liveRoots[r] = true
				}
			}
		case "motor_3ph", "motor_3ph_6pin":
			cnt := 0
			for i := 0; i < len(topo.PinNetTags[c.ID]); i++ {
				if isPhaseTag(singleTag(topo.PinNetTags[c.ID][i])) {
					cnt++
				}
			}
			if cnt >= 2 {
				for _, r := range roots {
					liveRoots[r] = true
				}
			} else if c.Type == "motor_3ph_6pin" {
				for _, pair := range energizedWindings6Pin(topo.PinNetTags[c.ID]) {
					if pair[0] < len(roots) && pair[1] < len(roots) {
						liveRoots[roots[pair[0]]] = true
						liveRoots[roots[pair[1]]] = true
					}
				}
			}
		}
	}
	return liveRoots
}

func computeActiveWires(p models.Project, topo TopologyResult) map[string]int {
	liveRoots := computeLiveRoots(p, topo)
	active := make(map[string]int)
	for _, w := range p.Wires {
		if liveRoots[topo.WireRoots[w.ID]] {
			active[w.ID] = 1
		}
	}
	return active
}

func computeActiveCompPaths(
	p models.Project,
	topo TopologyResult,
	closed map[string][][2]int,
	branchCur BranchCurrentResult,
	motorCurrents map[string]float64,
) map[string][]int {
	liveRoots := computeLiveRoots(p, topo)
	paths := make(map[string][]int)
	for _, c := range p.Components {
		roots := topo.PinRoots[c.ID]
		tags := topo.PinNetTags[c.ID]
		switch c.Type {
		case "contactor_coil", "timer_coil", "timer_tof_coil", "signal_lamp", "buzzer", "resistor":
			if isTwoPinPowered(tags) && len(c.Pins) >= 2 {
				paths[c.ID] = []int{0, 1}
			}
		case "motor_3ph", "motor_3ph_6pin":
			if motorCurrents[c.ID] > 0 {
				var seq []int
				for j := range c.Pins {
					if j < len(tags) && len(tags[j]) > 0 {
						seq = append(seq, -1, j)
					}
				}
				if len(seq) > 0 {
					paths[c.ID] = seq
				}
			}
		case "src_l1", "src_l2", "src_l3", "src_n", "src_3ph", "ground_pe":
			var seq []int
			for j := range c.Pins {
				if j < len(roots) && liveRoots[roots[j]] {
					seq = append(seq, -1, j)
				}
			}
			if len(seq) > 0 {
				paths[c.ID] = seq
			}
		default:
			pairs := closed[c.ID]
			if len(pairs) == 0 {
				continue
			}
			poles := branchCur.PoleCurrents[c.ID]
			var seq []int
			for pi, pair := range pairs {
				hasCur := pi < len(poles) && poles[pi] > 0.001
				hasLiveRoot := pair[0] < len(roots) && liveRoots[roots[pair[0]]]
				if hasCur || hasLiveRoot {
					seq = append(seq, pair[0], pair[1])
				}
			}
			if len(seq) > 0 {
				paths[c.ID] = seq
			}
		}
	}
	return paths
}

func copyIntSliceMap(src map[string][]int) map[string][]int {
	dst := make(map[string][]int, len(src))
	for k, v := range src {
		cp := make([]int, len(v))
		copy(cp, v)
		dst[k] = cp
	}
	return dst
}

func copyStringSliceMap(src map[string][]string) map[string][]string {
	dst := make(map[string][]string, len(src))
	for k, v := range src {
		cp := make([]string, len(v))
		copy(cp, v)
		dst[k] = cp
	}
	return dst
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

func round3(v float64) float64 {
	return math.Round(v*1000.0) / 1000.0
}

func round6(v float64) float64 {
	return math.Round(v*1e6) / 1e6
}

func round7(v float64) float64 {
	return math.Round(v*1e7) / 1e7
}

func round8(v float64) float64 {
	return math.Round(v*1e8) / 1e8
}

func copyFloatMap(src map[string]float64) map[string]float64 {
	dst := make(map[string]float64, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func copyFloatMap3(src map[string]float64) map[string]float64 {
	dst := make(map[string]float64, len(src))
	for k, v := range src {
		dst[k] = round3(v)
	}
	return dst
}

func copyFloatMap8(src map[string]float64) map[string]float64 {
	dst := make(map[string]float64, len(src))
	for k, v := range src {
		dst[k] = round8(v)
	}
	return dst
}

func copyMap[V any](src map[string]V) map[string]V {
	dst := make(map[string]V, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func normalizeSpeed(speed float64) float64 {
	if speed <= 0.15 {
		return 0.1
	}
	if speed <= 1.5 {
		return 1.0
	}
	if speed <= 3.5 {
		return 2.0
	}
	return 5.0
}

func isPhaseTag(tag string) bool { return tag == "L1" || tag == "L2" || tag == "L3" }

func getDelaySeconds(c models.Component) float64 { return propFloat(c, "delaySec", 3.0) }
