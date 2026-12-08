// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func TestOptocouplerGalvanicIsolation(t *testing.T) {
	// Completely separated islands: input 5V->380R->LED(Vf=1.2V -> If=10mA) and output 10V->RL->Opto(C,E).
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_in", Type: "dc_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "sw_in", Type: "switch_spst", Label: "SW", X: 100, Y: 60, Props: map[string]any{"closed": true}, Pins: twoPin("1", "2")},
		{ID: "res_rin", Type: "resistor", Label: "RIN", X: 180, Y: 60, Props: map[string]any{"ohms": 380.0}, Pins: twoPin("1", "2")},
		{ID: "opto_1", Type: "optocoupler", Label: "U1", X: 260, Y: 100, Props: map[string]any{"ctr": 1.0, "vf": 1.2, "vceSat": 0.2}, Pins: fourPin("A", "K", "C", "E")},
		{ID: "src_out", Type: "dc_source", Label: "VOUT", X: 440, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 360, Y: 60, Props: map[string]any{"ohms": 500.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_in", 40, 180), // Output island intentionally has NO explicit GND (multi-island fallback!)
	}
	p.Wires = []adapter.Wire{
		{ID: "wi1", X1: 40, Y1: 60, X2: 60, Y2: 60},
		{ID: "wi2", X1: 140, Y1: 60, X2: 140, Y2: 60},
		{ID: "wi3", X1: 220, Y1: 60, X2: 220, Y2: 80},
		{ID: "wi4", X1: 40, Y1: 140, X2: 220, Y2: 120},
		{ID: "wo1", X1: 440, Y1: 60, X2: 400, Y2: 60},
		{ID: "wo2", X1: 320, Y1: 60, X2: 300, Y2: 80},
		{ID: "wo3", X1: 440, Y1: 140, X2: 300, Y2: 120},
	}

	eng := adapter.NewEngine()
	// Active region: RL=500 -> Ic capped at CTR*If ~ 10mA -> Vce ~ 5.0V
	resAct := eng.Step(p, nil, 0.01, true, nil)
	stAct := resAct.SemiStates["opto_1"]
	if stAct.Region != "Aktif" || math.Abs(stAct.I1-0.010) > 5e-4 || math.Abs(stAct.I2-0.010) > 5e-4 || math.Abs(stAct.V2-5.0) > 0.3 {
		t.Fatalf("Opto Active mismatch: region=%q If=%.5f Ic=%.5f Vce=%.3f", stAct.Region, stAct.I1, stAct.I2, stAct.V2)
	}

	// Saturation region: RL=2000 -> Ic=4.9mA < 10mA -> Vce <= VceSat
	pSat := p.Clone()
	pSat.Components[5].Props["ohms"] = 2000.0
	resSat := eng.Step(pSat, nil, 0.01, true, nil)
	stSat := resSat.SemiStates["opto_1"]
	if stSat.Region != "Doyum" || stSat.V2 > 0.25 {
		t.Fatalf("Opto Sat mismatch: region=%q Vce=%.4f Ic=%.5f", stSat.Region, stSat.V2, stSat.I2)
	}

	// Cutoff: input switch opened -> If=0, Ic<1uA
	resCut := eng.Step(p, map[string]bool{"sw_in": true}, 0.01, true, nil)
	stCut := resCut.SemiStates["opto_1"]
	if stCut.Region != "Kesim" || stCut.I2 > 1e-6 {
		t.Fatalf("Opto Cutoff mismatch: region=%q Ic=%.3e", stCut.Region, stCut.I2)
	}
	t.Logf("Opto Isolated: Act(If=%.2fmA Ic=%.2fmA Vce=%.2fV) Sat(Vce=%.3fV) Cut(Ic=%.2eA)",
		stAct.I1*1e3, stAct.I2*1e3, stAct.V2, stSat.V2, stCut.I2)
}

func TestRegulator7805AndLM317(t *testing.T) {
	// 1) LM7805 fixed regulator
	p := adapter.NewEmptyProject("electronics")
	p.Components = []adapter.Component{
		{ID: "src_in", Type: "dc_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "reg_1", Type: "reg_78xx", Label: "7805", X: 140, Y: 60, Props: map[string]any{"vOut": 5.0, "vDropout": 2.0, "iMax": 1.0}, Pins: threePinReg("GND")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 180),
	}
	p.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 240, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 140, Y2: 100},
		{ID: "w4", X1: 140, Y1: 100, X2: 240, Y2: 140},
	}
	eng := adapter.NewEngine()
	resReg := eng.Step(p, nil, 0.01, true, nil)
	if resReg.SemiStates["reg_1"].Region != "Regülasyon" ||
		math.Abs(resReg.ComponentVoltages["res_rl"]-5.0) > 0.05 ||
		math.Abs(resReg.ComponentCurrents["res_rl"]-0.05) > 0.001 {
		t.Fatalf("7805 Reg mismatch: region=%q V=%.4f I=%.5f",
			resReg.SemiStates["reg_1"].Region, resReg.ComponentVoltages["res_rl"], resReg.ComponentCurrents["res_rl"])
	}

	pDrop := p.Clone()
	pDrop.Components[0].Props["voltage"] = 5.5
	resDrop := eng.Step(pDrop, nil, 0.01, true, nil)
	if resDrop.SemiStates["reg_1"].Region != "Dropout" || math.Abs(resDrop.ComponentVoltages["res_rl"]-3.5) > 0.05 {
		t.Fatalf("7805 Dropout mismatch: region=%q V=%.4f", resDrop.SemiStates["reg_1"].Region, resDrop.ComponentVoltages["res_rl"])
	}

	pLim := p.Clone()
	pLim.Components[2].Props["ohms"] = 2.0
	resLim := eng.Step(pLim, nil, 0.01, true, nil)
	if resLim.SemiStates["reg_1"].Region != "Akım Sınırı" || math.Abs(resLim.ComponentCurrents["res_rl"]-1.0) > 0.02 || !resLim.SemiStates["reg_1"].Overload {
		t.Fatalf("7805 CurrentLimit mismatch: region=%q I=%.4f overload=%t",
			resLim.SemiStates["reg_1"].Region, resLim.ComponentCurrents["res_rl"], resLim.SemiStates["reg_1"].Overload)
	}

	// 2) LM317 adjustable regulator: R1=240, R2=720 -> Vout = 1.25*(1 + 720/240) + 50uA*720 = 5.036V
	p317 := adapter.NewEmptyProject("electronics")
	p317.Components = []adapter.Component{
		{ID: "src_in", Type: "dc_source", Label: "VIN", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "reg_317", Type: "reg_lm317", Label: "LM317", X: 140, Y: 60, Props: map[string]any{"vRef": 1.25, "iAdj": 50e-6, "vDropout": 2.0, "iMax": 1.5}, Pins: threePinReg("ADJ")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 200, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 240.0}, Pins: twoPin("1", "2")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 200, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 720.0}, Pins: twoPin("1", "2")},
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 280, Y: 120, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 240),
	}
	p317.Wires = []adapter.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 200, Y2: 60},
		{ID: "w3", X1: 200, Y1: 60, X2: 280, Y2: 80},
		{ID: "w4", X1: 140, Y1: 100, X2: 200, Y2: 140},
		{ID: "w5", X1: 40, Y1: 140, X2: 200, Y2: 220},
		{ID: "w6", X1: 200, Y1: 220, X2: 280, Y2: 160},
	}
	res317 := adapter.NewEngine().Step(p317, nil, 0.01, true, nil)
	v317 := res317.ComponentVoltages["res_rl"]
	if res317.SemiStates["reg_317"].Region != "Regülasyon" || math.Abs(v317-5.036) > 0.05 {
		t.Fatalf("LM317 mismatch: region=%q Vout=%.4f V (exp ~5.036 V)", res317.SemiStates["reg_317"].Region, v317)
	}
	t.Logf("7805(Reg=%.3fV Drop=%.3fV Lim=%.3fA) | LM317(Vout=%.4fV exp 5.036V)",
		resReg.ComponentVoltages["res_rl"], resDrop.ComponentVoltages["res_rl"], resLim.ComponentCurrents["res_rl"], v317)
}
