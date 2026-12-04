package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestThermalRelayTripsContactorControlWithoutBreakingMainPath(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		// Power circuit: Q1 -> K1 (3NO) -> FR1 (2A) -> MO1 (6A)
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		{
			ID: "k1_3no", Type: "contact_3no", Label: "K1", X: 0, Y: 100,
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "fr1", Type: "thermal_relay", Label: "FR1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": 2.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 300,
			Props: map[string]any{"nominalCurrent": 6.0, "powerKw": 2.2, "cosPhi": 0.85},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
		// Control circuit: L1 -> FR1 (NC) -> K1 coil -> N
		makeComp("l1_c", "src_l1", 200, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{ID: "fr_nc", Type: "contact_nc", Label: "FR1", X: 260, Y: 0, Pins: twoPin("95", "96")},
		{ID: "k1_coil", Type: "contactor_coil", Label: "K1", X: 340, Y: 0, Pins: twoPin("A1", "A2")},
		makeComp("n_c", "src_n", 400, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60},
		{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
		{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
		{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160},
		{ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160},
		{ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		{ID: "w7", X1: -40, Y1: 240, X2: -40, Y2: 260},
		{ID: "w8", X1: 0, Y1: 240, X2: 0, Y2: 260},
		{ID: "w9", X1: 40, Y1: 240, X2: 40, Y2: 260},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)

	snap := c.Step()
	if !snap.ComponentStates["k1_coil"] || snap.MotorDirections["mo1"] != 1 {
		t.Fatalf("expected K1 energized and motor running before thermal trip, got %+v", snap)
	}

	for i := 0; i < 400; i++ {
		snap = c.Step()
		if snap.TrippedDevices["fr1"] {
			break
		}
	}
	if !snap.TrippedDevices["fr1"] || snap.ComponentStates["k1_coil"] || snap.MotorDirections["mo1"] != 0 {
		t.Fatalf("expected FR1 trip to de-energize K1 and stop motor via K1 3NO, got tripped=%v coil=%v dir=%v",
			snap.TrippedDevices["fr1"], snap.ComponentStates["k1_coil"], snap.MotorDirections["mo1"])
	}
}

func TestMotorRampDurationScalesWithPowerKw(t *testing.T) {
	runSteps := func(kw float64, steps int) models.TickSnapshot {
		c := NewController(nil)
		c.SetProject(buildCalibMotorCircuit(100.0, "C", 20.0, 10.0, kw, false))
		c.SetSpeed(5.0) // 0.05s/step
		var snap models.TickSnapshot
		for i := 0; i < steps; i++ {
			snap = c.Step()
		}
		return snap
	}
	small := runSteps(0.75, 42) // 2.1s >= T_kalkis(0.75kW)=1.98s
	large := runSteps(15.0, 42) // 2.1s < T_kalkis(15kW)=4.69s
	if small.MotorSpeeds["mo1"] < 0.99 {
		t.Fatalf("expected 0.75kW motor at full speed after 2.1s, got %v", small.MotorSpeeds["mo1"])
	}
	if large.MotorSpeeds["mo1"] >= 0.55 {
		t.Fatalf("expected 15kW motor still accelerating after 2.1s (<0.55), got %v", large.MotorSpeeds["mo1"])
	}
}

func TestCCurveFuseThermalTripsOnSustainedOverloadAndSurvives22KwRamp(t *testing.T) {
	// 6A C-curve fuse with sustained ~7.33A resistive load (220V / 30 ohm) must trip thermally
	for _, curve := range []string{"C", "G"} {
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
			{
				ID: "f1", Type: "fuse", Label: "F1", X: 60, Y: 0,
				Props: map[string]any{"ratedCurrent": 6.0, "curve": curve, "icnKa": 6.0},
				Pins:  twoPin("1", "2"),
			},
			{
				ID: "r1", Type: "resistor", Label: "R1", X: 140, Y: 0,
				Props: map[string]any{"ohms": 30.0},
				Pins:  twoPin("1", "2"),
			},
			makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
		}
		c := NewController(nil)
		c.SetProject(p)
		c.SetSpeed(5.0)
		var snap models.TickSnapshot
		for i := 0; i < 2500; i++ { // up to 125s sim time
			snap = c.Step()
			if snap.TrippedDevices["f1"] {
				break
			}
		}
		if !snap.TrippedDevices["f1"] {
			t.Fatalf("expected 6A %s-curve fuse to trip on sustained 7.3A load", curve)
		}
	}

	// 40A C-curve fuse + 15A Class 10A thermal relay survive 15A 22kW normal startup
	cBig := NewController(nil)
	cBig.SetProject(buildCalibMotorCircuit(40.0, "C", 15.0, 15.0, 22.0, false))
	cBig.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 160; i++ { // 8.0s sim time
		snap = cBig.Step()
		if snap.TrippedDevices["f3"] || snap.TrippedDevices["fr1"] {
			t.Fatalf("40A C-curve or 15A thermal tripped during 22kW normal startup at step %d", i+1)
		}
	}
	if snap.MotorSpeeds["mo1"] < 0.99 {
		t.Fatalf("expected 22kW motor settled at full speed after 8s, got %v", snap.MotorSpeeds["mo1"])
	}
}

func TestParallelFeedersIsolateBranchCurrents(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		// Branch 1: 10A C fuse -> 4.5A motor (must NOT see Branch 2's 15A motor!)
		{
			ID: "f_small", Type: "fuse_3ph", Label: "F1", X: 0, Y: 100,
			Props: map[string]any{"ratedCurrent": 10.0, "curve": "C", "icnKa": 6.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "mo_small", Type: "motor_3ph", Label: "MO1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": 4.5, "powerKw": 2.2, "cosPhi": 0.85},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
		// Branch 2: 40A C fuse -> 15A motor
		{
			ID: "f_big", Type: "fuse_3ph", Label: "F2", X: 200, Y: 100,
			Props: map[string]any{"ratedCurrent": 40.0, "curve": "C", "icnKa": 6.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "mo_big", Type: "motor_3ph", Label: "MO2", X: 200, Y: 200,
			Props: map[string]any{"nominalCurrent": 15.0, "powerKw": 7.5, "cosPhi": 0.85},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
	}
	p.Wires = []models.Wire{
		{ID: "b1_1", X1: -40, Y1: 40, X2: -40, Y2: 60},
		{ID: "b1_2", X1: 0, Y1: 40, X2: 0, Y2: 60},
		{ID: "b1_3", X1: 40, Y1: 40, X2: 40, Y2: 60},
		{ID: "b1_4", X1: -40, Y1: 140, X2: -40, Y2: 160},
		{ID: "b1_5", X1: 0, Y1: 140, X2: 0, Y2: 160},
		{ID: "b1_6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		// Non-shorting jumpers from Q1 (L1=-40, L2=0, L3=40 at Y=40) to F2 (160, 200, 240 at Y=60)
		{ID: "b2_1a", X1: -40, Y1: 40, X2: -40, Y2: 44},
		{ID: "b2_1b", X1: -40, Y1: 44, X2: 160, Y2: 44},
		{ID: "b2_1c", X1: 160, Y1: 44, X2: 160, Y2: 60},
		{ID: "b2_2a", X1: 0, Y1: 40, X2: 0, Y2: 48},
		{ID: "b2_2b", X1: 0, Y1: 48, X2: 200, Y2: 48},
		{ID: "b2_2c", X1: 200, Y1: 48, X2: 200, Y2: 60},
		{ID: "b2_3a", X1: 40, Y1: 40, X2: 40, Y2: 52},
		{ID: "b2_3b", X1: 40, Y1: 52, X2: 240, Y2: 52},
		{ID: "b2_3c", X1: 240, Y1: 52, X2: 240, Y2: 60},
		{ID: "b2_4", X1: 160, Y1: 140, X2: 160, Y2: 160},
		{ID: "b2_5", X1: 200, Y1: 140, X2: 200, Y2: 160},
		{ID: "b2_6", X1: 240, Y1: 140, X2: 240, Y2: 160},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 80; i++ {
		snap = c.Step()
		if snap.TrippedDevices["f_small"] || snap.TrippedDevices["f_big"] {
			t.Fatalf("parallel branch fuse tripped unexpectedly at step %d: %+v", i+1, snap.TrippedDevices)
		}
	}
}

func TestSpeedMultiplierScalesDynamicRatesAndStep(t *testing.T) {
	runOneStep := func(speed float64) models.TickSnapshot {
		c := NewController(nil)
		c.SetProject(buildCalibMotorCircuit(100.0, "C", 2.0, 6.0, 2.2, false))
		c.SetSpeed(speed)
		return c.Step()
	}
	sLow := runOneStep(0.1)
	sHigh := runOneStep(5.0)
	if sHigh.MotorSpeeds["mo1"] <= sLow.MotorSpeeds["mo1"]*40 {
		t.Fatalf("expected 5x Step motor acceleration ~50x of 0.1x, got low=%v high=%v",
			sLow.MotorSpeeds["mo1"], sHigh.MotorSpeeds["mo1"])
	}
	if sHigh.ThermalHeat["fr1"] <= sLow.ThermalHeat["fr1"]*40 {
		t.Fatalf("expected 5x Step thermal heat ~50x of 0.1x, got low=%v high=%v",
			sLow.ThermalHeat["fr1"], sHigh.ThermalHeat["fr1"])
	}
}
