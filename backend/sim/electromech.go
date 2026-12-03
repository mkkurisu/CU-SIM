package sim

import "github.com/mkkurisu/cu-sim/backend/models"

// ElectroState maintains coil energization and TON/TOF timer states by label.
type ElectroState struct {
	EnergizedCoils map[string]bool
	Timers         map[string]*TimerEntry
}

// ElectroStepResult contains the computed topology, contact states, motor spin, and timers.
type ElectroStepResult struct {
	Topology        TopologyResult
	ComponentStates map[string]bool
	MotorDirections map[string]int
	TimerProgress   map[string]float64
}

// NewElectroState creates an initialized electromechanical simulation state.
func NewElectroState() *ElectroState {
	e := &ElectroState{}
	e.Reset()
	return e
}

// Reset clears all energized coils and TON/TOF timers.
func (e *ElectroState) Reset() {
	e.EnergizedCoils = make(map[string]bool)
	e.Timers = make(map[string]*TimerEntry)
}

func (e *ElectroState) isLabelActive(label string) bool {
	if e.EnergizedCoils[label] {
		return true
	}
	if t := e.Timers[label]; t != nil {
		return t.Active
	}
	return false
}

// Step evaluates contacts, coil energization, TON/TOF timers, and 3-phase motor directions.
func (e *ElectroState) Step(
	p models.Project,
	inputs map[string]bool,
	dt float64,
	activeSim bool,
) ElectroStepResult {
	if !activeSim {
		closed := e.buildClosedMap(p, inputs, false)
		topo := AnalyzeTopologyWithContacts(p, closed)
		return ElectroStepResult{
			Topology:        topo,
			ComponentStates: copyBoolMap(inputs),
			MotorDirections: map[string]int{},
			TimerProgress:   map[string]float64{},
		}
	}

	var topo TopologyResult
	nextTimers := make(map[string]bool)
	for iter := 0; iter < 8; iter++ {
		closed := e.buildClosedMap(p, inputs, true)
		topo = AnalyzeTopologyWithContacts(p, closed)
		if topo.ShortCircuit != nil && topo.ShortCircuit.Active {
			return ElectroStepResult{
				Topology:        topo,
				ComponentStates: e.buildComponentStates(p, inputs),
				MotorDirections: map[string]int{},
				TimerProgress:   e.buildTimerProgress(p),
			}
		}

		nextCoils := make(map[string]bool)
		nextTimers = make(map[string]bool)
		for _, c := range p.Components {
			if c.Type != "contactor_coil" && c.Type != "timer_coil" && c.Type != "timer_tof_coil" {
				continue
			}
			if isTwoPinPowered(topo.PinNetTags[c.ID]) {
				if c.Type == "contactor_coil" {
					nextCoils[c.Label] = true
				} else {
					nextTimers[c.Label] = true
				}
			}
		}

		changed := !boolMapsEqual(e.EnergizedCoils, nextCoils) || advanceTimerEntries(p, e.Timers, nextTimers, 0)
		e.EnergizedCoils = nextCoils
		if !changed {
			break
		}
	}

	if dt > 0 {
		if advanceTimerEntries(p, e.Timers, nextTimers, dt) {
			closed := e.buildClosedMap(p, inputs, true)
			topo = AnalyzeTopologyWithContacts(p, closed)
		}
	}

	return ElectroStepResult{
		Topology:        topo,
		ComponentStates: e.buildComponentStates(p, inputs),
		MotorDirections: computeMotorDirections(p, topo),
		TimerProgress:   e.buildTimerProgress(p),
	}
}

func (e *ElectroState) buildClosedMap(
	p models.Project,
	inputs map[string]bool,
	activeSim bool,
) map[string]bool {
	closed := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		switch c.Type {
		case "push_button":
			closed[c.ID] = activeSim && inputs[c.ID]
		case "push_button_nc":
			closed[c.ID] = !(activeSim && inputs[c.ID])
		case "contact_no", "contact_3no", "timer_contact_no":
			closed[c.ID] = activeSim && e.isLabelActive(c.Label)
		case "contact_nc", "contact_3nc", "timer_contact_nc":
			closed[c.ID] = !(activeSim && e.isLabelActive(c.Label))
		}
	}
	return closed
}

func (e *ElectroState) buildComponentStates(p models.Project, inputs map[string]bool) map[string]bool {
	states := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		switch c.Type {
		case "push_button", "push_button_nc":
			states[c.ID] = inputs[c.ID]
		case "contactor_coil":
			states[c.ID] = e.EnergizedCoils[c.Label]
		case "timer_coil", "timer_tof_coil":
			if t := e.Timers[c.Label]; t != nil {
				states[c.ID] = t.Powered || t.Active
			}
		case "contact_no", "contact_nc", "contact_3no", "contact_3nc", "timer_contact_no", "timer_contact_nc":
			states[c.ID] = e.isLabelActive(c.Label)
		}
	}
	return states
}

func (e *ElectroState) buildTimerProgress(p models.Project) map[string]float64 {
	progress := make(map[string]float64)
	for _, c := range p.Components {
		if c.Type == "timer_coil" || c.Type == "timer_tof_coil" {
			if t := e.Timers[c.Label]; t != nil {
				progress[c.ID] = t.Elapsed
			}
		}
	}
	return progress
}

func isTwoPinPowered(pinTags []map[string]bool) bool {
	if len(pinTags) < 2 {
		return false
	}
	t0, t1 := singleTag(pinTags[0]), singleTag(pinTags[1])
	if t0 == "" || t1 == "" || t0 == t1 {
		return false
	}
	return isPhaseTag(t0) || isPhaseTag(t1)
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

func isPhaseTag(tag string) bool {
	return tag == "L1" || tag == "L2" || tag == "L3"
}

func getDelaySeconds(c models.Component) float64 {
	if v, ok := c.Props["delaySec"]; ok {
		if f, ok := v.(float64); ok && f > 0 {
			return f
		}
	}
	return 3.0
}

func computeMotorDirections(p models.Project, topo TopologyResult) map[string]int {
	dirs := make(map[string]int)
	for _, c := range p.Components {
		if c.Type != "motor_3ph" {
			continue
		}
		pinTags := topo.PinNetTags[c.ID]
		if len(pinTags) < 3 {
			dirs[c.ID] = 0
			continue
		}
		p0, p1, p2 := singleTag(pinTags[0]), singleTag(pinTags[1]), singleTag(pinTags[2])
		switch p0 + "-" + p1 + "-" + p2 {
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
