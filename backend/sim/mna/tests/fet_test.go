// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestJFETSelfBiasAndPJFET(t *testing.T) {
	// CU Notes p.158: VDD=20V, RD=3.3k, RS=1k, RG=1M, Idss=8mA, Vp=-6V -> Vgs~-2.59V, Id~2.59mA, Vds~8.86V
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 20.0}, Pins: twoPin("+", "-")},
		{ID: "res_rg", Type: "resistor", Label: "RG", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 1000000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 3300.0}, Pins: twoPin("1", "2")},
		{ID: "res_rs", Type: "resistor", Label: "RS", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_j1", Type: "jfet_n", Label: "J1", X: 200, Y: 140, Props: map[string]any{"idss": 0.008, "vp": -6.0}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}

	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	st := res.SemiStates["tr_j1"]
	t.Logf("N-JFET Self-Bias: Vgs=%.3f V (exp -2.59), Id=%.3f mA (exp 2.59), Vds=%.3f V (exp 8.86), Region=%q",
		st.V1, st.I2*1e3, st.V2, st.Region)
	if math.Abs(st.V1-(-2.59)) > 0.05 || math.Abs(st.I2-2.59e-3) > 0.05e-3 || math.Abs(st.V2-8.86) > 0.2 || st.Region != "Doyum" {
		t.Fatalf("unexpected N-JFET self-bias: %+v", st)
	}

	p.Components[0].Props["voltage"] = -20.0
	p.Components[4].Type = "jfet_p"
	p.Components[4].Props["vp"] = 6.0
	resP := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	stP := resP.SemiStates["tr_j1"]
	if stP.Region != "Doyum" || math.Abs(stP.V1-2.59) > 0.05 || math.Abs(stP.V2-(-8.86)) > 0.2 {
		t.Fatalf("unexpected P-JFET self-bias: %+v", stP)
	}
}

func TestJFETPositive12VGateClampAndRegions(t *testing.T) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vgg", Type: "dc_source", Label: "VGG", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "src_vdd", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rg", Type: "resistor", Label: "RG", X: 130, Y: 140, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 330.0}, Pins: twoPin("1", "2")},
		{ID: "tr_j1", Type: "jfet_n", Label: "J1", X: 200, Y: 140, Props: map[string]any{"idss": 0.008, "vp": -4.0}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 100, 240),
		gndComp("gnd_3", 220, 200),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 100, Y1: 140, X2: 90, Y2: 140},
		{ID: "w3", X1: 170, Y1: 140, X2: 160, Y2: 140},
	}

	eng := adapter.NewEngine()
	resPos := eng.Step(p, nil, 0.001, true, nil)
	stPos := resPos.SemiStates["tr_j1"]
	t.Logf("N-JFET +12V Gate Clamp: Vgs=%.3f V (<0.85V), Id=%.3f mA (<15mA)", stPos.V1, stPos.I2*1e3)
	if math.Abs(stPos.I2) > 0.015 || stPos.V1 > 0.85 {
		t.Fatalf("N-JFET gate diode clamp failed: %+v", stPos)
	}

	p.Components[0].Props["voltage"] = 0.0
	p.Components[1].Props["voltage"] = 11.64
	if st := eng.Step(p, nil, 0.001, true, nil).SemiStates["tr_j1"]; st.Region != "Doyum" || math.Abs(st.I2-0.008) > 0.2e-3 {
		t.Fatalf("expected Doyum Id~8mA, got %+v", st)
	}
	p.Components[1].Props["voltage"] = 4.0
	if st := eng.Step(p, nil, 0.001, true, nil).SemiStates["tr_j1"]; st.Region != "Ohmik" {
		t.Fatalf("expected Ohmik, got %+v", st)
	}
	p.Components[0].Props["voltage"] = -5.0
	if st := eng.Step(p, nil, 0.001, true, nil).SemiStates["tr_j1"]; st.Region != "Kesim" || math.Abs(st.I2) > 1e-6 {
		t.Fatalf("expected Kesim, got %+v", st)
	}
}

func TestNMOSAndPMOSHighSideFloatingGate(t *testing.T) {
	buildPMOS := func(withPullUp bool) adapter.Project {
		p := adapter.NewEmptyProject("electronics")
		p.Components = []adapter.Component{
			{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
			{ID: "tr_m2", Type: "mosfet_p", Label: "M2", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": -2.0, "k": 0.002, "bodyDiode": false}, Pins: threePinSemiTopRef("G", "D", "S")},
			{ID: "led_6", Type: "led", Label: "LED6", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"forwardVoltage": 2.0, "nominalCurrent": 0.02}, Pins: twoPin("A", "K")},
			{ID: "res_rload", Type: "resistor", Label: "R1", X: 220, Y: 300, Rotation: 90, Props: map[string]any{"ohms": 220.0}, Pins: twoPin("1", "2")},
			{ID: "sw_1", Type: "switch_spst", Label: "S1", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 200),
			gndComp("gnd_2", 220, 360),
			gndComp("gnd_3", 100, 240),
		}
		p.Wires = []adapter.Wire{
			{ID: "w_vdd", X1: 40, Y1: 100, X2: 220, Y2: 100},
			{ID: "w_gate", X1: 100, Y1: 140, X2: 160, Y2: 140},
		}
		if withPullUp {
			p.Components = append(p.Components, adapter.Component{
				ID: "res_r9", Type: "resistor", Label: "R9", X: 100, Y: 60, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2"),
			})
			p.Wires = append(p.Wires,
				adapter.Wire{ID: "w_pu1", X1: 60, Y1: 60, X2: 60, Y2: 100},
				adapter.Wire{ID: "w_pu2", X1: 140, Y1: 60, X2: 140, Y2: 141.5},
			)
		}
		return p
	}

	resFloat := adapter.NewEngine().Step(buildPMOS(false), nil, 0.001, true, nil)
	stF := resFloat.SemiStates["tr_m2"]
	if stF.Region != "Kesim" || math.Abs(stF.V1) > 0.05 || math.Abs(stF.I2) > 1e-6 || resFloat.ComponentStates["led_6"] {
		t.Fatalf("expected floating-gate P-MOS Kesim & LED OFF, got %+v", stF)
	}

	eng := adapter.NewEngine()
	pPull := buildPMOS(true)
	if st := eng.Step(pPull, nil, 0.001, true, nil).SemiStates["tr_m2"]; st.Region != "Kesim" {
		t.Fatalf("expected open-switch P-MOS Kesim, got %+v", st)
	}
	resOn := eng.Step(pPull, map[string]bool{"sw_1": true}, 0.001, true, nil)
	stOn := resOn.SemiStates["tr_m2"]
	t.Logf("P-MOS High-Side ON: Vgs=%.3f V, Id=%.3f mA, Region=%q, LED=%v",
		stOn.V1, stOn.I2*1e3, stOn.Region, resOn.ComponentStates["led_6"])
	if stOn.Region == "Kesim" || math.Abs(stOn.V1-(-5.0)) > 0.05 || !resOn.ComponentStates["led_6"] {
		t.Fatalf("expected P-MOS ON with Vgs~-5V & LED ON, got %+v", stOn)
	}
}

func TestEMOSFETAndDMOSFETAndBodyDiode(t *testing.T) {
	// E-MOSFET: Vt=2.5V, k=0.3mA/V^2, Vgs=6V -> Id=3.675mA, gm=2.1mS
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vgg", Type: "dc_source", Label: "VGG", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"voltage": 6.0}, Pins: twoPin("+", "-")},
		{ID: "src_vdd", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_m1", Type: "mosfet_n", Label: "M1", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": false}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 100, 240),
		gndComp("gnd_3", 220, 200),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 100, Y1: 140, X2: 160, Y2: 140},
	}

	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	st := res.SemiStates["tr_m1"]
	t.Logf("E-MOSFET (Vt=2.5, k=0.3mA/V^2, Vgs=6V): Id=%.4f mA (exp 3.675), gm=%.4f mS (exp 2.100), Region=%q",
		st.I2*1e3, st.Gm*1e3, st.Region)
	if math.Abs(st.I2-3.675e-3) > 0.05e-3 || math.Abs(st.Gm-2.1e-3) > 0.05e-3 || st.Region != "Doyum" {
		t.Fatalf("unexpected E-MOSFET result: %+v", st)
	}

	// D-MOSFET enhancement regime (Vgs=+1V, Idss=8mA, Vp=-4V -> Id=12.5mA)
	p.Components[0].Props["voltage"] = 1.0
	p.Components[2].Props["ohms"] = 200.0
	p.Components[3].Props = map[string]any{"mosfetMode": "depletion", "idss": 0.008, "vp": -4.0}
	if stD := adapter.NewEngine().Step(p, nil, 0.01, true, nil).SemiStates["tr_m1"]; math.Abs(stD.I2-12.5e-3) > 0.2e-3 {
		t.Fatalf("expected D-MOSFET Id~12.5mA, got %.4fmA", stD.I2*1e3)
	}

	// Body diode reverse conduction: Vgs=0, VDD=-2V, RD=100 ohm, bodyDiode=true
	p.Components[0].Props["voltage"] = 0.0
	p.Components[1].Props["voltage"] = -2.0
	p.Components[2].Props["ohms"] = 100.0
	p.Components[3].Props = map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": true}
	if stB := adapter.NewEngine().Step(p, nil, 0.01, true, nil).SemiStates["tr_m1"]; stB.I2 >= -0.005 {
		t.Fatalf("expected reverse body diode conduction Id<-5mA, got %.4fmA", stB.I2*1e3)
	}
}
