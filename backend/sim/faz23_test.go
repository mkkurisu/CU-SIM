package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestEmergencyStopLatchesAndResets(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("es1", "emergency_stop", 60, 0, twoPin("1", "2")),
		{ID: "k1", Type: "contactor_coil", Label: "K1", X: 140, Y: 0, Pins: twoPin("A1", "A2")},
		makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}

	c := NewController(nil)
	c.SetProject(p)
	snap := c.Step()
	if !snap.ComponentStates["k1"] {
		t.Fatalf("expected K1 energized when emergency stop is unlatched")
	}

	snap = c.SetComponentInput("es1", true)
	if !snap.ComponentStates["es1"] || snap.ComponentStates["k1"] {
		t.Fatalf("expected emergency stop latched and K1 de-energized, got es=%v k1=%v",
			snap.ComponentStates["es1"], snap.ComponentStates["k1"])
	}

	snap = c.Step()
	if !snap.ComponentStates["es1"] || snap.ComponentStates["k1"] {
		t.Fatalf("expected emergency stop to remain latched across ticks, got es=%v k1=%v",
			snap.ComponentStates["es1"], snap.ComponentStates["k1"])
	}

	snap = c.SetComponentInput("es1", false)
	if snap.ComponentStates["es1"] || !snap.ComponentStates["k1"] {
		t.Fatalf("expected emergency stop reset to re-energize K1, got es=%v k1=%v",
			snap.ComponentStates["es1"], snap.ComponentStates["k1"])
	}

	c.SetComponentInput("es1", true)
	snap = c.Reset()
	if snap.ComponentStates["es1"] {
		t.Fatalf("expected sim Reset() to clear emergency stop latch")
	}
}

func TestCamSwitch01And102Reverser(t *testing.T) {
	buildCamCircuit := func(mode string) models.Project {
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("q1", "src_3ph", 0, 0, []models.Pin{
				{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
				{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
				{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
			}),
			{
				ID: "qs1", Type: "cam_switch", Label: "QS1", X: 0, Y: 100,
				Props: map[string]any{"mode": mode},
				Pins:  threePolePins(),
			},
			{
				ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 4.8, "powerKw": 2.2, "cosPhi": 0.83},
				Pins: []models.Pin{
					{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
					{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
					{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
				},
			},
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60},
			{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
			{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
			{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160},
			{ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160},
			{ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		}
		return p
	}

	c01 := NewController(nil)
	c01.SetProject(buildCamCircuit("0-1"))
	snap := c01.Step()
	if snap.MotorDirections["mo1"] != 0 {
		t.Fatalf("expected 0-1 cam switch pos 0 -> motor dir 0, got %d", snap.MotorDirections["mo1"])
	}
	snap = c01.SetSwitchPosition("qs1", 1)
	if snap.MotorDirections["mo1"] != 1 || snap.SwitchPositions["qs1"] != 1 {
		t.Fatalf("expected 0-1 cam switch pos 1 -> motor dir +1, got dir=%d pos=%d", snap.MotorDirections["mo1"], snap.SwitchPositions["qs1"])
	}
	snap = c01.SetSwitchPosition("qs1", 2)
	if snap.MotorDirections["mo1"] != 0 {
		t.Fatalf("expected 0-1 mode pos 2 to remain open (dir 0), got %d", snap.MotorDirections["mo1"])
	}

	c102 := NewController(nil)
	c102.SetProject(buildCamCircuit("1-0-2"))
	c102.Step()
	snap = c102.SetSwitchPosition("qs1", 1)
	if snap.MotorDirections["mo1"] != 1 {
		t.Fatalf("expected 1-0-2 pos 1 -> forward (+1), got %d", snap.MotorDirections["mo1"])
	}
	snap = c102.SetSwitchPosition("qs1", 2)
	if snap.ShortCircuit != nil && snap.ShortCircuit.Active {
		t.Fatalf("unexpected short circuit in 1-0-2 pos 2: %+v", snap.ShortCircuit)
	}
	if snap.MotorDirections["mo1"] != -1 {
		t.Fatalf("expected 1-0-2 pos 2 -> reverse (-1), got %d", snap.MotorDirections["mo1"])
	}
}

func TestAmmeterAndVoltmeterReadings(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		makeComp("a1", "ammeter", -80, 100, []models.Pin{
			{ID: "p1", Name: "1", RelX: -40, RelY: 0},
			{ID: "p2", Name: "2", RelX: 40, RelY: 0},
		}),
		{
			ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": 4.8, "powerKw": 2.2, "cosPhi": 0.85, "loadRatio": 1.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
		makeComp("n1", "src_n", 260, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
		makeComp("v_ph_ph", "voltmeter", 0, -60, twoPin("+", "-")),
		makeComp("v_ph_n", "voltmeter", 160, 0, twoPin("+", "-")),
		makeComp("v_same", "voltmeter", -140, -60, twoPin("+", "-")),
	}
	p.Wires = []models.Wire{
		{ID: "w_l1_a", X1: -40, Y1: 40, X2: -120, Y2: 100},
		{ID: "w_a_mo", X1: -40, Y1: 100, X2: -40, Y2: 160},
		{ID: "w_l2", X1: 0, Y1: 40, X2: 0, Y2: 160},
		{ID: "w_l3", X1: 40, Y1: 40, X2: 40, Y2: 160},
		// v_ph_ph (+ at -40,-60 -> L1, - at 40,-60 -> L2)
		{ID: "wv1a", X1: -40, Y1: -60, X2: -40, Y2: 40},
		{ID: "wv1b", X1: 40, Y1: -60, X2: 0, Y2: 40},
		// v_ph_n (+ at 120,0 -> L3 at 40,40, - at 200,0 -> N at 240,0)
		{ID: "wv2a", X1: 120, Y1: 0, X2: 40, Y2: 40},
		{ID: "wv2b", X1: 200, Y1: 0, X2: 240, Y2: 0},
		// v_same (+ at -180,-60 -> L1, - at -100,-60 -> L1)
		{ID: "wv3a", X1: -180, Y1: -60, X2: -40, Y2: 40},
		{ID: "wv3b", X1: -100, Y1: -60, X2: -40, Y2: 40},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	snap := c.Step()

	inrush := snap.MotorCurrents["mo1"]
	if inrush < 20.0 || math.Abs(snap.MeterValues["a1"]-inrush) > 0.01 {
		t.Fatalf("expected ammeter to read motor inrush (~>20A, motor=%v), got %v", inrush, snap.MeterValues["a1"])
	}
	if math.Abs(snap.WireCurrents["w_a_mo"]-inrush) > 0.01 {
		t.Fatalf("expected wire w_a_mo current %v, got %v", inrush, snap.WireCurrents["w_a_mo"])
	}
	if snap.MeterValues["v_ph_ph"] != 380.0 || snap.MeterValues["v_ph_n"] != 220.0 || snap.MeterValues["v_same"] != 0.0 {
		t.Fatalf("unexpected voltmeter readings: ph-ph=%v ph-n=%v same=%v",
			snap.MeterValues["v_ph_ph"], snap.MeterValues["v_ph_n"], snap.MeterValues["v_same"])
	}
	if snap.WireVoltages["w_l2"] != 220.0 || snap.WireVoltages["wv2b"] != 0.0 {
		t.Fatalf("unexpected wire voltages: L2=%v N=%v", snap.WireVoltages["w_l2"], snap.WireVoltages["wv2b"])
	}

	for i := 0; i < 60; i++ {
		snap = c.Step()
	}
	if snap.MeterValues["a1"] > 5.5 || math.Abs(snap.MeterValues["a1"]-snap.MotorCurrents["mo1"]) > 0.01 {
		t.Fatalf("expected ammeter settled near 4.8A (%v), got %v", snap.MotorCurrents["mo1"], snap.MeterValues["a1"])
	}
}

func TestBuzzerEnergizedAndCurrent(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("s1", "push_button", 60, 0, twoPin("3", "4")),
		makeComp("bz1", "buzzer", 140, 0, twoPin("X1", "X2")),
		makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w_bz", X1: 100, Y1: 0, X2: 100, Y2: 0}, // single point check replaced below
	}
	p.Wires = []models.Wire{
		{ID: "w_feed", X1: 20, Y1: 0, X2: 20, Y2: 0},
	}
	// Put s1 at (80,0) and bz1 at (180,0) and n1 at (260,0) so we have real wires
	p.Components[1].X = 80
	p.Components[2].X = 180
	p.Components[3].X = 260
	p.Wires = []models.Wire{
		{ID: "w_in", X1: 20, Y1: 0, X2: 40, Y2: 0},
		{ID: "w_mid", X1: 120, Y1: 0, X2: 140, Y2: 0},
		{ID: "w_out", X1: 220, Y1: 0, X2: 240, Y2: 0},
	}

	c := NewController(nil)
	c.SetProject(p)
	snap := c.Step()
	if snap.ComponentStates["bz1"] {
		t.Fatalf("expected buzzer off while button unpressed")
	}

	snap = c.SetComponentInput("s1", true)
	if !snap.ComponentStates["bz1"] {
		t.Fatalf("expected buzzer energized when button pressed")
	}
	if math.Abs(snap.WireCurrents["w_mid"]-0.08) > 0.001 {
		t.Fatalf("expected buzzer feeder wire current 0.08A, got %v", snap.WireCurrents["w_mid"])
	}
}
