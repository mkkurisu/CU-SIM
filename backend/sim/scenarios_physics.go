package sim

import (
	"math"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func (s *ScenarioEngine) stepPhysics(p models.Project, stepRes ElectroStepResult, dt float64) {
	switch s.cfg.Type {
	case "elevator":
		driveDir, effDir, spd := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor"])
		s.motor1Dir, s.motor1Speed = effDir, spd
		vel := float64(effDir) * spd * 0.25
		next := s.position + vel*dt
		if (next <= 0.0 && driveDir < 0) || (next >= 1.0 && driveDir > 0) {
			if next <= 0.0 {
				s.position = 0.0
			} else {
				s.position = 1.0
			}
			s.velocity = 0
			s.applyMechanicalJam(dt, s.cfg.Bindings["motor"])
			return
		}
		s.clearJam()
		s.position = clamp01(next)
		s.velocity = vel
		if (s.position <= 0 && vel < 0) || (s.position >= 1 && vel > 0) {
			s.velocity = 0
		}

	case "conveyor":
		_, effDir, spd := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor"])
		s.motor1Dir, s.motor1Speed = effDir, spd
		vel := float64(effDir) * spd * 0.28
		next := s.position + vel*dt
		if next < 0.0 {
			s.position, s.velocity = -0.05, 0
			s.triggerFault("box_fell_left", "HATA: Kutu banttan düştü!")
			return
		}
		if next > 1.0 {
			s.position, s.velocity = 1.05, 0
			s.triggerFault("box_fell_right", "HATA: Kutu banttan düştü!")
			return
		}
		s.position = next
		s.velocity = vel

		if s.cfg.PressEnabled {
			drive2, eff2, spd2 := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor2"])
			s.motor2Dir, s.motor2Speed = eff2, spd2
			pNext := s.pressPos + float64(eff2)*spd2*0.35*dt
			if pNext < 0.0 {
				pNext = 0.0
			}
			if pNext >= 0.96 && drive2 > 0 && s.position >= 0.70 {
				s.pressPos = 1.0
				s.triggerFault("box_crushed", "HATA: Kutu pres altında ezildi!")
				return
			}
			s.pressPos = clamp01(pNext)
		}

	case "gate":
		driveDir, effDir, spd := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor"])
		s.motor1Dir, s.motor1Speed = effDir, spd
		vel := float64(effDir) * spd * 0.25
		next := s.position + vel*dt
		if (next <= 0.0 && driveDir < 0) || (next >= 1.0 && driveDir > 0) {
			if next <= 0.0 {
				s.position = 0.0
				s.obstacleActive = false
			} else {
				s.position = 1.0
			}
			s.velocity = 0
			s.applyMechanicalJam(dt, s.cfg.Bindings["motor"])
			return
		}
		s.clearJam()
		s.position = clamp01(next)
		if s.position <= 0.02 {
			s.obstacleActive = false
		}
		s.velocity = vel

	case "water_tank":
		_, eff1, sp1 := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor1"])
		_, eff2, sp2 := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor2"])
		_, eff3, sp3 := findMotorStateByLabel(p, stepRes, s.cfg.Bindings["motor3"])
		s.motor1Dir, s.motor1Speed = eff1, sp1
		s.motor2Dir, s.motor2Speed = eff2, sp2
		s.motor3Dir, s.motor3Speed = eff3, sp3
		inflow := (sp1 + sp2) * 0.22
		outflow := s.drainRate * 0.16
		if s.cfg.UseDrainPump {
			outflow = sp3 * 0.22
		}
		vel := inflow - outflow
		next := s.level + vel*dt
		if next > 1.0 {
			s.level, s.velocity = 1.0, 0
			s.triggerFault("tank_overflow", "HATA: Su deposu taştı!")
			return
		}
		s.level = clamp01(next)
		s.velocity = vel
	}
}

func (s *ScenarioEngine) clearJam() {
	s.jamElapsed = 0
	s.jamLoadRatio = 0
	s.jamMotorLabel = ""
}

func (s *ScenarioEngine) applyMechanicalJam(dt float64, motorLabel string) {
	s.jamElapsed += dt
	s.jamLoadRatio = 1.0 + 2.0*(s.jamElapsed/2.75)
	s.jamMotorLabel = strings.TrimSpace(motorLabel)
	if s.jamLoadRatio >= 3.0 {
		s.jamLoadRatio = 3.0
		s.triggerFault("mechanical_jam", "HATA: Mekanik sıkışma — Aşırı yük (%300) nedeniyle motor hasar gördü!")
	}
}

func (s *ScenarioEngine) triggerFault(kind, msg string) {
	s.faultActive = true
	s.faultKind = kind
	s.faultMessage = msg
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
			if tag := extractTagFromToken(s.cfg.Bindings[key]); tag != "" {
				labels[tag] = true
			}
		}
	}

	switch s.cfg.Type {
	case "elevator":
		bind("ls1", s.position <= 0.06)
		bind("ls2", math.Abs(s.position-0.5) <= 0.035)
		bind("ls3", s.position >= 0.94)
	case "conveyor":
		bind("ls1", s.position >= 0.0 && s.position <= 0.12)
		bind("ls2", s.position >= 0.88 && s.position <= 1.0)
		if s.cfg.PressEnabled {
			bind("ls3", s.pressPos >= 0.75)
		}
	case "gate":
		bind("ls1", s.position <= 0.05)
		bind("ls2", s.position >= 0.95)
		bind("ph1", s.obstacleActive && s.position > 0.02)
	case "water_tank":
		// Real float switch logic: LS1 is submerged/active at >= 15%, drops below 15%.
		bind("ls1", s.level >= 0.15)
		bind("ls2", s.level >= 0.85)
	}
	s.activeSensors = sensors
	s.triggered = labels
}

func findMotorStateByLabel(p models.Project, stepRes ElectroStepResult, label string) (int, int, float64) {
	tag := extractTagFromToken(label)
	if tag == "" {
		return 0, 0, 0
	}
	for _, c := range p.Components {
		if (c.Type == "motor_3ph" || c.Type == "motor_3ph_6pin") && componentMatchTag(c) == tag {
			driveDir := stepRes.MotorDirections[c.ID]
			spd := stepRes.MotorSpeeds[c.ID]
			effDir := driveDir
			if effDir == 0 && spd > 0.001 {
				effDir = stepRes.MotorLastDirections[c.ID]
			}
			return driveDir, effDir, spd
		}
	}
	return 0, 0, 0
}

func isAnyByLabelOn(p models.Project, stepRes ElectroStepResult, label, compType string) bool {
	tag := extractTagFromToken(label)
	if tag == "" {
		return false
	}
	for _, c := range p.Components {
		if c.Type == compType && componentMatchTag(c) == tag && stepRes.ComponentStates[c.ID] {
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
