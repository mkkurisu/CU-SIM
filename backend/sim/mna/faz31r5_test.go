package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestOpenCircuitDCCurrentSourceSafeAndZero(t *testing.T) {
	// 1. Standalone 10 mA current source with no load (must NOT blow up to megavolts).
	pSolo := models.NewEmptyProject("electronics")
	pSolo.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
	}
	resSolo := NewEngine().Step(pSolo, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resSolo.ComponentVoltages["src_i1"]) > 1e-3 {
		t.Fatalf("expected open dc_current_source V ~ 0V, got %.6fV", resSolo.ComponentVoltages["src_i1"])
	}
	if math.Abs(resSolo.ComponentCurrents["src_i1"]) > 1e-9 || resSolo.CompCurrentsRms["src_i1"] > 1e-9 {
		t.Fatalf("expected open dc_current_source I=0A, got inst=%.9f rms=%.9f",
			resSolo.ComponentCurrents["src_i1"], resSolo.CompCurrentsRms["src_i1"])
	}

	// 2. 10 mA current source in series with open switch + 1k resistor, then closed switch.
	pSw := models.NewEmptyProject("electronics")
	pSw.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "sw_s1", Type: "switch_spst", Label: "S1", X: 140, Y: 60, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pSw.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}

	eng := NewEngine()
	resOpen := eng.Step(pSw, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resOpen.ComponentVoltages["src_i1"]) > 1e-3 || math.Abs(resOpen.ComponentCurrents["src_i1"]) > 1e-9 {
		t.Fatalf("expected open-switch dc_current_source V=0 I=0, got V=%.6f I=%.9f",
			resOpen.ComponentVoltages["src_i1"], resOpen.ComponentCurrents["src_i1"])
	}

	resClosed := eng.Step(pSw, map[string]bool{"sw_s1": true}, 0.01, true, nil)
	if math.Abs(resClosed.ComponentVoltages["res_r1"]-10.0) > 0.05 {
		t.Fatalf("expected closed-switch V_R1 ~ 10.0V, got %.4fV", resClosed.ComponentVoltages["res_r1"])
	}
	if math.Abs(resClosed.ComponentCurrents["src_i1"]-0.01) > 1e-5 ||
		math.Abs(resClosed.ComponentCurrents["res_r1"]-0.01) > 1e-5 {
		t.Fatalf("expected closed-switch I=10.00mA, got src=%.6f R=%.6f",
			resClosed.ComponentCurrents["src_i1"], resClosed.ComponentCurrents["res_r1"])
	}
}

func TestDCCurrentSourceComplianceClampAndParallelLoad(t *testing.T) {
	// 1. Over-compliance load (10 mA into 100 kOhm -> clamped at 100V, 1.0 mA).
	pHigh := models.NewEmptyProject("electronics")
	pHigh.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pHigh.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	resHigh := NewEngine().Step(pHigh, map[string]bool{}, 0.01, true, nil)
	vHigh := resHigh.ComponentVoltages["src_i1"]
	if vHigh < 99.0 || vHigh > 101.0 {
		t.Fatalf("expected compliance clamp near 100V, got %.4fV", vHigh)
	}
	if math.Abs(resHigh.ComponentCurrents["src_i1"]-0.001) > 1e-5 ||
		math.Abs(resHigh.ComponentCurrents["res_r1"]-0.001) > 1e-5 {
		t.Fatalf("expected clamped load current ~1.0mA, got src=%.6f R=%.6f",
			resHigh.ComponentCurrents["src_i1"], resHigh.ComponentCurrents["res_r1"])
	}

	// 2. Parallel load (100 ohm || 300 ohm = 75 ohm) must deliver full 10.00 mA.
	pPar := models.NewEmptyProject("electronics")
	pPar.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 300.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pPar.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 140, Y2: 140},
		{ID: "w4", X1: 140, Y1: 140, X2: 220, Y2: 140},
	}

	resPar := NewEngine().Step(pPar, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resPar.ComponentVoltages["src_i1"]-0.75) > 1e-3 {
		t.Fatalf("expected V=0.75V across parallel load, got %.5fV", resPar.ComponentVoltages["src_i1"])
	}
	if math.Abs(resPar.ComponentCurrents["src_i1"]-0.01) > 1e-5 {
		t.Fatalf("expected full 10.00mA from dc_current_source, got %.6fA", resPar.ComponentCurrents["src_i1"])
	}
	if math.Abs(resPar.ComponentCurrents["res_r1"]-0.0075) > 1e-5 ||
		math.Abs(resPar.ComponentCurrents["res_r2"]-0.0025) > 1e-5 {
		t.Fatalf("expected branch currents 7.5mA / 2.5mA, got R1=%.6f R2=%.6f",
			resPar.ComponentCurrents["res_r1"], resPar.ComponentCurrents["res_r2"])
	}
}
