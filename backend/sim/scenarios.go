package sim

import (
	"math"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// ScenarioEngine computes Virtual Plant physical state and auto-triggered circuit labels in Go.
type ScenarioEngine struct {
	cfg            models.ScenarioConfig
	position       float64
	level          float64
	velocity       float64
	motor1Dir      int
	motor1Speed    float64
	motor2Speed    float64
	obstacleActive bool
	drainRate      float64
	lampOn         bool
	buzzerOn       bool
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
		return map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2"}
	case "gate":
		return map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "ph1": "PH1", "lamp": "H1", "buzzer": "BZ1"}
	case "water_tank":
		return map[string]string{"motor1": "MO1", "motor2": "MO2", "ls1": "LS1", "ls2": "LS2"}
	default:
		return map[string]string{}
	}
}

// Configure sets the scenario type, enabled flag, and label bindings, resetting physics when type changes.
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
		Type:     scType,
		Enabled:  cfg.Enabled,
		Bindings: merged,
	}
	if typeChanged {
		s.ResetState()
	} else {
		s.recomputeSensors()
	}
}

// ResetState restores initial physical position/level for the active scenario while keeping bindings.
func (s *ScenarioEngine) ResetState() {
	s.velocity = 0
	s.motor1Dir = 0
	s.motor1Speed = 0
	s.motor2Speed = 0
	s.obstacleActive = false
	s.lampOn = false
	s.buzzerOn = false
	switch s.cfg.Type {
	case "conveyor":
		s.position = 0.5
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

// ApplyAction processes interactive scenario controls (reset box, obstacle toggle, drain slider).
func (s *ScenarioEngine) ApplyAction(action string, value float64) {
	switch action {
	case "reset_box":
		s.position = 0.5
		s.velocity = 0
	case "set_obstacle":
		s.obstacleActive = value > 0.5
	case "toggle_obstacle":
		s.obstacleActive = !s.obstacleActive
	case "set_drain":
		s.drainRate = clamp01(value)
	}
	s.recomputeSensors()
}

// TriggeredLabels returns the map of component labels currently triggered by Virtual Plant sensors.
func (s *ScenarioEngine) TriggeredLabels() map[string]bool {
	if !s.cfg.Enabled {
		return map[string]bool{}
	}
	return copyBoolMap(s.triggered)
}

// Step advances scenario physics over dt and returns true if any triggered sensor label changed.
func (s *ScenarioEngine) Step(p models.Project, stepRes ElectroStepResult, dt float64, activeSim bool) bool {
	if !s.cfg.Enabled {
		s.motor1Dir, s.motor1Speed, s.motor2Speed = 0, 0, 0
		s.velocity, s.lampOn, s.buzzerOn = 0, false, false
		s.activeSensors = map[string]bool{}
		s.triggered = map[string]bool{}
		return false
	}

	prev := copyBoolMap(s.triggered)
	s.UpdateIndicators(p, stepRes)

	if activeSim && dt > 0 {
		switch s.cfg.Type {
		case "elevator":
			dir, spd := findMotorByLabel(p, stepRes, s.cfg.Bindings["motor"])
			s.motor1Dir, s.motor1Speed = dir, spd
			s.velocity = float64(dir) * spd * 0.25
			s.position = clamp01(s.position + s.velocity*dt)
			if (s.position <= 0 && s.velocity < 0) || (s.position >= 1 && s.velocity > 0) {
				s.velocity = 0
			}
		case "conveyor":
			dir, spd := findMotorByLabel(p, stepRes, s.cfg.Bindings["motor"])
			s.motor1Dir, s.motor1Speed = dir, spd
			s.velocity = float64(dir) * spd * 0.28
			s.position = clamp01(s.position + s.velocity*dt)
			if (s.position <= 0 && s.velocity < 0) || (s.position >= 1 && s.velocity > 0) {
				s.velocity = 0
			}
		case "gate":
			dir, spd := findMotorByLabel(p, stepRes, s.cfg.Bindings["motor"])
			s.motor1Dir, s.motor1Speed = dir, spd
			s.velocity = float64(dir) * spd * 0.25
			s.position = clamp01(s.position + s.velocity*dt)
			if (s.position <= 0 && s.velocity < 0) || (s.position >= 1 && s.velocity > 0) {
				s.velocity = 0
			}
		case "water_tank":
			d1, sp1 := findMotorByLabel(p, stepRes, s.cfg.Bindings["motor1"])
			_, sp2 := findMotorByLabel(p, stepRes, s.cfg.Bindings["motor2"])
			s.motor1Dir, s.motor1Speed, s.motor2Speed = d1, sp1, sp2
			inflow := (sp1 + sp2) * 0.22
			outflow := s.drainRate * 0.16
			s.velocity = inflow - outflow
			s.level = clamp01(s.level + s.velocity*dt)
		}
	}

	s.recomputeSensors()
	return !boolMapsEqual(prev, s.triggered)
}

// UpdateIndicators syncs motor readouts and lamp/buzzer indicators from the electrical solver.
func (s *ScenarioEngine) UpdateIndicators(p models.Project, stepRes ElectroStepResult) {
	if s.cfg.Type == "water_tank" {
		s.motor1Dir, s.motor1Speed = findMotorByLabel(p, stepRes, s.cfg.Bindings["motor1"])
		_, s.motor2Speed = findMotorByLabel(p, stepRes, s.cfg.Bindings["motor2"])
	} else {
		s.motor1Dir, s.motor1Speed = findMotorByLabel(p, stepRes, s.cfg.Bindings["motor"])
		s.motor2Speed = 0
	}
	s.lampOn = isAnyByLabelOn(p, stepRes, s.cfg.Bindings["lamp"], "signal_lamp")
	s.buzzerOn = isAnyByLabelOn(p, stepRes, s.cfg.Bindings["buzzer"], "buzzer")
}

// Snapshot returns a thread-safe copy of the scenario state for frontend rendering.
func (s *ScenarioEngine) Snapshot() *models.ScenarioSnapshot {
	return &models.ScenarioSnapshot{
		Type:            s.cfg.Type,
		Enabled:         s.cfg.Enabled,
		Bindings:        copyMap(s.cfg.Bindings),
		Position:        round3(s.position),
		Level:           round3(s.level),
		Velocity:        round3(s.velocity),
		Motor1Dir:       s.motor1Dir,
		Motor1Speed:     round3(s.motor1Speed),
		Motor2Speed:     round3(s.motor2Speed),
		ObstacleActive:  s.obstacleActive,
		DrainRate:       round3(s.drainRate),
		LampOn:          s.lampOn,
		BuzzerOn:        s.buzzerOn,
		ActiveSensors:   copyBoolMap(s.activeSensors),
		TriggeredLabels: copyBoolMap(s.triggered),
	}
}

func (s *ScenarioEngine) recomputeSensors() {
	sensors := make(map[string]bool)
	labels := make(map[string]bool)
	if !s.cfg.Enabled {
		s.activeSensors, s.triggered = sensors, labels
		return
	}
	bind := func(key string, on bool) {
		sensors[key] = on
		if on {
			if lbl := strings.TrimSpace(s.cfg.Bindings[key]); lbl != "" {
				labels[lbl] = true
			}
		}
	}

	switch s.cfg.Type {
	case "elevator":
		bind("ls1", s.position <= 0.03)
		bind("ls2", math.Abs(s.position-0.5) <= 0.035)
		bind("ls3", s.position >= 0.97)
	case "conveyor":
		bind("ls1", s.position <= 0.04)
		bind("ls2", s.position >= 0.96)
	case "gate":
		bind("ls1", s.position <= 0.03)
		bind("ls2", s.position >= 0.97)
		bind("ph1", s.obstacleActive)
	case "water_tank":
		bind("ls1", s.level <= 0.18)
		bind("ls2", s.level >= 0.85)
	}
	s.activeSensors = sensors
	s.triggered = labels
}

func findMotorByLabel(p models.Project, stepRes ElectroStepResult, label string) (int, float64) {
	lbl := strings.TrimSpace(label)
	if lbl == "" {
		return 0, 0
	}
	for _, c := range p.Components {
		if (c.Type == "motor_3ph" || c.Type == "motor_3ph_6pin") && c.Label == lbl {
			dir := stepRes.MotorDirections[c.ID]
			spd := stepRes.MotorSpeeds[c.ID]
			if dir == 0 && spd > 0.001 {
				dir = stepRes.MotorLastDirections[c.ID]
			}
			return dir, spd
		}
	}
	return 0, 0
}

func isAnyByLabelOn(p models.Project, stepRes ElectroStepResult, label, compType string) bool {
	lbl := strings.TrimSpace(label)
	if lbl == "" {
		return false
	}
	for _, c := range p.Components {
		if c.Type == compType && c.Label == lbl && stepRes.ComponentStates[c.ID] {
			return true
		}
	}
	return false
}

func clamp01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}
