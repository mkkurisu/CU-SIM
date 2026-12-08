// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func TestTransformer1PhIdealAndRealistic(t *testing.T) {
	// 220Vrms 50Hz, 10:1 transformer, Lprimary=80H, RL=22 Ohm on isolated secondary (no secondary GND!).
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_ac", Type: "ac_source", Label: "VAC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 220.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "xf_1", Type: "transformer_1ph", Label: "T1", X: 140, Y: 100, Props: map[string]any{"turnsRatio": 10.0, "lPrimary": 80.0, "rPrimary": 15.0, "rSecondary": 0.8}, Pins: fourPin("P1", "P2", "S1", "S2")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 22.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 80},
		{ID: "w2", X1: 40, Y1: 140, X2: 100, Y2: 120},
		{ID: "w3", X1: 180, Y1: 80, X2: 240, Y2: 60},
		{ID: "w4", X1: 180, Y1: 120, X2: 240, Y2: 140},
	}

	eng := adapter.NewEngine()
	var resId adapter.StepResult
	for i := 0; i < 8; i++ {
		resId = eng.Step(p, nil, 0.01, true, nil)
	}
	vSecId := resId.CompVoltagesRms["res_rl"]
	iSecId := resId.CompCurrentsRms["res_rl"]
	iPriId := resId.CompCurrentsRms["src_ac"]
	if math.Abs(vSecId-22.0) > 0.6 || math.Abs(iSecId-1.0) > 0.03 || math.Abs(iPriId-0.1) > 0.02 {
		t.Fatalf("XF 1Ph Ideal mismatch: Vsec=%.3f Isec=%.4f Ipri=%.4f", vSecId, iSecId, iPriId)
	}

	engR := adapter.NewEngineWithOptions(solver.DefaultOptions(solver.AssumptionRealistic))
	var resRe adapter.StepResult
	for i := 0; i < 8; i++ {
		resRe = engR.Step(p, nil, 0.01, true, nil)
	}
	vSecRe := resRe.CompVoltagesRms["res_rl"]
	if vSecRe >= vSecId-0.3 {
		t.Fatalf("XF Realistic should show winding resistance drop: ideal=%.3f real=%.3f", vSecId, vSecRe)
	}
	t.Logf("XF 1Ph (220V->22V, 22R): Ideal(Vsec=%.3fV Isec=%.3fA Ipri=%.4fA) Realistic(Vsec=%.3fV)",
		vSecId, iSecId, iPriId, vSecRe)
}

func TestTransformerCenterTapFullWave100Hz(t *testing.T) {
	// 220Vrms 50Hz -> 10:1 Center-Tapped (11Vrms per half) + 2 Diodes + 100R load -> 100Hz full-wave!
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_ac", Type: "ac_source", Label: "VAC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 220.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "xf_ct", Type: "transformer_ct", Label: "TCT", X: 140, Y: 100, Props: map[string]any{"turnsRatio": 10.0, "lPrimary": 80.0}, Pins: fivePinCT()},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 240, Y: 60, Props: map[string]any{"diodeModel": "shockley"}, Pins: twoPin("A", "K")},
		{ID: "dio_d2", Type: "diode", Label: "D2", X: 240, Y: 140, Props: map[string]any{"diodeModel": "shockley"}, Pins: twoPin("A", "K")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 340, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 80},
		{ID: "w2", X1: 40, Y1: 140, X2: 100, Y2: 120},
		{ID: "w3", X1: 180, Y1: 60, X2: 200, Y2: 60},
		{ID: "w4", X1: 180, Y1: 140, X2: 200, Y2: 140},
		{ID: "w5", X1: 280, Y1: 60, X2: 340, Y2: 60},
		{ID: "w6", X1: 280, Y1: 140, X2: 340, Y2: 60},
		{ID: "w7", X1: 180, Y1: 100, X2: 340, Y2: 140},
	}

	eng := adapter.NewEngine()
	watch := map[string]bool{"c:res_rl": true}
	var samples []adapter.ScopeSample
	for i := 0; i < 6; i++ {
		res := eng.Step(p, nil, 0.01, true, watch)
		if i >= 2 {
			samples = append(samples, res.ScopeSamples["c:res_rl"]...)
		}
	}
	vMax, vMin := 0.0, 100.0
	for _, s := range samples {
		if s.V > vMax {
			vMax = s.V
		}
		if s.V < vMin {
			vMin = s.V
		}
	}
	freq := adapter.EstimateFrequency(samples)
	if math.Abs(freq-100.0) > 3.0 || vMax < 12.0 || vMin < -0.05 {
		t.Fatalf("CT Full-Wave mismatch: f=%.2f Hz Vmax=%.3f Vmin=%.4f", freq, vMax, vMin)
	}
	t.Logf("XF Center-Tap Full-Wave: f_out=%.2f Hz (exp 100Hz), Vpeak=+%.2fV, Vmin=%.4fV", freq, vMax, vMin)
}

func TestOpAmpInvertingNonInvertingAndSaturation(t *testing.T) {
	// 1) Inverting amplifier: R1=10k, Rf=100k, Vin=1V -> Vout = -10.00V
	inv := adapter.NewEmptyProject("electronics")
	inv.Components = []adapter.Component{
		{ID: "src_vin", Type: "dc_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 1.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 100, Y: 60, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "op_1", Type: "opamp", Label: "U1", X: 200, Y: 80, Props: map[string]any{"gain": 1e5, "vPos": 15.0, "vNeg": -15.0}, Pins: threePinOpAmp()},
		{ID: "res_rf", Type: "resistor", Label: "RF", X: 200, Y: 20, Props: map[string]any{"ohms": 100000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 300, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	inv.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 60, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 160, Y2: 60},
		{ID: "w3", X1: 160, Y1: 60, X2: 160, Y2: 20},
		{ID: "w4", X1: 240, Y1: 20, X2: 240, Y2: 80},
		{ID: "w5", X1: 240, Y1: 80, X2: 300, Y2: 80},
		{ID: "w6", X1: 40, Y1: 140, X2: 160, Y2: 100},
		{ID: "w7", X1: 160, Y1: 100, X2: 300, Y2: 160},
	}
	resInv := adapter.NewEngine().Step(inv, nil, 0.01, true, nil)
	vOutInv := resInv.ComponentVoltages["op_1"]
	if resInv.SemiStates["op_1"].Region != "Lineer" || math.Abs(vOutInv+10.0) > 0.02 {
		t.Fatalf("OpAmp Inv mismatch: region=%q Vout=%.4f (exp -10.0)", resInv.SemiStates["op_1"].Region, vOutInv)
	}

	// Negative rail saturation: Vin = 5.0 V (ideal -50V clamped to -15V)
	satNeg := inv.Clone()
	satNeg.Components[0].Props["voltage"] = 5.0
	resSatN := adapter.NewEngine().Step(satNeg, nil, 0.01, true, nil)
	if resSatN.SemiStates["op_1"].Region != "Negatif Doyum" || math.Abs(resSatN.ComponentVoltages["op_1"]+15.0) > 0.05 {
		t.Fatalf("OpAmp NegSat mismatch: region=%q Vout=%.4f", resSatN.SemiStates["op_1"].Region, resSatN.ComponentVoltages["op_1"])
	}

	// Positive rail saturation: Vin = -5.0 V (+15V)
	satPos := inv.Clone()
	satPos.Components[0].Props["voltage"] = -5.0
	resSatP := adapter.NewEngine().Step(satPos, nil, 0.01, true, nil)
	if resSatP.SemiStates["op_1"].Region != "Pozitif Doyum" || math.Abs(resSatP.ComponentVoltages["op_1"]-15.0) > 0.05 {
		t.Fatalf("OpAmp PosSat mismatch: region=%q Vout=%.4f", resSatP.SemiStates["op_1"].Region, resSatP.ComponentVoltages["op_1"])
	}

	// 2) Non-inverting amplifier: R1=10k, Rf=20k, Vin=2.0V -> Vout = +6.00V
	ni := adapter.NewEmptyProject("electronics")
	ni.Components = []adapter.Component{
		{ID: "src_vin", Type: "dc_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 2.0}, Pins: twoPin("+", "-")},
		{ID: "op_1", Type: "opamp", Label: "U1", X: 200, Y: 80, Props: map[string]any{"gain": 1e5, "vPos": 15.0, "vNeg": -15.0}, Pins: threePinOpAmp()},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 100, Y: 60, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rf", Type: "resistor", Label: "RF", X: 200, Y: 20, Props: map[string]any{"ohms": 20000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	ni.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 100},
		{ID: "w2", X1: 40, Y1: 140, X2: 60, Y2: 60},
		{ID: "w3", X1: 140, Y1: 60, X2: 160, Y2: 60},
		{ID: "w4", X1: 160, Y1: 60, X2: 160, Y2: 20},
		{ID: "w5", X1: 240, Y1: 20, X2: 240, Y2: 80},
	}
	resNI := adapter.NewEngine().Step(ni, nil, 0.01, true, nil)
	if resNI.SemiStates["op_1"].Region != "Lineer" || math.Abs(resNI.ComponentVoltages["op_1"]-6.0) > 0.02 {
		t.Fatalf("OpAmp NonInv mismatch: region=%q Vout=%.4f (exp +6.0)", resNI.SemiStates["op_1"].Region, resNI.ComponentVoltages["op_1"])
	}
	t.Logf("OpAmp: Inv=%.3fV NonInv=+%.3fV NegSat=%.2fV PosSat=+%.2fV",
		vOutInv, resNI.ComponentVoltages["op_1"], resSatN.ComponentVoltages["op_1"], resSatP.ComponentVoltages["op_1"])
}
