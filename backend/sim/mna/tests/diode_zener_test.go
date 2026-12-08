// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestTwoSameDirectionSeriesDiodes5050Sharing(t *testing.T) {
	for _, model := range []string{"shockley", "practical"} {
		p := adapter.NewEmptyProject("electronics")
		p.Components = []adapter.Component{
			{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
			{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
			{ID: "dio_d2", Type: "diode", Label: "D2", X: 140, Y: 140, Rotation: 180, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []adapter.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
			{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
			{ID: "w3", X1: 220, Y1: 140, X2: 180, Y2: 140},
			{ID: "w4", X1: 100, Y1: 140, X2: 40, Y2: 140},
		}

		eng := adapter.NewEngine()
		var negRes adapter.StepResult
		for i := 0; i < 150; i++ {
			negRes = eng.Step(p, nil, 100e-6, true, nil)
		}
		v1 := negRes.ComponentVoltages["dio_d1"]
		v2 := negRes.ComponentVoltages["dio_d2"]
		t.Logf("2 Series Diodes (%s) neg peak: VD1=%.4f V, VD2=%.4f V (exp -8.485 V each)", model, v1, v2)
		if math.Abs(v1-(-8.485)) > 0.05 || math.Abs(v2-(-8.485)) > 0.05 || math.Abs(v1-v2) > 0.05 {
			t.Fatalf("model=%s: expected 50/50 ~ -8.485V each, got VD1=%.4fV VD2=%.4fV", model, v1, v2)
		}
	}
}

func TestOpposingSeriesDiodesBoylestad210(t *testing.T) {
	for _, model := range []string{"shockley", "practical", "ideal", "complete"} {
		p := adapter.NewEmptyProject("electronics")
		p.Components = []adapter.Component{
			{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 120, Y: 60, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7, "rd": 10.0}, Pins: twoPin("A", "K")},
			{ID: "dio_d2", Type: "diode", Label: "D2", X: 220, Y: 60, Rotation: 180, Props: map[string]any{"diodeModel": model, "forwardVoltage": 0.7, "rd": 10.0}, Pins: twoPin("A", "K")},
			{ID: "res_r1", Type: "resistor", Label: "R1", X: 300, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 5600.0}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []adapter.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
			{ID: "w2", X1: 160, Y1: 60, X2: 180, Y2: 60},
			{ID: "w3", X1: 260, Y1: 60, X2: 300, Y2: 60},
			{ID: "w4", X1: 40, Y1: 140, X2: 300, Y2: 140},
		}

		res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
		iLoop := res.ComponentCurrents["res_r1"]
		vD1 := res.ComponentVoltages["dio_d1"]
		vD2 := res.ComponentVoltages["dio_d2"]
		t.Logf("Opposing Diodes (%s): I=%.3e A, VD1=%.4f V, VD2=%.4f V", model, iLoop, vD1, vD2)
		if math.Abs(iLoop) > 1e-6 || math.Abs(vD1) >= 0.1 || math.Abs(vD2-(-12.0)) > 0.1 {
			t.Fatalf("model=%s: expected I~0, |VD1|<0.1V, VD2~-12V, got I=%.3e VD1=%.4f VD2=%.4f", model, iLoop, vD1, vD2)
		}
	}
}

func TestOpenPinDiodeFloatingCathode(t *testing.T) {
	pDC := adapter.NewEmptyProject("electronics")
	pDC.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -12.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		gndComp("gnd_1", 40, 160),
	}
	pDC.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60}}

	res := adapter.NewEngine().Step(pDC, nil, 0.01, true, nil)
	vK := res.PinVoltages["dio_d1"][1]
	t.Logf("Floating Cathode Diode (-12V on Anode): VK=%.6f V, state=%v, I=%.3e A",
		vK, res.ComponentStates["dio_d1"], res.ComponentCurrents["dio_d1"])
	if math.Abs(vK) > 0.01 || res.ComponentStates["dio_d1"] || math.Abs(res.ComponentCurrents["dio_d1"]) > 1e-9 {
		t.Fatalf("expected floating cathode ~0V & OFF, got VK=%.5f state=%v I=%.9f",
			vK, res.ComponentStates["dio_d1"], res.ComponentCurrents["dio_d1"])
	}
}

func TestZenerRegulatorBoylestad226b(t *testing.T) {
	// Vi=16V, R=1k, Vz=10V, RL=3k => VL=10.0V, IL=3.33mA, Iz=2.67mA
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "Vi", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 16.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R", X: 120, Y: 60, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "zener_1", Type: "zener_diode", Label: "DZ1", X: 200, Y: 100, Rotation: 270, Props: map[string]any{"zenerVoltage": 10.0, "zenerImpedance": 0.0, "forwardVoltage": 0.7, "maxPower": 0.5}, Pins: twoPin("A", "K")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 280, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 3000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 200, Y2: 60},
		{ID: "w3", X1: 200, Y1: 60, X2: 280, Y2: 60},
		{ID: "w4", X1: 40, Y1: 140, X2: 200, Y2: 140},
		{ID: "w5", X1: 200, Y1: 140, X2: 280, Y2: 140},
	}

	eng := adapter.NewEngine()
	res := eng.Step(p, nil, 0.01, true, nil)
	vL := res.ComponentVoltages["res_rl"]
	iL := res.ComponentCurrents["res_rl"]
	iZ := -res.ComponentCurrents["zener_1"]
	st := res.SemiStates["zener_1"]
	t.Logf("Zener Boylestad 2.26b: VL=%.4f V (exp 10.00), IL=%.4f mA (exp 3.333), Iz=%.4f mA (exp 2.667), Region=%q",
		vL, iL*1e3, iZ*1e3, st.Region)

	if math.Abs(vL-10.0) > 0.02 || math.Abs(iL-0.003333) > 1e-4 || math.Abs(iZ-0.002667) > 1e-4 {
		t.Fatalf("Zener mismatch: VL=%.4f IL=%.6f Iz=%.6f", vL, iL, iZ)
	}
	if st.Region != "Zener Regülasyon" || st.Overload {
		t.Fatalf("expected Zener Regülasyon without overload, got %+v", st)
	}

	p.Components[2].Props["maxPower"] = 0.01
	resOver := eng.Step(p, nil, 0.01, true, nil)
	if !resOver.SemiStates["zener_1"].Overload {
		t.Fatalf("expected overload=true when Pz > 10mW")
	}
}
