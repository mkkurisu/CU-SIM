package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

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
