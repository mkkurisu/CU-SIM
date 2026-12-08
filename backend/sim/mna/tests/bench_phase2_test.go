// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func BenchmarkTransformer1PhStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_ac", Type: "ac_source", Label: "VAC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 220.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "xf_1", Type: "transformer_1ph", Label: "T1", X: 140, Y: 100, Props: map[string]any{"turnsRatio": 10.0, "lPrimary": 80.0}, Pins: fourPin("P1", "P2", "S1", "S2")},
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
	eng.UpdateCircuit(p)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}

func BenchmarkOpAmpInvertingStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vin", Type: "ac_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 1.0, "frequency": 1000.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 100, Y: 60, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "op_1", Type: "opamp", Label: "U1", X: 200, Y: 80, Props: map[string]any{"gain": 1e5}, Pins: threePinOpAmp()},
		{ID: "res_rf", Type: "resistor", Label: "RF", X: 200, Y: 20, Props: map[string]any{"ohms": 100000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 60, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 160, Y2: 60},
		{ID: "w3", X1: 160, Y1: 60, X2: 160, Y2: 20},
		{ID: "w4", X1: 240, Y1: 20, X2: 240, Y2: 80},
		{ID: "w5", X1: 40, Y1: 140, X2: 160, Y2: 100},
	}
	eng := adapter.NewEngine()
	eng.UpdateCircuit(p)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}

func BenchmarkSCRLatchedStep(b *testing.B) {
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_vcc", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 140, Y: 60, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "scr_q1", Type: "scr", Label: "SCR1", X: 220, Y: 120, Pins: threePinVertGate("A", "K", "G")},
		{ID: "src_vg", Type: "dc_source", Label: "VG", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 80},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 160},
		{ID: "w4", X1: 100, Y1: 140, X2: 180, Y2: 140},
		{ID: "w5", X1: 100, Y1: 220, X2: 220, Y2: 160},
	}
	eng := adapter.NewEngine()
	eng.UpdateCircuit(p)
	_ = eng.StepCurrent(nil, 100e-6, true, nil)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = eng.StepCurrent(nil, 100e-6, true, nil)
	}
}
