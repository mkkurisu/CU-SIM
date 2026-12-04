package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestMotorBrakeAndLoadCoastPhysics(t *testing.T) {
	runUntilStop := func(hasBrake bool, loadRatio float64) int {
		p := buildCalibMotorCircuit(100.0, "C", 10.0, 10.0, 2.2, false)
		p.Components[3].Props["hasBrake"] = hasBrake
		p.Components[3].Props["loadRatio"] = loadRatio
		c := NewController(nil)
		c.SetProject(p)
		c.SetSpeed(1.0) // 0.01s/step
		for i := 0; i < 300; i++ {
			c.Step()
		}
		p.Wires = p.Wires[3:] // cut power
		c.SetProject(p)
		steps := 0
		for i := 0; i < 600; i++ {
			steps++
			if c.Step().MotorSpeeds["mo1"] == 0 {
				break
			}
		}
		return steps
	}

	brakedSteps := runUntilStop(true, 0.0)
	if brakedSteps > 20 { // <= 0.20s
		t.Fatalf("expected electromagnetic brake to lock motor within ~0.15s, took %d steps (%.2fs)", brakedSteps, float64(brakedSteps)*0.01)
	}
	noLoadCoast := runUntilStop(false, 0.0)
	fullLoadCoast := runUntilStop(false, 1.0)
	if fullLoadCoast >= noLoadCoast {
		t.Fatalf("expected higher load to decelerate faster without brake: fullLoad=%d noLoad=%d", fullLoadCoast, noLoadCoast)
	}
}

func TestMotorFrequencySpeedScaling(t *testing.T) {
	p := buildCalibMotorCircuit(100.0, "C", 20.0, 10.0, 1.1, false)
	p.Components[0].Props = map[string]any{"voltageRms": 220.0, "frequency": 25.0}
	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 80; i++ {
		snap = c.Step()
	}
	if snap.MotorSpeeds["mo1"] < 0.48 || snap.MotorSpeeds["mo1"] > 0.52 {
		t.Fatalf("expected 25Hz target speed ~0.5, got %.3f", snap.MotorSpeeds["mo1"])
	}
	c.UpdateComponentProp("q1", "frequency", 100.0)
	for i := 0; i < 120; i++ {
		snap = c.Step()
	}
	if snap.MotorSpeeds["mo1"] < 1.95 {
		t.Fatalf("expected 100Hz target speed ~2.0, got %.3f", snap.MotorSpeeds["mo1"])
	}
}
