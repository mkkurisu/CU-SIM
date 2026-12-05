package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestEstimateFrequency50HzSineAndHalfWaveAndFullWave(t *testing.T) {
	// 1. 50 Hz AC Sine
	pSine := models.NewEmptyProject("electronics")
	pSine.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pSine.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}
	engSine := NewEngine()
	watch := map[string]bool{"c:res_r1": true}
	var sineSamples []models.ScopeSample
	for i := 0; i < 600; i++ {
		res := engSine.Step(pSine, map[string]bool{}, 100e-6, true, watch)
		sineSamples = append(sineSamples, res.ScopeSamples["c:res_r1"]...)
	}
	if f := EstimateFrequency(sineSamples); math.Abs(f-50.0) > 0.5 {
		t.Fatalf("expected 50Hz sine frequency ~50.0Hz, got %.3fHz", f)
	}

	// 2. 50 Hz Half-Wave Rectifier (all >= 0V, must report ~50.0 Hz, not DC)
	pHalf := models.NewEmptyProject("electronics")
	pHalf.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pHalf.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}
	engHalf := NewEngine()
	var halfSamples []models.ScopeSample
	for i := 0; i < 600; i++ {
		res := engHalf.Step(pHalf, map[string]bool{}, 100e-6, true, watch)
		halfSamples = append(halfSamples, res.ScopeSamples["c:res_r1"]...)
	}
	if f := EstimateFrequency(halfSamples); math.Abs(f-50.0) > 0.5 {
		t.Fatalf("expected half-wave rectifier frequency ~50.0Hz, got %.3fHz", f)
	}

	// 3. 50 Hz Full-Wave 4-Diode Bridge Rectifier (must report ~100.0 Hz)
	pFull := models.NewEmptyProject("electronics")
	pFull.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Rotation: 0, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d2", Type: "diode", Label: "D2", X: 140, Y: 140, Rotation: 0, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d3", Type: "diode", Label: "D3", X: 100, Y: 220, Rotation: 270, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "dio_d4", Type: "diode", Label: "D4", X: 180, Y: 220, Rotation: 270, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 260, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 260, 280),
	}
	pFull.Wires = []models.Wire{
		{ID: "w_actop1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w_actop2", X1: 60, Y1: 60, X2: 60, Y2: 180},
		{ID: "w_actop3", X1: 60, Y1: 180, X2: 100, Y2: 180},
		{ID: "w_acbot1", X1: 40, Y1: 140, X2: 100, Y2: 140},
		{ID: "w_acbot2", X1: 80, Y1: 140, X2: 80, Y2: 200},
		{ID: "w_acbot3", X1: 80, Y1: 200, X2: 180, Y2: 200},
		{ID: "w_acbot4", X1: 180, Y1: 200, X2: 180, Y2: 180},
		{ID: "w_dcpos1", X1: 180, Y1: 60, X2: 260, Y2: 60},
		{ID: "w_dcpos2", X1: 180, Y1: 140, X2: 220, Y2: 140},
		{ID: "w_dcpos3", X1: 220, Y1: 140, X2: 220, Y2: 60},
		{ID: "w_dcneg1", X1: 100, Y1: 260, X2: 260, Y2: 260},
		{ID: "w_dcneg2", X1: 260, Y1: 260, X2: 260, Y2: 140},
	}
	engFull := NewEngine()
	var fullSamples []models.ScopeSample
	for i := 0; i < 600; i++ {
		res := engFull.Step(pFull, map[string]bool{}, 100e-6, true, watch)
		if res.ShortCircuit != nil && res.ShortCircuit.Active {
			t.Fatalf("unexpected short circuit in bridge rectifier: %+v", res.ShortCircuit)
		}
		fullSamples = append(fullSamples, res.ScopeSamples["c:res_r1"]...)
	}
	if f := EstimateFrequency(fullSamples); math.Abs(f-100.0) > 1.0 {
		t.Fatalf("expected full-wave bridge rectifier frequency ~100.0Hz, got %.3fHz", f)
	}

	// 4. Pure DC must return 0 Hz
	dcSamples := []models.ScopeSample{
		{T: 0.00, V: 5.0, I: 0.005},
		{T: 0.01, V: 5.0, I: 0.005},
		{T: 0.02, V: 5.0, I: 0.005},
		{T: 0.03, V: 5.0, I: 0.005},
		{T: 0.04, V: 5.0, I: 0.005},
		{T: 0.05, V: 5.0, I: 0.005},
	}
	if f := EstimateFrequency(dcSamples); f != 0 {
		t.Fatalf("expected pure DC frequency 0, got %.3fHz", f)
	}
}

func TestTwoSeparateGndSymbolsCarryReturnWireCurrent(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_2", 140, 200),
	}
	p.Wires = []models.Wire{
		{ID: "w_top", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w_g1", X1: 40, Y1: 140, X2: 40, Y2: 180},
		{ID: "w_g2", X1: 140, Y1: 140, X2: 140, Y2: 180},
	}
	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 100e-6, true, nil)
	if math.Abs(res.WireCurrents["w_top"]-0.01) > 1e-4 {
		t.Fatalf("expected top wire current 0.01A, got %.6fA", res.WireCurrents["w_top"])
	}
	if math.Abs(res.WireCurrents["w_g2"]-0.01) > 1e-4 || math.Abs(res.WireCurrents["w_g1"]+0.01) > 1e-4 {
		t.Fatalf("expected ground return currents w_g2=+0.01A w_g1=-0.01A, got g2=%.6f g1=%.6f",
			res.WireCurrents["w_g2"], res.WireCurrents["w_g1"])
	}
}
