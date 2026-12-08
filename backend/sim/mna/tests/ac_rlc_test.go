// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestACSeriesRL12Vrms1H1k(t *testing.T) {
	// 12 Vrms 50 Hz + 1 H + 1 kOhm => VL_rms ~ 3.60 Vrms, VR_rms ~ 11.45 Vrms, phase ~ 90 deg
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
	watch := map[string]bool{"c:ind_l1": true, "c:res_r1": true}
	var res adapter.StepResult
	var sL, sR []adapter.ScopeSample
	// Run 80ms (4 cycles at 50 Hz) to reach steady state and fill 40ms RMS window.
	for i := 0; i < 80; i++ {
		res = eng.Step(p, nil, 0.001, true, watch)
		if i >= 40 {
			sL = append(sL, res.ScopeSamples["c:ind_l1"]...)
			sR = append(sR, res.ScopeSamples["c:res_r1"]...)
		}
	}

	vLrms := res.CompVoltagesRms["ind_l1"]
	vRrms := res.CompVoltagesRms["res_r1"]
	t.Logf("AC Series RL (12Vrms 50Hz, 1H, 1k): VLrms=%.4f V (exp 3.597), VRrms=%.4f V (exp 11.448)", vLrms, vRrms)
	if math.Abs(vLrms-3.597) > 0.10 {
		t.Fatalf("expected VL_rms ~ 3.60 V, got %.4f V", vLrms)
	}
	if math.Abs(vRrms-11.448) > 0.15 {
		t.Fatalf("expected VR_rms ~ 11.45 V, got %.4f V", vRrms)
	}

	// Measure phase difference between VL and VR (=I) from rising zero crossings.
	findZero := func(samples []adapter.ScopeSample) float64 {
		for k := 1; k < len(samples); k++ {
			if samples[k-1].V < 0 && samples[k].V >= 0 {
				f := -samples[k-1].V / (samples[k].V - samples[k-1].V)
				return samples[k-1].T + f*(samples[k].T-samples[k-1].T)
			}
		}
		return -1
	}
	tL := findZero(sL)
	tR := findZero(sR)
	if tL < 0 || tR < 0 {
		t.Fatalf("missing zero crossings: tL=%.6f tR=%.6f", tL, tR)
	}
	dtPhase := math.Mod(tR-tL+0.020, 0.020)
	if dtPhase > 0.010 {
		dtPhase = 0.020 - dtPhase
	}
	deg := (dtPhase / 0.020) * 360.0
	t.Logf("AC Series RL phase difference VL vs VR: %.2f deg (exp 90.00 deg)", deg)
	if math.Abs(deg-90.0) > 2.5 {
		t.Fatalf("expected ~90 deg phase shift between VL and VR, got %.2f deg", deg)
	}
}

func TestACDiodeRLRingingFreeCutoff(t *testing.T) {
	// 12 Vrms 50 Hz + D + 1 H + 1 kOhm:
	// Steady-state VL positive peak ~ +4.07 V, negative peak ~ -5.05 V, clean 0V cutoff without ringing.
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 120, Y: 60, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "ind_l1", Type: "inductor", Label: "L1", X: 220, Y: 60, Props: map[string]any{"inductance": 1.0}, Pins: twoPin("1", "2")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 300, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 180, Y2: 60},
		{ID: "w3", X1: 260, Y1: 60, X2: 300, Y2: 60},
		{ID: "w4", X1: 40, Y1: 140, X2: 300, Y2: 140},
	}

	eng := adapter.NewEngine()
	watch := map[string]bool{"c:ind_l1": true, "c:dio_d1": true}
	var sL, sD []adapter.ScopeSample
	// Run 60ms (3 cycles at 50 Hz); analyze last full cycle (40..60 ms).
	for i := 0; i < 60; i++ {
		res := eng.Step(p, nil, 0.001, true, watch)
		if i >= 40 {
			sL = append(sL, res.ScopeSamples["c:ind_l1"]...)
			sD = append(sD, res.ScopeSamples["c:dio_d1"]...)
		}
	}

	minVL, maxVL := math.Inf(1), math.Inf(-1)
	deepCutoffSamples := 0
	maxDeepCutoffAbsVL := 0.0
	signFlipsInCutoff := 0
	prevSign := 0
	for i, s := range sL {
		if s.V < minVL {
			minVL = s.V
		}
		if s.V > maxVL {
			maxVL = s.V
		}
		if math.Abs(sD[i].I) < 1e-6 && math.Abs(s.I) < 1e-6 {
			// Skip the single transition sample where dI/dt finishes collapsing from >1uA to ~0.
			if i > 0 && math.Abs(sL[i-1].I) < 1e-6 {
				deepCutoffSamples++
				if math.Abs(s.V) > maxDeepCutoffAbsVL {
					maxDeepCutoffAbsVL = math.Abs(s.V)
				}
				curSign := 0
				if s.V > 1e-3 {
					curSign = 1
				} else if s.V < -1e-3 {
					curSign = -1
				}
				if prevSign != 0 && curSign != 0 && curSign != prevSign {
					signFlipsInCutoff++
				}
				if curSign != 0 {
					prevSign = curSign
				}
			}
		}
	}
	t.Logf("AC + D + 1H + 1k: VL_pos_peak=%.3f V (exp ~+4.07), VL_neg_peak=%.3f V (exp ~-5.05), deep_cutoff_max|VL|=%.6f V (%d samples, signFlips=%d)",
		maxVL, minVL, maxDeepCutoffAbsVL, deepCutoffSamples, signFlipsInCutoff)
	if math.Abs(maxVL-4.07) > 0.45 {
		t.Fatalf("expected VL positive peak ~ +4.07 V, got %.3f V", maxVL)
	}
	if math.Abs(minVL-(-5.05)) > 0.45 {
		t.Fatalf("expected VL negative peak ~ -5.05 V, got %.3f V", minVL)
	}
	if deepCutoffSamples < 50 || maxDeepCutoffAbsVL > 0.05 || signFlipsInCutoff > 0 {
		t.Fatalf("expected ringing-free 0V inductor cutoff, got samples=%d max|VL|=%.4f V signFlips=%d",
			deepCutoffSamples, maxDeepCutoffAbsVL, signFlipsInCutoff)
	}
}

func TestACDiodeParallelLCTankResonance(t *testing.T) {
	// 12 Vrms 50 Hz + D + (100 uF || 10 mH) + 1 kOhm:
	// f0 = 1 / (2*pi*sqrt(100e-6 * 10e-3)) = 159.15 Hz.
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 120, Y: 80, Props: map[string]any{"diodeModel": "shockley", "forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "cap_c1", Type: "capacitor", Label: "C1", X: 240, Y: 40, Props: map[string]any{"capacitance": 100e-6}, Pins: twoPin("1", "2")},
		{ID: "ind_l1", Type: "inductor", Label: "L1", X: 240, Y: 120, Props: map[string]any{"inductance": 0.01}, Pins: twoPin("1", "2")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 340, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 80, X2: 80, Y2: 80},
		{ID: "w2", X1: 160, Y1: 80, X2: 200, Y2: 80},
		{ID: "w3", X1: 200, Y1: 40, X2: 200, Y2: 120},
		{ID: "w4", X1: 280, Y1: 40, X2: 280, Y2: 120},
		{ID: "w5", X1: 280, Y1: 80, X2: 340, Y2: 80},
		{ID: "w6", X1: 40, Y1: 160, X2: 340, Y2: 160},
	}

	eng := adapter.NewEngine()
	watch := map[string]bool{"c:cap_c1": true, "c:dio_d1": true}
	var tankOff []adapter.ScopeSample
	for i := 0; i < 60; i++ {
		res := eng.Step(p, nil, 0.001, true, watch)
		if res.ShortCircuit != nil && res.ShortCircuit.Active {
			t.Fatalf("unexpected short circuit: %s", res.ShortCircuit.Message)
		}
		// Collect samples during the cutoff window (t in [0.029, 0.041]s, i=29..40) where tank rings freely.
		if i >= 29 && i <= 40 {
			tankOff = append(tankOff, res.ScopeSamples["c:cap_c1"]...)
		}
	}

	freq := adapter.EstimateFrequency(tankOff)
	t.Logf("LC Tank (100uF || 10mH) cutoff resonance f_meas=%.2f Hz (exp 159.15 Hz)", freq)
	if math.Abs(freq-159.15) > 15.0 {
		t.Fatalf("expected LC tank resonant oscillation near 159.15 Hz, got %.2f Hz", freq)
	}
}

func TestRCChargingPotentiometerRIntAndCurrentSource(t *testing.T) {
	// 1. RC charging at t = tau = 1k * 100uF = 0.1s -> Vc ~ 6.32 V
	pRC := adapter.NewEmptyProject("electronics")
	pRC.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 60, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "cap_c1", Type: "capacitor", Label: "C1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"capacitance": 100e-6}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pRC.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}
	engRC := adapter.NewEngine()
	var resRC adapter.StepResult
	for i := 0; i < 10; i++ {
		resRC = engRC.Step(pRC, nil, 0.01, true, nil)
	}
	vc := resRC.ComponentVoltages["cap_c1"]
	t.Logf("RC Charging t=tau: Vc=%.4f V (exp 6.321 V)", vc)
	if vc < 6.25 || vc > 6.40 {
		t.Fatalf("expected Vc ~ 6.32V at t=tau, got %.4fV", vc)
	}

	// 2. Loaded Potentiometer: 10V across 10k pot @50% with 5k load -> Vw = 3.333 V
	pPot := adapter.NewEmptyProject("electronics")
	pPot.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		threePinPot(140, 100, 10000.0, 0.5),
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 5000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pPot.Wires = []adapter.Wire{
		{ID: "w_a", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w_a2", X1: 100, Y1: 60, X2: 100, Y2: 100},
		{ID: "w_w", X1: 140, Y1: 60, X2: 240, Y2: 60},
		{ID: "w_b", X1: 40, Y1: 140, X2: 180, Y2: 140},
		{ID: "w_b2", X1: 180, Y1: 140, X2: 180, Y2: 100},
		{ID: "w_rlg", X1: 180, Y1: 140, X2: 240, Y2: 140},
	}
	resPot := adapter.NewEngine().Step(pPot, nil, 0.01, true, nil)
	if math.Abs(resPot.PinVoltages["res_pot1"][1]-10.0/3.0) > 1e-3 ||
		math.Abs(resPot.WireCurrents["w_w"]-resPot.ComponentCurrents["res_rl"]) > 1e-6 {
		t.Fatalf("loaded pot mismatch: Vw=%.4f w_w=%.6f RL=%.6f",
			resPot.PinVoltages["res_pot1"][1], resPot.WireCurrents["w_w"], resPot.ComponentCurrents["res_rl"])
	}

	// 3. DC source rInt max power transfer (10V, rInt=2 -> P_max = 12.5W at RL=2)
	pMax := adapter.NewEmptyProject("electronics")
	pMax.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0, "rInt": 2.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "RL", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 2.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pMax.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60}, {ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140}}
	resMax := adapter.NewEngine().Step(pMax, nil, 0.01, true, nil)
	if math.Abs(resMax.ComponentPowers["res_r1"]-12.5) > 0.01 {
		t.Fatalf("expected max load power 12.5W, got %.4fW", resMax.ComponentPowers["res_r1"])
	}

	// 4. Open-circuit dc_current_source safety (V=0, I=0) and 100V compliance clamp
	pOpenI := adapter.NewEmptyProject("electronics")
	pOpenI.Components = []adapter.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
	}
	resOI := adapter.NewEngine().Step(pOpenI, nil, 0.01, true, nil)
	if math.Abs(resOI.ComponentVoltages["src_i1"]) > 1e-3 || math.Abs(resOI.ComponentCurrents["src_i1"]) > 1e-9 {
		t.Fatalf("expected open current source V=0 I=0, got V=%.6f I=%.9f", resOI.ComponentVoltages["src_i1"], resOI.ComponentCurrents["src_i1"])
	}

	pClamp := adapter.NewEmptyProject("electronics")
	pClamp.Components = []adapter.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pClamp.Wires = []adapter.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60}, {ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140}}
	resClamp := adapter.NewEngine().Step(pClamp, nil, 0.01, true, nil)
	if resClamp.ComponentVoltages["src_i1"] < 99.0 || resClamp.ComponentVoltages["src_i1"] > 101.0 {
		t.Fatalf("expected 100V compliance clamp, got %.4fV", resClamp.ComponentVoltages["src_i1"])
	}
}
