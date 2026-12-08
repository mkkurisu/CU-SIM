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

func buildReverseMosfetProject() models.Project {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_vdd", Type: "dc_source", Domain: "electronics", Label: "VDD",
			X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -2.0},
			Pins: twoPin("+", "-"),
		},
		{
			ID: "res_rd", Type: "resistor", Domain: "electronics", Label: "RD",
			X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 100.0},
			Pins: twoPin("1", "2"),
		},
		{
			ID: "tr_m1", Type: "mosfet_n", Domain: "electronics", Label: "M1",
			X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": false},
			Pins: []models.Pin{
				{ID: "p1", Name: "G", RelX: -40, RelY: 0},
				{ID: "p2", Name: "D", RelX: 20, RelY: -40},
				{ID: "p3", Name: "S", RelX: 20, RelY: 40},
			},
		},
		{
			ID: "gnd_1", Type: "gnd", Domain: "electronics", Label: "GND",
			X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
		{
			ID: "gnd_2", Type: "gnd", Domain: "electronics", Label: "GND",
			X: 220, Y: 200, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
	}
	p.Wires = []models.Wire{{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20}}
	return p
}

func TestElectronicAssumptionSettingAndTabManagerPropagation(t *testing.T) {
	tm := NewTabManager(nil)
	if tm.ElectronicAssumption() != "ideal" {
		t.Fatalf("expected default TabManager assumption ideal, got %q", tm.ElectronicAssumption())
	}

	p := buildReverseMosfetProject()
	c1 := tm.OpenTab("tab1", p)
	if c1.ElectronicAssumption() != "ideal" {
		t.Fatalf("expected default Controller assumption ideal, got %q", c1.ElectronicAssumption())
	}
	snap1 := c1.Step()
	tBefore := snap1.SimTime
	if math.Abs(snap1.SemiStates["tr_m1"].I2) > 1e-6 {
		t.Fatalf("expected ideal mode cutoff |Id|<1uA, got %v", snap1.SemiStates["tr_m1"].I2)
	}

	var latest models.TickSnapshot
	c1.SetEmitter(func(event string, data any) {
		if event == "sim:tick" {
			if s, ok := data.(models.TickSnapshot); ok {
				latest = s
			}
		}
	})

	tm.SetElectronicAssumption("realistic")
	if tm.ElectronicAssumption() != "realistic" || c1.ElectronicAssumption() != "realistic" {
		t.Fatalf("expected realistic mode propagated, got tm=%q c1=%q", tm.ElectronicAssumption(), c1.ElectronicAssumption())
	}
	if math.Abs(latest.SimTime-tBefore) > 1e-9 {
		t.Fatalf("expected SimTime preserved across live assumption toggle (%v vs %v)", latest.SimTime, tBefore)
	}
	if latest.SemiStates["tr_m1"].I2 >= -0.005 {
		t.Fatalf("expected realistic body diode conduction <-5mA on live toggle, got %v", latest.SemiStates["tr_m1"].I2)
	}

	c2 := tm.OpenTab("tab2", p)
	if c2.ElectronicAssumption() != "realistic" {
		t.Fatalf("expected newly opened tab to inherit realistic, got %q", c2.ElectronicAssumption())
	}

	tm.SetElectronicAssumption("unknown_mode")
	if tm.ElectronicAssumption() != "ideal" || c1.ElectronicAssumption() != "ideal" || c2.ElectronicAssumption() != "ideal" {
		t.Fatalf("expected invalid mode to normalize to ideal")
	}
	snapBack := c1.Step()
	if math.Abs(snapBack.SemiStates["tr_m1"].I2) > 1e-6 {
		t.Fatalf("expected switching back to ideal restores cutoff, got %v", snapBack.SemiStates["tr_m1"].I2)
	}
}
