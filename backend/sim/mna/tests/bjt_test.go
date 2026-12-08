// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestBJTFixedBiasCU(t *testing.T) {
	// CU Notes Fig 6.5: VCC=12V, RB=240k, RC=2.2k, beta=50 -> Ib~47.08uA, Ic~2.35mA, Vce~6.83V
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 240000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 2200.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 50.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 220, Y2: 20},
	}

	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	st := res.SemiStates["tr_q1"]
	t.Logf("BJT Fixed Bias: Ib=%.2f uA (exp 47.08), Ic=%.3f mA (exp 2.35), Vce=%.3f V (exp 6.83), Region=%q",
		st.I1*1e6, st.I2*1e3, st.V2, st.Region)
	if math.Abs(st.I1-47.08e-6) > 2e-6 || math.Abs(st.I2-2.35e-3) > 0.1e-3 || math.Abs(st.V2-6.83) > 0.25 || st.Region != "Aktif" {
		t.Fatalf("unexpected BJT fixed-bias result: %+v", st)
	}
}

func TestBJTVoltageDividerBiasCU(t *testing.T) {
	// CU Notes Fig 6.29: VCC=22V, R1=39k, R2=3.9k, RC=10k, RE=1.5k, beta=100 -> Ic~0.84mA, Vce~12.34V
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

	res := adapter.NewEngine().Step(p, nil, 0.01, true, nil)
	st := res.SemiStates["tr_q1"]
	t.Logf("BJT Divider Bias: Ic=%.3f mA (exp 0.84), Vce=%.3f V (exp 12.34), Region=%q", st.I2*1e3, st.V2, st.Region)
	if math.Abs(st.I2-0.84e-3) > 0.05e-3 || math.Abs(st.V2-12.34) > 0.3 || st.Region != "Aktif" {
		t.Fatalf("unexpected BJT voltage-divider result: %+v", st)
	}
}

func TestBJTNPNSaturationAndPNPTopEmitter200Steps(t *testing.T) {
	// NPN Saturation: VCC=5V, RB=10k, RC=1k -> Doyum (|Vce| <= 0.35V)
	pNpn := adapter.NewEmptyProject("electronics")
	pNpn.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	pNpn.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 220, Y2: 20},
	}

	// PNP Saturation (E top at +5V, C bottom -> RC -> GND, B -> 10k -> GND)
	pPnpSat := adapter.NewEmptyProject("electronics")
	pPnpSat.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemiTopRef("B", "C", "E")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	pPnpSat.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 100, X2: 220, Y2: 100},
		{ID: "w2", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}

	// PNP Cutoff (Base pulled to +5V same as Emitter)
	pPnpCut := adapter.NewEmptyProject("electronics")
	pPnpCut.Components = []adapter.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 140, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemiTopRef("B", "C", "E")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_3", 220, 280),
	}
	pPnpCut.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 100, X2: 220, Y2: 100},
		{ID: "w2", X1: 140, Y1: 80, X2: 40, Y2: 100},
		{ID: "w3", X1: 140, Y1: 160, X2: 160, Y2: 140},
	}

	for _, tc := range []struct {
		name       string
		proj       adapter.Project
		wantRegion string
		maxVceAbs  float64
	}{
		{"npn_sat", pNpn, "Doyum", 0.35},
		{"pnp_sat", pPnpSat, "Doyum", 0.35},
		{"pnp_cut", pPnpCut, "Kesim", 10.0},
	} {
		eng := adapter.NewEngine()
		minVce, maxVce := math.Inf(1), math.Inf(-1)
		minIc, maxIc := math.Inf(1), math.Inf(-1)
		var lastSt adapter.SemiState
		for step := 0; step < 200; step++ {
			res := eng.Step(tc.proj, nil, 100e-6, true, nil)
			st := res.SemiStates["tr_q1"]
			lastSt = st
			if st.V2 < minVce {
				minVce = st.V2
			}
			if st.V2 > maxVce {
				maxVce = st.V2
			}
			if st.I2 < minIc {
				minIc = st.I2
			}
			if st.I2 > maxIc {
				maxIc = st.I2
			}
		}
		t.Logf("%s (200 steps): Region=%q Vce=%.4f V Ic=%.4f mA dVce=%.2e dIc=%.2e",
			tc.name, lastSt.Region, lastSt.V2, lastSt.I2*1e3, maxVce-minVce, maxIc-minIc)
		if lastSt.Region != tc.wantRegion || math.Abs(lastSt.V2) > tc.maxVceAbs {
			t.Fatalf("%s: expected region=%q |Vce|<=%.2f, got %+v", tc.name, tc.wantRegion, tc.maxVceAbs, lastSt)
		}
		if maxVce-minVce > 1e-6 || maxIc-minIc > 1e-6 {
			t.Fatalf("%s: DC oscillation detected over 200 steps! dVce=%.3e dIc=%.3e", tc.name, maxVce-minVce, maxIc-minIc)
		}
	}
}
