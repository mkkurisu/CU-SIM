package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestElectronicsDefaultTimeScaleAndPrecision(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_v1", Type: "dc_source", Domain: "electronics", Label: "V1",
			X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0},
			Pins: twoPin("+", "-"),
		},
		{
			ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1",
			X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100000.0},
			Pins: twoPin("1", "2"),
		},
		{
			ID: "gnd_1", Type: "gnd", Domain: "electronics", Label: "GND",
			X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	c := NewController(nil)
	snap := c.SetProject(p)
	if math.Abs(snap.Speed-0.01) > 1e-6 {
		t.Fatalf("expected electronics default speed 0.01 (10 ms/s), got %v", snap.Speed)
	}

	snap = c.Step()
	if math.Abs(snap.SimTime-0.0001) > 1e-7 {
		t.Fatalf("expected Step() at 10ms/s to advance 0.0001s, got %v", snap.SimTime)
	}
	// 5V / 100kOhm = 50uA = 0.00005A must NOT round to 0!
	if math.Abs(snap.WireCurrents["w1"]-5e-5) > 1e-7 {
		t.Fatalf("expected sub-mA current 5e-5A preserved, got %v", snap.WireCurrents["w1"])
	}

	for _, preset := range []float64{0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 1.0} {
		s := c.SetSpeed(preset)
		if math.Abs(s.Speed-preset) > 1e-6 {
			t.Fatalf("expected electronics preset %v, got %v", preset, s.Speed)
		}
	}

	// Verify electromechanical controller speed behavior remains unaffected.
	cEm := NewController(nil)
	cEm.SetProject(models.NewEmptyProject("electromechanical"))
	if s := cEm.SetSpeed(2.0); s.Speed != 2.0 {
		t.Fatalf("expected electromechanical 2x speed, got %v", s.Speed)
	}
	if s := cEm.SetSpeed(0.01); s.Speed != 0.1 {
		t.Fatalf("expected electromechanical min speed 0.1x, got %v", s.Speed)
	}
}
