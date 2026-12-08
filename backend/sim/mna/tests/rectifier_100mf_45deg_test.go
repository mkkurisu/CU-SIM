// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"strings"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func buildBridge100mFProject(gndAtAC bool) adapter.Project {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 80, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d3", Type: "diode", Label: "D3", X: 140, Y: 160, Rotation: 180, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d2", Type: "diode", Label: "D2", X: 240, Y: 80, Rotation: 180, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d4", Type: "diode", Label: "D4", X: 240, Y: 160, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "cap_c1", Type: "capacitor", Label: "C1", X: 340, Y: 120, Rotation: 90, Props: map[string]any{"capacitance": 0.1}, Pins: twoPin("1", "2")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 420, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
	}
	if gndAtAC {
		p.Components = append(p.Components, gndComp("gnd_1", 40, 180))
	} else {
		p.Components = append(p.Components, gndComp("gnd_1", 340, 180))
	}
	p.Wires = []adapter.Wire{
		// AC+ (40,80) -> D1.A (100,80) and D3.K (100,160)
		{ID: "w_acp1", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w_acp2", X1: 100, Y1: 80, X2: 100, Y2: 160},
		// AC- (40,160) -> routed at y=240 to (280,160) & (280,80) for D4.K and D2.A
		{ID: "w_acn1", X1: 40, Y1: 160, X2: 40, Y2: 240},
		{ID: "w_acn2", X1: 40, Y1: 240, X2: 280, Y2: 240},
		{ID: "w_acn3", X1: 280, Y1: 240, X2: 280, Y2: 80},
		// DC+ (180,80)-(200,80) routed via y=40 to C1+(340,80) and R1+(420,80)
		{ID: "w_dcp1", X1: 180, Y1: 80, X2: 200, Y2: 80},
		{ID: "w_dcp2", X1: 190, Y1: 80, X2: 190, Y2: 40},
		{ID: "w_dcp3", X1: 190, Y1: 40, X2: 340, Y2: 40},
		{ID: "w_dcp4", X1: 340, Y1: 40, X2: 340, Y2: 80},
		{ID: "w_dcp5", X1: 340, Y1: 80, X2: 420, Y2: 80},
		// DC- (180,160)-(200,160) routed via y=200 to C1-(340,160) and R1-(420,160)
		{ID: "w_dcn1", X1: 180, Y1: 160, X2: 200, Y2: 160},
		{ID: "w_dcn2", X1: 190, Y1: 160, X2: 190, Y2: 200},
		{ID: "w_dcn3", X1: 190, Y1: 200, X2: 340, Y2: 200},
		{ID: "w_dcn4", X1: 340, Y1: 200, X2: 340, Y2: 160},
		{ID: "w_dcn5", X1: 340, Y1: 160, X2: 420, Y2: 160},
	}
	return p
}

func TestBridgeRectifier100mFNoFalseShortCircuit(t *testing.T) {
	for _, gndAtAC := range []bool{true, false} {
		p := buildBridge100mFProject(gndAtAC)
		eng := adapter.NewEngine()
		watch := map[string]bool{"c:res_r1": true}
		var samples []adapter.ScopeSample
		var lastRes adapter.StepResult
		// Step 120 ms (6 cycles at 50 Hz) using 1ms steps
		for i := 0; i < 120; i++ {
			lastRes = eng.Step(p, nil, 0.001, true, watch)
			if lastRes.ShortCircuit != nil && lastRes.ShortCircuit.Active {
				t.Fatalf("gndAtAC=%t step=%d: false short circuit %q", gndAtAC, i, lastRes.ShortCircuit.Message)
			}
			if i >= 100 {
				samples = append(samples, lastRes.ScopeSamples["c:res_r1"]...)
			}
		}
		vMin, vMax := math.Inf(1), math.Inf(-1)
		for _, s := range samples {
			if s.V < vMin {
				vMin = s.V
			}
			if s.V > vMax {
				vMax = s.V
			}
		}
		vOut := lastRes.ComponentVoltages["res_r1"]
		ripple := vMax - vMin
		t.Logf("100mF Bridge (gndAtAC=%t): Vout=%.3fV, ripple=%.4fVpp, warn=%q", gndAtAC, vOut, ripple, lastRes.Warning)
		if vOut < 14.0 || vOut > 16.2 {
			t.Fatalf("gndAtAC=%t: expected smooth DC ~15.2V, got %.3fV", gndAtAC, vOut)
		}
		if ripple > 0.15 {
			t.Fatalf("gndAtAC=%t: expected smooth ripple < 0.15Vpp with 100mF, got %.4fVpp", gndAtAC, ripple)
		}
	}
}

func TestBridge45DegDiamondWireCurrent(t *testing.T) {
	// Diamond bridge with 45/315 deg diodes and slightly off-grid (~1.43px) pin touches.
	// T=(200,60), R=(260,120), B=(200,180), L=(140,120)
	diagPins := func(halfLen float64) []adapter.Pin {
		return []adapter.Pin{
			{ID: "p1", Name: "A", RelX: -halfLen, RelY: 0},
			{ID: "p2", Name: "K", RelX: halfLen, RelY: 0},
		}
	}
	for _, halfLen := range []float64{30.0 * math.Sqrt2, 41.0} {
		p := adapter.NewEmptyProject("electronics")
		p.Components = []adapter.Component{
			{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 230, Y: 90, Rotation: 45, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: diagPins(halfLen)},
			{ID: "dio_d2", Type: "diode", Label: "D2", X: 230, Y: 150, Rotation: 315, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: diagPins(halfLen)},
			{ID: "dio_d3", Type: "diode", Label: "D3", X: 170, Y: 90, Rotation: 315, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: diagPins(halfLen)},
			{ID: "dio_d4", Type: "diode", Label: "D4", X: 170, Y: 150, Rotation: 45, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: diagPins(halfLen)},
			{ID: "res_r3", Type: "resistor", Label: "R3", X: 340, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 180),
		}
		p.Wires = []adapter.Wire{
			{ID: "w_act", X1: 40, Y1: 80, X2: 200, Y2: 60},
			{ID: "w_acb", X1: 40, Y1: 160, X2: 200, Y2: 180},
			{ID: "w_out", X1: 260, Y1: 120, X2: 340, Y2: 80},
			{ID: "w_ret", X1: 340, Y1: 160, X2: 140, Y2: 120},
		}

		eng := adapter.NewEngine()
		watch := map[string]bool{"c:res_r3": true}
		var samples []adapter.ScopeSample
		var res adapter.StepResult
		for i := 0; i < 8; i++ {
			res = eng.Step(p, nil, 0.01, true, watch)
			if res.ShortCircuit != nil && res.ShortCircuit.Active {
				t.Fatalf("halfLen=%.2f: unexpected short circuit %q", halfLen, res.ShortCircuit.Message)
			}
			if i >= 2 {
				samples = append(samples, res.ScopeSamples["c:res_r3"]...)
			}
		}
		freq := adapter.EstimateFrequency(samples)
		iWireRms := res.WireCurrentsRms["w_out"]
		iR3Rms := res.CompCurrentsRms["res_r3"]
		t.Logf("45-deg Bridge (halfLen=%.2f): freq=%.2fHz, w_out_rms=%.4fmA, R3_rms=%.4fmA", halfLen, freq, iWireRms*1e3, iR3Rms*1e3)
		if math.Abs(freq-100.0) > 3.5 {
			t.Fatalf("expected 100Hz full-wave on R3, got %.2fHz", freq)
		}
		if iWireRms <= 0.0095 || math.Abs(iWireRms-iR3Rms) > 5e-4 {
			t.Fatalf("expected w_out Irms > 9.5mA matching R3, got w_out=%.6fA R3=%.6fA", iWireRms, iR3Rms)
		}
	}
}

func TestRealParallelIdealVoltageSourcesShortCircuit(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "src_v2", Type: "dc_source", Label: "V2", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}
	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	if res.ShortCircuit == nil || !res.ShortCircuit.Active || !strings.Contains(res.ShortCircuit.Message, "Kısa Devre") {
		t.Fatalf("expected real short circuit error for parallel ideal voltage sources, got %+v", res.ShortCircuit)
	}
}
