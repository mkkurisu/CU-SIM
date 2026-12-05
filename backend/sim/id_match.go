package sim

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

var knownIDPrefixes = map[string]bool{
	"coil": true, "tmr": true, "cont": true, "but": true, "prot": true,
	"eng": true, "meas": true, "src": true, "act": true, "pas": true,
	"res": true, "cap": true, "ind": true, "dio": true, "led": true,
	"sw": true, "gnd": true, "txt": true, "cmp": true,
}

// ExtractIDPrefix returns the standardized English category prefix for a component ID or type.
func ExtractIDPrefix(id, compType string) string {
	if idx := strings.IndexByte(id, '_'); idx > 0 {
		cand := strings.ToLower(id[:idx])
		if knownIDPrefixes[cand] {
			return cand
		}
	}
	switch compType {
	case "contactor_coil":
		return "coil"
	case "timer_coil", "timer_tof_coil":
		return "tmr"
	case "contact_no", "contact_nc", "contact_3no", "contact_3nc", "timer_contact_no", "timer_contact_nc":
		return "cont"
	case "push_button", "push_button_nc", "emergency_stop", "jog_4pin", "jog_3pin", "limit_switch", "cam_switch":
		return "but"
	case "fuse", "fuse_3ph", "thermal_relay":
		return "prot"
	case "motor_3ph", "motor_3ph_6pin":
		return "eng"
	case "ammeter", "voltmeter":
		return "meas"
	case "src_l1", "src_l2", "src_l3", "src_n", "src_3ph", "ground_pe", "dc_source", "ac_source":
		return "src"
	case "gnd":
		return "gnd"
	case "signal_lamp", "buzzer":
		return "act"
	case "resistor":
		return "res"
	case "capacitor":
		return "cap"
	case "inductor":
		return "ind"
	case "diode":
		return "dio"
	case "led":
		return "led"
	case "switch_spst":
		return "sw"
	case "text_note":
		return "txt"
	default:
		return "cmp"
	}
}

func extractTagFromToken(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if idx := strings.IndexByte(s, '_'); idx > 0 {
		head := strings.ToLower(s[:idx])
		if knownIDPrefixes[head] {
			s = s[idx+1:]
		}
	}
	if last := strings.LastIndexByte(s, '_'); last > 0 {
		tail := s[last+1:]
		if _, err := strconv.Atoi(tail); err == nil {
			s = s[:last]
		}
	}
	return strings.ToUpper(strings.TrimSpace(s))
}

func componentMatchTag(c models.Component) string {
	if strings.TrimSpace(c.Label) != "" {
		return extractTagFromToken(c.Label)
	}
	return extractTagFromToken(c.ID)
}

// NextCopyLabelForPrefix computes the next unique numbered label looking only at same-prefix components.
func NextCopyLabelForPrefix(baseLabel, compType string, existing []models.Component) string {
	targetPrefix := ExtractIDPrefix("", compType)
	used := make(map[string]bool)
	for _, c := range existing {
		if ExtractIDPrefix(c.ID, c.Type) != targetPrefix {
			continue
		}
		if tag := componentMatchTag(c); tag != "" {
			used[tag] = true
		}
	}
	trimmed := strings.ToUpper(strings.TrimSpace(baseLabel))
	i := len(trimmed)
	for i > 0 && trimmed[i-1] >= '0' && trimmed[i-1] <= '9' {
		i--
	}
	stem := trimmed[:i]
	if stem == "" {
		stem = "X"
	}
	num := 2
	if i < len(trimmed) {
		if parsed, err := strconv.Atoi(trimmed[i:]); err == nil {
			num = parsed + 1
		}
	}
	for used[fmt.Sprintf("%s%d", stem, num)] {
		num++
	}
	return fmt.Sprintf("%s%d", stem, num)
}

// PruneMissing drops stale simulation entries for deleted components while preserving active motor speeds and heat.
func (e *ElectroState) PruneMissing(p models.Project) {
	present := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		present[c.ID] = true
	}
	for id := range e.Motors.Motors {
		if !present[id] {
			delete(e.Motors.Motors, id)
		}
	}
	for id := range e.Protection.ThermalHeat {
		if !present[id] {
			delete(e.Protection.ThermalHeat, id)
		}
	}
	for id := range e.Protection.FuseHeat {
		if !present[id] {
			delete(e.Protection.FuseHeat, id)
		}
	}
	for id := range e.Protection.Tripped {
		if !present[id] {
			delete(e.Protection.Tripped, id)
		}
	}
	for id := range e.SwitchPositions {
		if !present[id] {
			delete(e.SwitchPositions, id)
		}
	}
	trippedLabels := make(map[string]bool)
	for _, c := range p.Components {
		if c.Type == "thermal_relay" && e.Protection.Tripped[c.ID] {
			if tag := componentMatchTag(c); tag != "" {
				trippedLabels[tag] = true
			}
		}
	}
	e.Protection.TrippedLabels = trippedLabels
}

func pruneMissingBoolMaps(p models.Project, maps ...map[string]bool) {
	present := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		present[c.ID] = true
	}
	for _, m := range maps {
		for id := range m {
			if !present[id] {
				delete(m, id)
			}
		}
	}
}
