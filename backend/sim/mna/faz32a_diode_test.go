package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestTwoSameDirectionSeriesDiodesNegativeHalfCycle(t *testing.T) {
	for _, model := range []string{"shockley", "practical"} {
		p := models.NewEmptyProject("electronics")
		p.Components = []models.Component{
			{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0, "phaseAngle": 0.0}, Pins: twoPin("+", "-")},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
			{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
			{ID: "dio_d2", Type: "diode", Label: "D2", X: 140, Y: 140, Rotation: 180, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
			{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
			{ID: "w3", X1: 220, Y1: 140, X2: 180, Y2: 140},
			{ID: "w4", X1: 100, Y1: 140, X2: 40, Y2: 140},
		}

		eng := NewEngine()
		var negRes StepResult
		// Step to t = 0.015 s (negative peak: -12*sqrt(2) = -16.9706 V)
		for i := 0; i < 150; i++ {
			negRes = eng.Step(p, map[string]bool{}, 100e-6, true, nil)
		}
		v1 := negRes.ComponentVoltages["dio_d1"]
		v2 := negRes.ComponentVoltages["dio_d2"]
		if math.Abs(v1-(-8.485)) > 0.05 || math.Abs(v2-(-8.485)) > 0.05 {
			t.Fatalf("model=%s: expected symmetric reverse sharing ~ -8.485V each, got V_D1=%.4fV V_D2=%.4fV", model, v1, v2)
		}
		if math.Abs(v1-v2) > 0.05 {
			t.Fatalf("model=%s: asymmetric reverse drop V_D1=%.4fV V_D2=%.4fV", model, v1, v2)
		}
	}
}

func TestOpposingSeriesDiodesBoylestad210(t *testing.T) {
	for _, model := range []string{"shockley", "practical", "ideal", "complete"} {
		p := models.NewEmptyProject("electronics")
		p.Components = []models.Component{
			{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 120, Y: 60, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7, "rd": 10.0}, Pins: twoPin("A", "K")},
			{ID: "dio_d2", Type: "diode", Label: "D2", X: 220, Y: 60, Rotation: 180, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7, "rd": 10.0}, Pins: twoPin("A", "K")},
			{ID: "res_r1", Type: "resistor", Label: "R1", X: 300, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 5600.0}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
			{ID: "w2", X1: 160, Y1: 60, X2: 180, Y2: 60},
			{ID: "w3", X1: 260, Y1: 60, X2: 300, Y2: 60},
			{ID: "w4", X1: 40, Y1: 140, X2: 300, Y2: 140},
		}

		eng := NewEngine()
		res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
		iLoop := res.ComponentCurrents["res_r1"]
		vD1 := res.ComponentVoltages["dio_d1"]
		vD2 := res.ComponentVoltages["dio_d2"]
		if math.Abs(iLoop) > 1e-6 {
			t.Fatalf("model=%s: expected ~0A loop current, got %.9fA", model, iLoop)
		}
		if math.Abs(vD1) >= 0.1 {
			t.Fatalf("model=%s: expected forward diode |V_D1| < 0.1V at I=0, got %.4fV", model, vD1)
		}
		if math.Abs(vD2-(-12.0)) > 0.1 {
			t.Fatalf("model=%s: expected reverse diode V_D2 ~ -12.0V, got %.4fV", model, vD2)
		}
	}
}

func TestZenerRegulatorBoylestad226b(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "Vi", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 16.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R", X: 120, Y: 60, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "zener_1", Type: "zener_diode", Label: "DZ1", X: 200, Y: 100, Rotation: 270, Props: map[string]any{"zenerVoltage": 10.0, "zenerImpedance": 0.0, "forwardVoltage": 0.7, "maxPower": 0.5}, Pins: twoPin("A", "K")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 280, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 3000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 200, Y2: 60},
		{ID: "w3", X1: 200, Y1: 60, X2: 280, Y2: 60},
		{ID: "w4", X1: 40, Y1: 140, X2: 200, Y2: 140},
		{ID: "w5", X1: 200, Y1: 140, X2: 280, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	vL := res.ComponentVoltages["res_rl"]
	iL := res.ComponentCurrents["res_rl"]
	iZ := -res.ComponentCurrents["zener_1"]
	st := res.SemiStates["zener_1"]

	if math.Abs(vL-10.0) > 0.02 {
		t.Fatalf("expected VL ~ 10.0V, got %.4fV", vL)
	}
	if math.Abs(iL-0.003333) > 0.0001 {
		t.Fatalf("expected IL ~ 3.33mA, got %.6fA", iL)
	}
	if math.Abs(iZ-0.002667) > 0.0001 {
		t.Fatalf("expected Iz ~ 2.67mA, got %.6fA", iZ)
	}
	if st.Region != "Zener Regülasyon" {
		t.Fatalf("expected Zener Regülasyon region, got %q", st.Region)
	}
	if st.Overload {
		t.Fatalf("expected no overload at Pz=%.4fW < 0.5W", st.Power)
	}

	// Verify overload warning triggers when maxPower < Pz (~26.7 mW)
	p.Components[2].Props["maxPower"] = 0.01
	resOver := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	if !resOver.SemiStates["zener_1"].Overload {
		t.Fatalf("expected overload=true when Pz (~26.7mW) > maxPower (10mW)")
	}
}
