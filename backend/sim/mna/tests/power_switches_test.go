// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestSCRLatchingAndACPhaseControl(t *testing.T) {
	// Part A: DC SCR latching, gate release retention, and load-interruption unlatching.
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vcc", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "sw_load", Type: "switch_spst", Label: "SWL", X: 120, Y: 60, Props: map[string]any{"closed": true}, Pins: twoPin("1", "2")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 220, Y: 60, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "scr_q1", Type: "scr", Label: "SCR1", X: 300, Y: 120, Props: map[string]any{"triggerI": 0.01, "holdingI": 0.01, "vf": 0.7}, Pins: threePinVertGate("A", "K", "G")},
		{ID: "src_vg", Type: "dc_source", Label: "VG", X: 100, Y: 200, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "sw_gate", Type: "switch_spst", Label: "SWG", X: 140, Y: 140, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
		{ID: "res_rg", Type: "resistor", Label: "RG", X: 220, Y: 140, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 300),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 180, Y2: 60},
		{ID: "w3", X1: 260, Y1: 60, X2: 300, Y2: 80},
		{ID: "w4", X1: 40, Y1: 140, X2: 40, Y2: 280},
		{ID: "w5", X1: 40, Y1: 280, X2: 300, Y2: 280},
		{ID: "w6", X1: 300, Y1: 280, X2: 300, Y2: 160},
		{ID: "w7", X1: 100, Y1: 240, X2: 100, Y2: 280},
		{ID: "w8", X1: 100, Y1: 160, X2: 100, Y2: 140},
	}

	eng := adapter.NewEngine()
	res0 := eng.Step(p, nil, 0.001, true, nil)
	if res0.SemiStates["scr_q1"].Region != "Kesim" || res0.ComponentCurrents["res_rl"] > 1e-4 {
		t.Fatalf("SCR initial should be Kesim, got region=%q I=%.6f", res0.SemiStates["scr_q1"].Region, res0.ComponentCurrents["res_rl"])
	}
	// Pulse gate closed -> latches ON
	res1 := eng.Step(p, map[string]bool{"sw_gate": true}, 0.001, true, nil)
	if res1.SemiStates["scr_q1"].Region != "İletimde (Mandallı)" || res1.ComponentCurrents["res_rl"] < 0.10 {
		t.Fatalf("SCR should trigger ON, got region=%q I=%.6f", res1.SemiStates["scr_q1"].Region, res1.ComponentCurrents["res_rl"])
	}
	// Release gate -> stays latched
	res2 := eng.Step(p, nil, 0.001, true, nil)
	if res2.SemiStates["scr_q1"].Region != "İletimde (Mandallı)" || res2.ComponentCurrents["res_rl"] < 0.10 {
		t.Fatalf("SCR failed to hold latch after gate open: region=%q I=%.6f", res2.SemiStates["scr_q1"].Region, res2.ComponentCurrents["res_rl"])
	}
	// Open load switch -> unlatches; reclose load switch -> remains OFF
	res3 := eng.Step(p, map[string]bool{"sw_load": true}, 0.001, true, nil)
	if res3.SemiStates["scr_q1"].Region != "Kesim" {
		t.Fatalf("SCR should unlatch when I < holdingI, got %q", res3.SemiStates["scr_q1"].Region)
	}
	res4 := eng.Step(p, nil, 0.001, true, nil)
	if res4.SemiStates["scr_q1"].Region != "Kesim" || res4.ComponentCurrents["res_rl"] > 1e-4 {
		t.Fatalf("SCR should stay Kesim after load recloses without gate pulse, got %q I=%.6f",
			res4.SemiStates["scr_q1"].Region, res4.ComponentCurrents["res_rl"])
	}
	t.Logf("SCR DC Latching: Trigger=%.4fA Hold=%.4fA Unlatch=%.2eA",
		res1.ComponentCurrents["res_rl"], res2.ComponentCurrents["res_rl"], res4.ComponentCurrents["res_rl"])

	// Part B: 50Hz AC phase-controlled half-wave rectification with PWM gate pulse
	ac := adapter.NewEmptyProject("electronics")
	ac.Components = []adapter.Component{
		{ID: "src_ac", Type: "ac_source", Label: "VAC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "scr_q1", Type: "scr", Label: "SCR1", X: 140, Y: 80, Rotation: 90, Props: map[string]any{"triggerI": 0.01, "holdingI": 0.01, "vf": 0.7}, Pins: threePinVertGate("A", "K", "G")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "src_pg", Type: "pwm_source", Label: "PG", X: 140, Y: 200, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 50.0, "dutyCycle": 8.0}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 180),
	}
	ac.Wires = []adapter.Wire{
		{ID: "wa1", X1: 40, Y1: 60, X2: 180, Y2: 80},
		{ID: "wa2", X1: 100, Y1: 80, X2: 240, Y2: 60},
		{ID: "wa3", X1: 40, Y1: 140, X2: 240, Y2: 140},
		{ID: "wa4", X1: 120, Y1: 40, X2: 140, Y2: 160},
		{ID: "wa5", X1: 140, Y1: 240, X2: 100, Y2: 80},
	}
	engAC := adapter.NewEngine()
	watch := map[string]bool{"c:res_rl": true}
	var samples []adapter.ScopeSample
	var resAC adapter.StepResult
	for i := 0; i < 4; i++ {
		resAC = engAC.Step(ac, nil, 0.01, true, watch)
		samples = append(samples, resAC.ScopeSamples["c:res_rl"]...)
	}
	vMax, vMin := 0.0, 0.0
	for _, s := range samples {
		if s.V > vMax {
			vMax = s.V
		}
		if s.V < vMin {
			vMin = s.V
		}
	}
	if vMax < 12.0 || vMin < -0.05 || resAC.CompVoltagesRms["res_rl"] < 6.0 {
		t.Fatalf("SCR AC half-wave mismatch: Vmax=%.3f Vmin=%.4f Vrms=%.3f", vMax, vMin, resAC.CompVoltagesRms["res_rl"])
	}
	t.Logf("SCR 50Hz AC Half-Wave: Vpeak=+%.2fV Vneg_min=%.4fV Vrms=%.3fV", vMax, vMin, resAC.CompVoltagesRms["res_rl"])
}

func TestGTOForcedTurnOff(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vcc", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 140, Y: 60, Props: map[string]any{"ohms": 60.0}, Pins: twoPin("1", "2")},
		{ID: "gto_q1", Type: "gto", Label: "GTO1", X: 280, Y: 120, Props: map[string]any{"triggerI": 0.01, "holdingI": 0.01, "turnOffGain": 4.0}, Pins: threePinVertGate("A", "K", "G")},
		{ID: "src_pg", Type: "dc_source", Label: "VPG", X: 80, Y: 240, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "sw_on", Type: "switch_spst", Label: "SWON", X: 160, Y: 140, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
		{ID: "src_ng", Type: "dc_source", Label: "VNG", X: 140, Y: 240, Rotation: 90, Props: map[string]any{"voltage": -5.0}, Pins: twoPin("+", "-")},
		{ID: "sw_off", Type: "switch_spst", Label: "SWOFF", X: 180, Y: 200, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 340),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 280, Y2: 80},
		{ID: "w3", X1: 40, Y1: 140, X2: 40, Y2: 320},
		{ID: "w4", X1: 40, Y1: 320, X2: 280, Y2: 320},
		{ID: "w5", X1: 280, Y1: 320, X2: 280, Y2: 160},
		{ID: "w6", X1: 80, Y1: 280, X2: 80, Y2: 320},
		{ID: "w7", X1: 80, Y1: 200, X2: 120, Y2: 140},
		{ID: "w8", X1: 200, Y1: 140, X2: 240, Y2: 140},
		{ID: "w9", X1: 140, Y1: 280, X2: 140, Y2: 320},
		{ID: "w10", X1: 220, Y1: 200, X2: 240, Y2: 140},
	}

	eng := adapter.NewEngine()
	_ = eng.Step(p, map[string]bool{"sw_on": true}, 0.001, true, nil)
	resHold := eng.Step(p, nil, 0.001, true, nil)
	if resHold.SemiStates["gto_q1"].Region != "İletimde (Mandallı)" || resHold.ComponentCurrents["res_rl"] < 0.15 {
		t.Fatalf("GTO should hold ON, got %q I=%.4f", resHold.SemiStates["gto_q1"].Region, resHold.ComponentCurrents["res_rl"])
	}
	resOff := eng.Step(p, map[string]bool{"sw_off": true}, 0.001, true, nil)
	if resOff.SemiStates["gto_q1"].Region != "Kesim" || resOff.ComponentCurrents["res_rl"] > 1e-3 {
		t.Fatalf("GTO forced turn-off failed: region=%q I=%.6f", resOff.SemiStates["gto_q1"].Region, resOff.ComponentCurrents["res_rl"])
	}
	resStay := eng.Step(p, nil, 0.001, true, nil)
	if resStay.SemiStates["gto_q1"].Region != "Kesim" {
		t.Fatalf("GTO should stay Kesim after negative gate released, got %q", resStay.SemiStates["gto_q1"].Region)
	}
	t.Logf("GTO Forced Turn-Off: Ion=%.4fA -> Ioff=%.2eA (%s)", resHold.ComponentCurrents["res_rl"], resOff.ComponentCurrents["res_rl"], resOff.SemiStates["gto_q1"].Region)
}

func TestDIACTriacACDimmer(t *testing.T) {
	// 120Vrms 50Hz AC dimmer: RL=100, TRIAC, RC trigger (4.7k + 470nF) -> DIAC (Vbo=32V) -> G
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_ac", Type: "ac_source", Label: "VAC", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 120.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 140, Y: 80, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "triac_1", Type: "triac", Label: "TR1", X: 240, Y: 120, Props: map[string]any{"triggerI": 0.01, "holdingI": 0.01}, Pins: threePinVertGate("MT2", "MT1", "G")},
		{ID: "res_rt", Type: "resistor", Label: "RT", X: 320, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 4700.0}, Pins: twoPin("1", "2")},
		{ID: "cap_ct", Type: "capacitor", Label: "CT", X: 320, Y: 200, Rotation: 90, Props: map[string]any{"capacitance": 470e-9}, Pins: twoPin("1", "2")},
		{ID: "diac_1", Type: "diac", Label: "D1", X: 260, Y: 140, Props: map[string]any{"vbo": 32.0, "holdingI": 0.005}, Pins: twoPin("MT1", "MT2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w2", X1: 180, Y1: 80, X2: 240, Y2: 80},
		{ID: "w3", X1: 240, Y1: 80, X2: 320, Y2: 60},
		{ID: "w4", X1: 320, Y1: 140, X2: 320, Y2: 160},
		{ID: "w5", X1: 300, Y1: 140, X2: 320, Y2: 140},
		{ID: "w6", X1: 220, Y1: 140, X2: 200, Y2: 140},
		{ID: "w7", X1: 40, Y1: 160, X2: 240, Y2: 160},
		{ID: "w8", X1: 240, Y1: 160, X2: 320, Y2: 240},
	}

	eng := adapter.NewEngine()
	watch := map[string]bool{"c:res_rl": true}
	var samples []adapter.ScopeSample
	var res adapter.StepResult
	for i := 0; i < 8; i++ {
		res = eng.Step(p, nil, 0.01, true, watch)
		if i >= 2 {
			samples = append(samples, res.ScopeSamples["c:res_rl"]...)
		}
	}
	iMax, iMin := 0.0, 0.0
	hasDeadBand := false
	for _, s := range samples {
		if s.I > iMax {
			iMax = s.I
		}
		if s.I < iMin {
			iMin = s.I
		}
		if math.Abs(s.I) < 0.01 {
			hasDeadBand = true
		}
	}
	symDiff := math.Abs(iMax+iMin) / math.Max(0.1, iMax)
	if iMax < 1.0 || iMin > -1.0 || symDiff > 0.15 || !hasDeadBand {
		t.Fatalf("DIAC+TRIAC dimmer mismatch: Imax=+%.3f Imin=%.3f symDiff=%.3f dead=%t Irms=%.3f",
			iMax, iMin, symDiff, hasDeadBand, res.CompCurrentsRms["res_rl"])
	}
	t.Logf("DIAC+TRIAC 50Hz Dimmer: Imax=+%.3fA Imin=%.3fA Irms=%.3fA (sym=%.1f%%)",
		iMax, iMin, res.CompCurrentsRms["res_rl"], 100*symDiff)
}

func TestIGBTSwitchingAnd1kHzPWM(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vcc", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 24.0}, Pins: twoPin("+", "-")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 10.0}, Pins: twoPin("1", "2")},
		{ID: "igbt_1", Type: "igbt", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"vt": 4.0, "k": 1.0, "vceSat": 1.5, "rOn": 0.1}, Pins: threePinSemi("G", "C", "E")},
		{ID: "src_vg", Type: "dc_source", Label: "VG", X: 100, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 0.0}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 100, 200),
		gndComp("gnd_3", 220, 200),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 100, Y1: 100, X2: 160, Y2: 140},
	}

	eng := adapter.NewEngine()
	resOff := eng.Step(p, nil, 0.005, true, nil)
	if resOff.SemiStates["igbt_1"].Region != "Kesim" || math.Abs(resOff.SemiStates["igbt_1"].I2) > 1e-6 {
		t.Fatalf("IGBT Vge=0 expected Kesim, got %q Ic=%.3e", resOff.SemiStates["igbt_1"].Region, resOff.SemiStates["igbt_1"].I2)
	}

	pOn := p.Clone()
	pOn.Components[3].Props["voltage"] = 12.0
	resOn := eng.Step(pOn, nil, 0.005, true, nil)
	stOn := resOn.SemiStates["igbt_1"]
	if stOn.Region != "Doyum" || math.Abs(stOn.V2-1.5) > 0.35 || math.Abs(stOn.I2-2.25) > 0.2 {
		t.Fatalf("IGBT Vge=12V expected Doyum (Vce~1.5V Ic~2.25A), got %q Vce=%.3f Ic=%.3f",
			stOn.Region, stOn.V2, stOn.I2)
	}

	// 1 kHz PWM switching stability test
	pPWM := p.Clone()
	pPWM.Components[3] = adapter.Component{
		ID: "src_vg", Type: "pwm_source", Label: "PWM", X: 100, Y: 140, Rotation: 90,
		Props: map[string]any{"vHigh": 12.0, "vLow": 0.0, "frequency": 1000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-"),
	}
	engPWM := adapter.NewEngine()
	watch := map[string]bool{"c:res_rl": true}
	var samples []adapter.ScopeSample
	for i := 0; i < 10; i++ {
		r := engPWM.Step(pPWM, nil, 0.001, true, watch)
		if math.IsNaN(r.ComponentCurrents["res_rl"]) || math.IsInf(r.ComponentCurrents["res_rl"], 0) {
			t.Fatalf("NaN/Inf in IGBT 1kHz PWM on step %d", i)
		}
		samples = append(samples, r.ScopeSamples["c:res_rl"]...)
	}
	fMeas := adapter.EstimateFrequency(samples)
	if math.Abs(fMeas-1000.0) > 25.0 {
		t.Fatalf("IGBT 1kHz PWM frequency mismatch: f=%.2f Hz", fMeas)
	}
	t.Logf("IGBT: Off(%.2eA) On(Vce=%.3fV Ic=%.3fA %s) PWM(f=%.2fHz)",
		resOff.SemiStates["igbt_1"].I2, stOn.V2, stOn.I2, stOn.Region, fMeas)
}
