package sim

import "github.com/mkkurisu/cu-sim/backend/models"

// ElectroState maintains coil, timer, motor, protection, and scenario trigger states.
type ElectroState struct {
	EnergizedCoils          map[string]bool
	Timers                  map[string]*TimerEntry
	Motors                  *MotorEngine
	Protection              *ProtectionState
	SwitchPositions         map[string]int
	ScenarioTriggeredLabels map[string]bool
	LoadOverrides           map[string]float64
}

// ElectroStepResult contains computed topology, states, motor spin/current, timers, heat, and flow.
type ElectroStepResult struct {
	Topology            TopologyResult
	ComponentStates     map[string]bool
	MotorDirections     map[string]int
	MotorLastDirections map[string]int
	MotorSpeeds         map[string]float64
	MotorCurrents       map[string]float64
	MotorModes          map[string]string
	TimerProgress       map[string]float64
	ThermalHeat         map[string]float64
	TrippedDevices      map[string]bool
	ActiveWires         map[string]int
	ActiveCompPaths     map[string][]int
	WireCurrents        map[string]float64
	WireVoltages        map[string]float64
	MeterValues         map[string]float64
	SwitchPositions     map[string]int
}

// NewElectroState creates an initialized electromechanical simulation state.
func NewElectroState() *ElectroState {
	e := &ElectroState{Motors: NewMotorEngine(), Protection: NewProtectionState()}
	e.Reset()
	return e
}

// Reset clears all energized coils, timers, motors, and protection trips.
func (e *ElectroState) Reset() {
	e.EnergizedCoils = make(map[string]bool)
	e.Timers = make(map[string]*TimerEntry)
	e.SwitchPositions = make(map[string]int)
	e.ScenarioTriggeredLabels = make(map[string]bool)
	e.LoadOverrides = make(map[string]float64)
	e.Motors.Reset()
	e.Protection.Reset()
}

func (e *ElectroState) isLabelActive(label string) bool {
	tag := extractTagFromToken(label)
	if e.EnergizedCoils[tag] || e.Protection.TrippedLabels[tag] || e.ScenarioTriggeredLabels[tag] {
		return true
	}
	if t := e.Timers[tag]; t != nil {
		return t.Active
	}
	return false
}

// Step evaluates contacts, coils, TON/TOF timers, motors, and protection trips.
func (e *ElectroState) Step(
	p models.Project,
	inputs map[string]bool,
	dt float64,
	activeSim bool,
) ElectroStepResult {
	if !activeSim {
		closed := e.buildClosedPairs(p, inputs, false)
		topo := AnalyzeTopologyWithContacts(p, closed)
		return ElectroStepResult{
			Topology:            topo,
			ComponentStates:     copyBoolMap(inputs),
			MotorDirections:     map[string]int{},
			MotorLastDirections: map[string]int{},
			MotorSpeeds:         map[string]float64{},
			MotorCurrents:       map[string]float64{},
			MotorModes:          map[string]string{},
			TimerProgress:       map[string]float64{},
			ThermalHeat:         map[string]float64{},
			TrippedDevices:      map[string]bool{}, ActiveWires: map[string]int{}, ActiveCompPaths: map[string][]int{},
			WireCurrents: map[string]float64{}, WireVoltages: computeWireVoltages(p, topo),
			MeterValues: map[string]float64{}, SwitchPositions: map[string]int{},
		}
	}

	topo, closed, shorted := e.solveCoilsAndTopology(p, inputs)
	if shorted {
		return e.buildResult(p, inputs, topo, nil, BranchCurrentResult{}, map[string]int{}, map[string]int{}, map[string]float64{}, map[string]float64{}, map[string]string{})
	}

	needReEval := false
	if dt > 0 && advanceTimerEntries(p, e.Timers, poweredTimerMap(p, topo), dt) {
		needReEval = true
	}

	mDirs, mLastDirs, mSpeeds, mCurrents, mModes := e.Motors.Step(p, topo, dt, true, e.LoadOverrides)
	branchCur := ComputeBranchCurrents(p, topo, closed, mCurrents, mModes)
	if e.Protection.evaluate(p, topo, branchCur, dt, e.LoadOverrides) {
		needReEval = true
	}
	if needReEval {
		topo, closed, shorted = e.solveCoilsAndTopology(p, inputs)
		if !shorted {
			mDirs, mLastDirs, mSpeeds, mCurrents, mModes = e.Motors.Step(p, topo, 0, true, e.LoadOverrides)
			branchCur = ComputeBranchCurrents(p, topo, closed, mCurrents, mModes)
		} else {
			branchCur = BranchCurrentResult{}
		}
	}
	if e.Protection.CriticalFault != "" {
		topo.ShortCircuit = &models.ShortCircuitInfo{Active: true, Message: e.Protection.CriticalFault}
	}

	return e.buildResult(p, inputs, topo, closed, branchCur, mDirs, mLastDirs, mSpeeds, mCurrents, mModes)
}

func (e *ElectroState) solveCoilsAndTopology(
	p models.Project,
	inputs map[string]bool,
) (TopologyResult, map[string][][2]int, bool) {
	var topo TopologyResult
	var closed map[string][][2]int
	for iter := 0; iter < 8; iter++ {
		closed = e.buildClosedPairs(p, inputs, true)
		topo = AnalyzeTopologyWithContacts(p, closed)
		detectMotor6PinFaults(p, &topo)
		if topo.ShortCircuit != nil && topo.ShortCircuit.Active {
			if e.Protection.evaluate(p, topo, BranchCurrentResult{}, 0, e.LoadOverrides) {
				closed = e.buildClosedPairs(p, inputs, true)
				topo = AnalyzeTopologyWithContacts(p, closed)
				detectMotor6PinFaults(p, &topo)
				if e.Protection.CriticalFault != "" {
					topo.ShortCircuit = &models.ShortCircuitInfo{Active: true, Message: e.Protection.CriticalFault}
					return topo, closed, true
				}
			}
			if topo.ShortCircuit != nil && topo.ShortCircuit.Active {
				return topo, closed, true
			}
		}

		nextCoils := make(map[string]bool)
		nextTimers := make(map[string]bool)
		for _, c := range p.Components {
			if c.Type != "contactor_coil" && c.Type != "timer_coil" && c.Type != "timer_tof_coil" {
				continue
			}
			if isTwoPinPowered(topo.PinNetTags[c.ID]) {
				tag := componentMatchTag(c)
				if c.Type == "contactor_coil" {
					nextCoils[tag] = true
				} else {
					nextTimers[tag] = true
				}
			}
		}

		changed := !boolMapsEqual(e.EnergizedCoils, nextCoils) || advanceTimerEntries(p, e.Timers, nextTimers, 0)
		e.EnergizedCoils = nextCoils
		if !changed {
			break
		}
	}
	return topo, closed, false
}

func (e *ElectroState) buildResult(
	p models.Project,
	inputs map[string]bool,
	topo TopologyResult,
	closed map[string][][2]int,
	branchCur BranchCurrentResult,
	mDirs, mLastDirs map[string]int,
	mSpeeds, mCurrents map[string]float64,
	mModes map[string]string,
) ElectroStepResult {
	return ElectroStepResult{
		Topology:            topo,
		ComponentStates:     e.buildComponentStates(p, inputs, topo),
		MotorDirections:     mDirs,
		MotorLastDirections: mLastDirs,
		MotorSpeeds:         mSpeeds,
		MotorCurrents:       mCurrents,
		MotorModes:          mModes,
		TimerProgress:       buildTimerProgress(p, e.Timers),
		ThermalHeat:         e.Protection.ThermalHeatPercent(),
		TrippedDevices:      copyBoolMap(e.Protection.Tripped),
		ActiveWires:         computeActiveWires(p, topo),
		ActiveCompPaths:     computeActiveCompPaths(p, topo, closed, branchCur, mCurrents),
		WireCurrents:        copyFloatMap(branchCur.WireCurrents),
		WireVoltages:        computeWireVoltages(p, topo),
		MeterValues:         computeMeterReadings(p, topo, branchCur),
		SwitchPositions:     copyMap(e.SwitchPositions),
	}
}

func (e *ElectroState) buildClosedPairs(p models.Project, inputs map[string]bool, activeSim bool) map[string][][2]int {
	closed := make(map[string][][2]int, len(p.Components))
	for _, c := range p.Components {
		switch c.Type {
		case "push_button":
			if activeSim && (inputs[c.ID] || e.ScenarioTriggeredLabels[componentMatchTag(c)]) {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "push_button_nc", "emergency_stop":
			if !(activeSim && (inputs[c.ID] || e.ScenarioTriggeredLabels[componentMatchTag(c)])) {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "cam_switch":
			if activeSim {
				if pairs := camSwitchClosedPairs(c, e.SwitchPositions[c.ID]); len(pairs) > 0 {
					closed[c.ID] = pairs
				}
			}
		case "ammeter":
			closed[c.ID] = [][2]int{{0, 1}}
		case "jog_4pin":
			if activeSim && inputs[c.ID] {
				closed[c.ID] = [][2]int{{2, 3}}
			} else {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "jog_3pin", "limit_switch":
			act := inputs[c.ID]
			if c.Type == "limit_switch" && propStr(c, "actuationMode", "momentary") != "latching" {
				act = act || e.ScenarioTriggeredLabels[componentMatchTag(c)]
			}
			if activeSim && act {
				closed[c.ID] = [][2]int{{0, 2}}
			} else {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "contact_no", "timer_contact_no":
			if activeSim && e.isLabelActive(c.Label) {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "contact_nc", "timer_contact_nc":
			if !(activeSim && e.isLabelActive(c.Label)) {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "contact_3no":
			if activeSim && e.isLabelActive(c.Label) {
				closed[c.ID] = [][2]int{{0, 1}, {2, 3}, {4, 5}}
			}
		case "contact_3nc":
			if !(activeSim && e.isLabelActive(c.Label)) {
				closed[c.ID] = [][2]int{{0, 1}, {2, 3}, {4, 5}}
			}
		case "fuse":
			if !e.Protection.Tripped[c.ID] {
				closed[c.ID] = [][2]int{{0, 1}}
			}
		case "fuse_3ph":
			if !e.Protection.Tripped[c.ID] {
				closed[c.ID] = [][2]int{{0, 1}, {2, 3}, {4, 5}}
			}
		case "thermal_relay":
			// Real thermal overload relays never break the 3-phase main power path; only 95-96 / 97-98 control contacts trip.
			closed[c.ID] = [][2]int{{0, 1}, {2, 3}, {4, 5}}
		}
	}
	return closed
}

func (e *ElectroState) buildComponentStates(p models.Project, inputs map[string]bool, topo TopologyResult) map[string]bool {
	states := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		switch c.Type {
		case "push_button", "push_button_nc", "emergency_stop", "jog_4pin", "jog_3pin":
			states[c.ID] = inputs[c.ID]
		case "limit_switch":
			if propStr(c, "actuationMode", "momentary") == "latching" {
				states[c.ID] = inputs[c.ID]
			} else {
				states[c.ID] = inputs[c.ID] || e.ScenarioTriggeredLabels[componentMatchTag(c)]
			}
		case "contactor_coil":
			states[c.ID] = e.EnergizedCoils[componentMatchTag(c)]
		case "timer_coil", "timer_tof_coil":
			if t := e.Timers[componentMatchTag(c)]; t != nil {
				states[c.ID] = t.Powered || t.Active
			}
		case "contact_no", "contact_nc", "contact_3no", "contact_3nc", "timer_contact_no", "timer_contact_nc":
			states[c.ID] = e.isLabelActive(c.Label)
		case "signal_lamp", "buzzer":
			states[c.ID] = isTwoPinPowered(topo.PinNetTags[c.ID])
		}
	}
	return states
}
