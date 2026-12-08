// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"sync"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func TestMultiIslandGroundlessDC(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "src_v2", Type: "dc_source", Label: "V2", X: 340, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 440, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 500.0}, Pins: twoPin("1", "2")},
		{ID: "res_float", Type: "resistor", Label: "RF", X: 640, Y: 100, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
	}
	p.Wires = []adapter.Wire{
		{ID: "w1_top", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w1_bot", X1: 140, Y1: 140, X2: 40, Y2: 140},
		{ID: "w2_top", X1: 340, Y1: 60, X2: 440, Y2: 60},
		{ID: "w2_bot", X1: 440, Y1: 140, X2: 340, Y2: 140},
	}

	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	if math.Abs(res.ComponentCurrents["res_r1"]-0.005) > 1e-5 ||
		math.Abs(res.ComponentCurrents["res_r2"]-0.010) > 1e-5 ||
		math.Abs(res.ComponentVoltages["res_float"]) > 1e-6 {
		t.Fatalf("multi-island mismatch: R1=%.5f R2=%.5f floatV=%.5f",
			res.ComponentCurrents["res_r1"], res.ComponentCurrents["res_r2"], res.ComponentVoltages["res_float"])
	}
}

func TestPWM4kHz50PctAndSourceSignConvention(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_pwm1", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 4000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60}, {ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140}}

	eng := adapter.NewEngine()
	watch := map[string]bool{"c:res_r1": true}
	var samples []adapter.ScopeSample
	var lastRes adapter.StepResult
	for i := 0; i < 30; i++ {
		lastRes = eng.Step(p, nil, 100e-6, true, watch)
		samples = append(samples, lastRes.ScopeSamples["c:res_r1"]...)
	}
	freq := adapter.EstimateFrequency(samples)
	dutyPct := adapter.EstimateDutyCycle(samples)
	t.Logf("PWM 4kHz 50%%: f_meas=%.2f Hz, duty=%.2f%%", freq, dutyPct)
	if math.Abs(freq-4000.0) > 40.0 || math.Abs(dutyPct-50.0) > 0.5 {
		t.Fatalf("PWM 4kHz mismatch: f=%.2f Hz duty=%.2f%%", freq, dutyPct)
	}
	// Generator convention: source current == resistor current when HIGH
	if lastRes.ComponentCurrents["src_pwm1"] < 0 {
		t.Fatalf("expected generator convention (+), got %.6f", lastRes.ComponentCurrents["src_pwm1"])
	}
	eng.SetSourceCurrentPassive(true)
	resP := eng.Step(p, nil, 100e-6, true, nil)
	if math.Abs(resP.ComponentCurrents["src_pwm1"]+resP.ComponentCurrents["res_r1"]) > 1e-6 {
		t.Fatalf("expected SPICE passive src=-R, got src=%.6f R=%.6f", resP.ComponentCurrents["src_pwm1"], resP.ComponentCurrents["res_r1"])
	}
}

func TestTJunctionWireCurrentKCL(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "cap_c3", Type: "capacitor", Label: "C3", X: 140, Y: 40, Props: map[string]any{"capacitance": 10e-6}, Pins: twoPin("1", "2")},
		{ID: "ind_l2", Type: "inductor", Label: "L2", X: 140, Y: 120, Props: map[string]any{"inductance": 0.1}, Pins: twoPin("1", "2")},
		{ID: "res_r3", Type: "resistor", Label: "R3", X: 300, Y: 80, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 400, Y: 80, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w_in_c", X1: 100, Y1: 40, X2: 100, Y2: 80},
		{ID: "w_in_l", X1: 100, Y1: 120, X2: 100, Y2: 80},
		{ID: "w_src", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w_c", X1: 180, Y1: 40, X2: 180, Y2: 80},
		{ID: "w_l", X1: 180, Y1: 120, X2: 180, Y2: 80},
		{ID: "w3", X1: 180, Y1: 80, X2: 260, Y2: 80},
		{ID: "w4", X1: 340, Y1: 80, X2: 360, Y2: 80},
		{ID: "w5", X1: 440, Y1: 80, X2: 440, Y2: 160},
		{ID: "w6", X1: 440, Y1: 160, X2: 40, Y2: 160},
	}

	eng := adapter.NewEngine()
	var res adapter.StepResult
	for i := 0; i < 6; i++ {
		res = eng.Step(p, nil, 0.01, true, nil)
	}
	kcl := res.WireCurrents["w_c"] + res.WireCurrents["w_l"] - res.WireCurrents["w3"]
	if res.CompCurrentsRms["res_r3"] < 0.002 || math.Abs(res.WireCurrentsRms["w3"]-res.CompCurrentsRms["res_r3"]) > 1e-4 || math.Abs(kcl) > 1e-5 {
		t.Fatalf("T-junction KCL mismatch: I_R3=%.6f w3=%.6f kcl=%.3e",
			res.CompCurrentsRms["res_r3"], res.WireCurrentsRms["w3"], kcl)
	}
}

func TestAssumptionIdealVsRealisticModeSwitch(t *testing.T) {
	// Reverse-biased MOSFET (Vgs=0, VDD=-2V, RD=100, bodyDiode=false):
	// In AssumptionIdeal: body diode off -> |Id| < 1uA.
	// In AssumptionRealistic: EnableBodyDiode=true -> reverse body diode conducts (>5mA)!
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vdd", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -2.0}, Pins: twoPin("+", "-")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "tr_m1", Type: "mosfet_n", Label: "M1", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": false}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	p.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20}}

	eng := adapter.NewEngine()
	resIdeal := eng.Step(p, nil, 0.01, true, nil)
	if math.Abs(resIdeal.SemiStates["tr_m1"].I2) > 1e-6 {
		t.Fatalf("ideal mode expected no body diode conduction, got %.6fA", resIdeal.SemiStates["tr_m1"].I2)
	}
	eng.SetAssumption(solver.AssumptionRealistic)
	resReal := eng.StepCurrent(nil, 0.01, true, nil)
	if resReal.SemiStates["tr_m1"].I2 >= -0.005 {
		t.Fatalf("realistic mode expected body diode conduction <-5mA, got %.6fA", resReal.SemiStates["tr_m1"].I2)
	}
	eng.SetAssumption(solver.AssumptionIdeal)
	resBack := eng.StepCurrent(nil, 0.01, true, nil)
	if math.Abs(resBack.SemiStates["tr_m1"].I2) > 1e-6 {
		t.Fatalf("toggling back to ideal expected |Id|<1uA, got %.6fA", resBack.SemiStates["tr_m1"].I2)
	}
}

func TestConcurrentUpdateCircuitAndStepRace100(t *testing.T) {
	base := adapter.NewEmptyProject("electronics")
	base.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	base.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60}, {ID: "w2", X1: 140, Y1: 140, X2: 40, Y2: 140}}

	eng := adapter.NewEngine()
	eng.UpdateCircuit(base)
	var wg sync.WaitGroup
	for g := 0; g < 100; g++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			p := base.Clone()
			p.Components[1].Props["ohms"] = 200.0 + float64(idx*25)
			if idx%3 == 0 {
				eng.UpdateCircuit(p)
				_ = eng.StepCurrent(nil, 100e-6, true, nil)
			} else {
				res := eng.Step(p, nil, 100e-6, true, nil)
				if res.ShortCircuit != nil && res.ShortCircuit.Active {
					t.Errorf("unexpected short circuit on iter %d", idx)
				}
			}
			if idx%20 == 0 {
				_ = eng.PreRoll([]string{"c:res_r1"})
			}
		}(g)
	}
	wg.Wait()
}

func BenchmarkLinearRLStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "ind_l1", Type: "inductor", Label: "L1", X: 140, Y: 60, Props: map[string]any{"inductance": 1.0}, Pins: twoPin("1", "2")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 240, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 240, Y2: 140},
	}
	eng := adapter.NewEngine()
	eng.UpdateCircuit(p)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}

func BenchmarkNonlinearBJTStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 22.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 39000.0}, Pins: twoPin("1", "2")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 3900.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_re", Type: "resistor", Label: "RE", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1500.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 220, Y2: 20},
		{ID: "w3", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}
	eng := adapter.NewEngine()
	eng.UpdateCircuit(p)
	_ = eng.StepCurrent(nil, 100e-6, true, nil)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}

func BenchmarkNonlinearMixedPWMStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_pwm", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 4000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"diodeModel": "shockley"}, Pins: twoPin("A", "K")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}
	eng := adapter.NewEngine()
	eng.UpdateCircuit(p)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}
