package sim

import (
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// ScenarioEngine computes Virtual Plant physical state, faults, and auto-triggered labels in Go.
type ScenarioEngine struct {
	cfg            models.ScenarioConfig
	position       float64
	pressPos       float64
	level          float64
	velocity       float64
	motor1Dir      int
	motor1Speed    float64
	motor2Dir      int
	motor2Speed    float64
	motor3Dir      int
	motor3Speed    float64
	obstacleActive bool
	drainRate      float64
	lampOn         bool
	buzzerOn       bool
	faultActive    bool
	faultKind      string
	faultMessage   string
	jamElapsed     float64
	jamLoadRatio   float64
	jamMotorLabel  string
	activeSensors  map[string]bool
	triggered      map[string]bool
}

// NewScenarioEngine initializes a disabled scenario engine with default elevator bindings.
func NewScenarioEngine() *ScenarioEngine {
	s := &ScenarioEngine{
		cfg: models.ScenarioConfig{
			Type:     "elevator",
			Enabled:  false,
			Bindings: defaultBindings("elevator"),
		},
		drainRate: 0.25,
	}
	s.ResetState()
	return s
}

func defaultBindings(scType string) map[string]string {
	switch scType {
	case "elevator":
		return map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "ls3": "LS3"}
	case "conveyor":
		return map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "motor2": "MO2", "ls3": "LS3"}
	case "gate":
		return map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "ph1": "PH1", "lamp": "H1", "buzzer": "BZ1"}
	case "water_tank":
		return map[string]string{"motor1": "MO1", "motor2": "MO2", "motor3": "MO3", "ls1": "LS1", "ls2": "LS2"}
	default:
		return map[string]string{}
	}
}

// Configure sets scenario type, options, enabled flag, and label bindings.
func (s *ScenarioEngine) Configure(cfg models.ScenarioConfig) {
	scType := strings.TrimSpace(cfg.Type)
	if scType == "" {
		scType = "elevator"
	}
	typeChanged := scType != s.cfg.Type
	merged := defaultBindings(scType)
	for k, v := range cfg.Bindings {
		if trimmed := strings.TrimSpace(v); trimmed != "" {
			merged[k] = trimmed
		} else if _, ok := merged[k]; ok {
			merged[k] = ""
		}
	}
	s.cfg = models.ScenarioConfig{
		Type:         scType,
		Enabled:      cfg.Enabled,
		PressEnabled: cfg.PressEnabled,
		UseDrainPump: cfg.UseDrainPump,
		Bindings:     merged,
	}
	if typeChanged {
		s.ResetState()
	} else {
		if !s.cfg.PressEnabled {
			s.pressPos = 0
		}
		if !s.cfg.Enabled {
			s.clearJam()
			s.ClearFault()
		}
		s.recomputeSensors()
	}
}

// ResetState restores initial physical state for the active scenario while keeping bindings/options.
func (s *ScenarioEngine) ResetState() {
	s.velocity = 0
	s.pressPos = 0
	s.motor1Dir, s.motor1Speed = 0, 0
	s.motor2Dir, s.motor2Speed = 0, 0
	s.motor3Dir, s.motor3Speed = 0, 0
	s.obstacleActive = false
	s.lampOn, s.buzzerOn = false, false
	s.clearJam()
	s.ClearFault()
	switch s.cfg.Type {
	case "elevator":
		s.position = 0.05
		s.level = 0
	case "conveyor":
		s.position = 0.5
		s.level = 0
	case "gate":
		s.position = 0.02
		s.level = 0
	case "water_tank":
		s.position = 0
		s.level = 0.35
	default:
		s.position = 0
		s.level = 0
	}
	s.recomputeSensors()
}

// ClearFault clears any active scenario mechanical/overflow fault.
func (s *ScenarioEngine) ClearFault() {
	s.faultActive = false
	s.faultKind = ""
	s.faultMessage = ""
	s.clearJam()
}

// MotorLoadOverrides returns active mechanical jam overload ratios (>1.0) keyed by uppercase motor tag.
func (s *ScenarioEngine) MotorLoadOverrides() map[string]float64 {
	if !s.cfg.Enabled || s.jamLoadRatio <= 1.0 || s.jamMotorLabel == "" {
		return nil
	}
	return map[string]float64{extractTagFromToken(s.jamMotorLabel): s.jamLoadRatio}
}

// HasFault reports whether a scenario safety fault halted simulation.
func (s *ScenarioEngine) HasFault() bool {
	return s.cfg.Enabled && s.faultActive
}

// ApplyAction processes interactive scenario controls (reset box, obstacle toggle, drain slider).
func (s *ScenarioEngine) ApplyAction(action string, value float64) {
	switch action {
	case "reset_box":
		s.position = 0.5
		s.pressPos = 0
		s.velocity = 0
		s.ClearFault()
	case "set_obstacle":
		if s.cfg.Type == "gate" && s.position <= 0.02 {
			s.obstacleActive = false
		} else {
			s.obstacleActive = value > 0.5
		}
	case "toggle_obstacle":
		if s.cfg.Type == "gate" && s.position <= 0.02 {
			s.obstacleActive = false
		} else {
			s.obstacleActive = !s.obstacleActive
		}
	case "set_drain":
		s.drainRate = clamp01(value)
	}
	s.recomputeSensors()
}

// TriggeredLabels returns component labels currently triggered by Virtual Plant sensors.
func (s *ScenarioEngine) TriggeredLabels() map[string]bool {
	if !s.cfg.Enabled {
		return map[string]bool{}
	}
	return copyBoolMap(s.triggered)
}

// Step advances scenario physics over dt and returns true if any triggered sensor label changed.
func (s *ScenarioEngine) Step(p models.Project, stepRes ElectroStepResult, dt float64, activeSim bool) bool {
	if !s.cfg.Enabled {
		s.motor1Dir, s.motor1Speed = 0, 0
		s.motor2Dir, s.motor2Speed = 0, 0
		s.motor3Dir, s.motor3Speed = 0, 0
		s.velocity, s.lampOn, s.buzzerOn = 0, false, false
		s.clearJam()
		s.activeSensors = map[string]bool{}
		s.triggered = map[string]bool{}
		return false
	}

	prev := copyBoolMap(s.triggered)
	s.UpdateIndicators(p, stepRes)
	if s.faultActive {
		return false
	}

	if activeSim && dt > 0 {
		s.stepPhysics(p, stepRes, dt)
	}

	s.recomputeSensors()
	return !boolMapsEqual(prev, s.triggered)
}

// UpdateIndicators syncs motor readouts and lamp/buzzer indicators from the electrical solver.
func (s *ScenarioEngine) UpdateIndicators(p models.Project, stepRes ElectroStepResult) {
	switch s.cfg.Type {
	case "water_tank":
		_, s.motor1Dir, s.motor1Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor1"])
		_, s.motor2Dir, s.motor2Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor2"])
		_, s.motor3Dir, s.motor3Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor3"])
	case "conveyor":
		_, s.motor1Dir, s.motor1Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor"])
		_, s.motor2Dir, s.motor2Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor2"])
		s.motor3Dir, s.motor3Speed = 0, 0
	default:
		_, s.motor1Dir, s.motor1Speed = findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor"])
		s.motor2Dir, s.motor2Speed = 0, 0
		s.motor3Dir, s.motor3Speed = 0, 0
	}
	s.lampOn = isAnyByLabelOn(p, stepRes, s.cfg.Bindings["lamp"], "signal_lamp")
	s.buzzerOn = isAnyByLabelOn(p, stepRes, s.cfg.Bindings["buzzer"], "buzzer")
}

// Snapshot returns a thread-safe copy of the scenario state for frontend rendering.
func (s *ScenarioEngine) Snapshot() *models.ScenarioSnapshot {
	return &models.ScenarioSnapshot{
		Type:            s.cfg.Type,
		Enabled:         s.cfg.Enabled,
		PressEnabled:    s.cfg.PressEnabled,
		UseDrainPump:    s.cfg.UseDrainPump,
		Bindings:        copyMap(s.cfg.Bindings),
		Position:        round3(s.position),
		PressPos:        round3(s.pressPos),
		Level:           round3(s.level),
		Velocity:        round3(s.velocity),
		Motor1Dir:       s.motor1Dir,
		Motor1Speed:     round3(s.motor1Speed),
		Motor2Dir:       s.motor2Dir,
		Motor2Speed:     round3(s.motor2Speed),
		Motor3Dir:       s.motor3Dir,
		Motor3Speed:     round3(s.motor3Speed),
		ObstacleActive:  s.obstacleActive,
		DrainRate:       round3(s.drainRate),
		LampOn:          s.lampOn,
		BuzzerOn:        s.buzzerOn,
		FaultActive:     s.faultActive,
		FaultKind:       s.faultKind,
		FaultMessage:    s.faultMessage,
		JamLoadRatio:    round3(s.jamLoadRatio),
		ActiveSensors:   copyBoolMap(s.activeSensors),
		TriggeredLabels: copyBoolMap(s.triggered),
	}
}
