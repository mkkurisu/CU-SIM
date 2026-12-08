// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func twoPin(a, b string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 40, RelY: 0},
	}
}

func threePinSemi(a, b, c string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 20, RelY: -40},
		{ID: "p3", Name: c, RelX: 20, RelY: 40},
	}
}

func gndComp(id string, x, y float64) models.Component {
	return models.Component{
		ID: id, Type: "gnd", Domain: "electronics", Label: "GND",
		X: x, Y: y, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
	}
}

func TestBridgeUpdateResetAndStepCurrent(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Domain: "electronics", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 500.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	eng := NewEngine()
	eng.UpdateCircuit(p)
	res1 := eng.StepCurrent(nil, 0.005, true, nil)
	if math.Abs(res1.WireCurrents["w1"]-0.02) > 1e-6 {
		t.Fatalf("expected w1=0.02A, got %v", res1.WireCurrents["w1"])
	}
	eng.Reset()
	if eng.SimTime() != 0 {
		t.Fatalf("expected SimTime=0 after Reset, got %v", eng.SimTime())
	}
	res2 := eng.StepCurrent(nil, 0.005, true, nil)
	if math.Abs(res2.WireCurrents["w1"]-0.02) > 1e-6 || res2.ActiveWires["w1"] != 1 {
		t.Fatalf("expected post-Reset StepCurrent w1=0.02A active=1, got I=%v active=%d", res2.WireCurrents["w1"], res2.ActiveWires["w1"])
	}
}

func TestBridgeAssumptionModeAndSourceSign(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_vdd", Type: "dc_source", Domain: "electronics", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -2.0}, Pins: twoPin("+", "-")},
		{ID: "res_rd", Type: "resistor", Domain: "electronics", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "tr_m1", Type: "mosfet_n", Domain: "electronics", Label: "M1", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": false}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	p.Wires = []models.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20}}

	eng := NewEngine()
	if eng.Assumption() != solver.AssumptionIdeal {
		t.Fatalf("expected default AssumptionIdeal, got %v", eng.Assumption())
	}
	resIdeal := eng.Step(p, nil, 0.01, true, nil)
	if math.Abs(resIdeal.SemiStates["tr_m1"].I2) > 1e-6 {
		t.Fatalf("ideal mode expected |Id|<1uA, got %v", resIdeal.SemiStates["tr_m1"].I2)
	}
	eng.SetAssumptionMode("realistic")
	resReal := eng.StepCurrent(nil, 0.01, true, nil)
	if resReal.SemiStates["tr_m1"].I2 >= -0.005 {
		t.Fatalf("realistic mode expected body diode current <-5mA, got %v", resReal.SemiStates["tr_m1"].I2)
	}
	if len(resReal.ActiveCompPaths["src_vdd"]) != 2 || resReal.ActiveCompPaths["src_vdd"][0] != 1 {
		t.Fatalf("expected generator ActiveCompPaths [1,0], got %v", resReal.ActiveCompPaths["src_vdd"])
	}
	eng.SetSourceCurrentPassive(true)
	resPass := eng.StepCurrent(nil, 0.01, true, nil)
	if len(resPass.ActiveCompPaths["src_vdd"]) != 2 || resPass.ActiveCompPaths["src_vdd"][0] != 0 {
		t.Fatalf("expected passive ActiveCompPaths [0,1], got %v", resPass.ActiveCompPaths["src_vdd"])
	}
}

func TestBridgeACMeterValuesAndScopeHelpers(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_ac", Type: "ac_source", Domain: "electronics", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "meas_a1", Type: "ammeter", Domain: "electronics", Label: "A1", X: 140, Y: 60, Props: map[string]any{}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "meas_v1", Type: "voltmeter", Domain: "electronics", Label: "V1", X: 320, Y: 100, Rotation: 90, Props: map[string]any{}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 240, Y2: 60},
		{ID: "w3", X1: 240, Y1: 60, X2: 320, Y2: 60},
		{ID: "w4", X1: 40, Y1: 140, X2: 320, Y2: 140},
	}

	eng := NewEngine()
	eng.UpdateCircuit(p)
	var res StepResult
	for i := 0; i < 6; i++ {
		res = eng.StepCurrent(nil, 0.01, true, nil)
	}
	if math.Abs(res.MeterValues["meas_v1"]-12.0) > 0.3 {
		t.Fatalf("expected AC voltmeter ~12.0V RMS, got %v", res.MeterValues["meas_v1"])
	}
	if math.Abs(res.MeterValues["meas_a1"]-0.012) > 0.0005 {
		t.Fatalf("expected AC ammeter ~0.012A RMS, got %v", res.MeterValues["meas_a1"])
	}

	// Verify EstimateFrequency & EstimateDutyCycle on 4kHz 50% PWM via facade.
	pPwm := models.NewEmptyProject("electronics")
	pPwm.Components = []models.Component{
		{ID: "src_pwm1", Type: "pwm_source", Domain: "electronics", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 4000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pPwm.Wires = []models.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60}, {ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140}}
	engPwm := NewEngine()
	watch := map[string]bool{"c:res_r1": true}
	var samples []models.ScopeSample
	for i := 0; i < 30; i++ {
		sRes := engPwm.Step(pPwm, nil, 100e-6, true, watch)
		samples = append(samples, sRes.ScopeSamples["c:res_r1"]...)
	}
	f := EstimateFrequency(samples)
	duty := EstimateDutyCycle(samples)
	if math.Abs(f-4000.0) > 40.0 || math.Abs(duty-50.0) > 0.6 {
		t.Fatalf("PWM facade mismatch: f=%v duty=%v", f, duty)
	}
}
