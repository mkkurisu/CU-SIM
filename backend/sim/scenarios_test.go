package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func testThreePhasePins() []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
		{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
		{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
	}
}

func testMotorPins() []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
		{ID: "p2", Name: "V1", RelX: -40, RelY: 0},
		{ID: "p3", Name: "W1", RelX: -40, RelY: 40},
	}
}

func testLimitPins() []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: "COM", RelX: -40, RelY: -20},
		{ID: "p2", Name: "NC", RelX: 40, RelY: -20},
		{ID: "p3", Name: "NO", RelX: 40, RelY: 20},
	}
}

func testTwoPins(n1, n2 string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: n1, RelX: -40, RelY: 0},
		{ID: "p2", Name: n2, RelX: 40, RelY: 0},
	}
}

func buildMotorAndLimitProject(cw bool) models.Project {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		{ID: "src", Type: "src_3ph", Label: "Q1", X: 100, Y: 0, Pins: testThreePhasePins()},
		{ID: "n1", Type: "src_n", Label: "N", X: 600, Y: 200, Pins: []models.Pin{{ID: "p1", Name: "N", RelX: 20, RelY: 0}}},
		{ID: "m1", Type: "motor_3ph", Label: "MO1", X: 240, Y: 100, Props: map[string]any{"nominalCurrent": 4.8, "powerKw": 2.2, "cosPhi": 0.83, "loadRatio": 0.5}, Pins: testMotorPins()},
		{ID: "ls1", Type: "limit_switch", Label: "LS1", X: 100, Y: 300, Pins: testLimitPins()},
		{ID: "ls2", Type: "limit_switch", Label: "LS2", X: 300, Y: 300, Pins: testLimitPins()},
		{ID: "ls3", Type: "limit_switch", Label: "LS3", X: 100, Y: 420, Pins: testLimitPins()},
		{ID: "lamp_nc", Type: "signal_lamp", Label: "H_NC", X: 460, Y: 280, Pins: testTwoPins("X1", "X2")},
		{ID: "lamp_no", Type: "signal_lamp", Label: "H_NO", X: 460, Y: 320, Pins: testTwoPins("X1", "X2")},
	}
	vTarget, wTarget := 100.0, 140.0
	if !cw {
		vTarget, wTarget = 140.0, 100.0
	}
	p.Wires = []models.Wire{
		// Src (60,40)=L1, (100,40)=L2, (140,40)=L3 -> Motor (200,60)=U1, (200,100)=V1, (200,140)=W1
		{ID: "w1", X1: 60, Y1: 40, X2: 200, Y2: 60},
		{ID: "w2", X1: 100, Y1: 40, X2: 200, Y2: vTarget},
		{ID: "w3", X1: 140, Y1: 40, X2: 200, Y2: wTarget},
		// LS2 COM (260, 280) <- L1 (60, 40)
		{ID: "w4", X1: 60, Y1: 40, X2: 260, Y2: 280},
		// LS2 NC (340, 280) -> lamp_nc X1 (420, 280), lamp_nc X2 (500, 280) -> N (620, 200)
		{ID: "w5", X1: 340, Y1: 280, X2: 420, Y2: 280},
		{ID: "w6", X1: 500, Y1: 280, X2: 620, Y2: 200},
		// LS2 NO (340, 320) -> lamp_no X1 (420, 320), lamp_no X2 (500, 320) -> N (620, 200)
		{ID: "w7", X1: 340, Y1: 320, X2: 420, Y2: 320},
		{ID: "w8", X1: 500, Y1: 320, X2: 620, Y2: 200},
	}
	return p
}

func TestElevatorMotorDirectionAndLS2AutoTrigger(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true))
	snap := c.ConfigureScenario(models.ScenarioConfig{
		Type:     "elevator",
		Enabled:  true,
		Bindings: map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "ls3": "LS3"},
	})
	if snap.Scenario == nil || !snap.Scenario.ActiveSensors["ls1"] {
		t.Fatalf("expected LS1 active at ground floor on init, got %+v", snap.Scenario)
	}

	c.SetSpeed(2.0) // dt per Step() = 0.02s
	sawLS2 := false
	for i := 0; i < 300; i++ {
		snap = c.Step()
		if snap.Scenario.ActiveSensors["ls2"] {
			sawLS2 = true
			if !snap.ComponentStates["ls2"] || !snap.ComponentStates["lamp_no"] || snap.ComponentStates["lamp_nc"] {
				t.Fatalf("expected LS2 COM-NO closed and COM-NC opened at mid-floor, states=%+v", snap.ComponentStates)
			}
			break
		}
	}
	if !sawLS2 {
		t.Fatalf("expected elevator cabin moving CW to automatically trigger LS2, pos=%.3f", snap.Scenario.Position)
	}

	for i := 0; i < 300; i++ {
		snap = c.Step()
	}
	if snap.Scenario.Position != 1.0 || !snap.Scenario.ActiveSensors["ls3"] {
		t.Fatalf("expected mechanical clamp at top (pos=1.0, ls3=true), got pos=%.3f active=%v", snap.Scenario.Position, snap.Scenario.ActiveSensors)
	}

	// Reverse motor (CCW) and verify cabin descends.
	c.SetProject(buildMotorAndLimitProject(false))
	for i := 0; i < 150; i++ {
		snap = c.Step()
	}
	if snap.MotorDirections["m1"] != -1 || snap.Scenario.Position >= 0.95 {
		t.Fatalf("expected CCW motor to lower cabin from top, dir=%d pos=%.3f", snap.MotorDirections["m1"], snap.Scenario.Position)
	}
}

func TestWaterTankPumpFillAndUpperFloatTrigger(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true))
	c.ConfigureScenario(models.ScenarioConfig{
		Type:     "water_tank",
		Enabled:  true,
		Bindings: map[string]string{"motor1": "MO1", "motor2": "MO2", "ls1": "LS1", "ls2": "LS2"},
	})
	snap := c.ScenarioAction("set_drain", 0.0)
	startLevel := snap.Scenario.Level

	c.SetSpeed(2.0) // dt = 0.02s
	for i := 0; i < 250; i++ {
		snap = c.Step()
		if snap.Scenario.ActiveSensors["ls2"] {
			break
		}
	}
	if snap.Scenario.Level <= startLevel || snap.Scenario.Level < 0.85 || !snap.ComponentStates["ls2"] {
		t.Fatalf("expected pump fill to reach >=0.85 and trigger LS2, level=%.3f ls2=%v", snap.Scenario.Level, snap.ComponentStates["ls2"])
	}

	// Disconnect pump & open drain valve fully; level should drop and trigger LS1.
	p := buildMotorAndLimitProject(true)
	p.Wires = p.Wires[3:] // disconnect motor wires
	c.SetProject(p)
	c.ScenarioAction("set_drain", 1.0)
	c.SetSpeed(5.0) // dt = 0.05s
	for i := 0; i < 200; i++ {
		snap = c.Step()
		if snap.Scenario.ActiveSensors["ls1"] {
			break
		}
	}
	if snap.Scenario.Level > 0.18 || !snap.ComponentStates["ls1"] {
		t.Fatalf("expected drain to lower level <=0.18 and trigger LS1, level=%.3f ls1=%v", snap.Scenario.Level, snap.ComponentStates["ls1"])
	}
}

func TestConveyorAndGateScenarios(t *testing.T) {
	c := NewController(nil)
	p := buildMotorAndLimitProject(true)
	p.Components = append(p.Components,
		models.Component{ID: "phc", Type: "contact_no", Label: "PH1", X: 300, Y: 500, Pins: testTwoPins("13", "14")},
		models.Component{ID: "h1", Type: "signal_lamp", Label: "H1", X: 460, Y: 500, Pins: testTwoPins("X1", "X2")},
	)
	p.Wires = append(p.Wires,
		models.Wire{ID: "wg1", X1: 60, Y1: 40, X2: 260, Y2: 500},
		models.Wire{ID: "wg2", X1: 340, Y1: 500, X2: 420, Y2: 500},
		models.Wire{ID: "wg3", X1: 500, Y1: 500, X2: 620, Y2: 200},
	)
	c.SetProject(p)

	c.ConfigureScenario(models.ScenarioConfig{Type: "conveyor", Enabled: true})
	c.SetSpeed(2.0)
	var snap models.TickSnapshot
	for i := 0; i < 200; i++ {
		snap = c.Step()
	}
	if !snap.Scenario.ActiveSensors["ls2"] {
		t.Fatalf("expected conveyor box to reach right limit LS2, pos=%.3f", snap.Scenario.Position)
	}
	snap = c.ScenarioAction("reset_box", 0)
	if snap.Scenario.Position != 0.5 {
		t.Fatalf("expected reset_box to center at 0.5, got %.3f", snap.Scenario.Position)
	}

	c.ConfigureScenario(models.ScenarioConfig{Type: "gate", Enabled: true})
	snap = c.ScenarioAction("set_obstacle", 1.0)
	if !snap.Scenario.ObstacleActive || !snap.Scenario.ActiveSensors["ph1"] || !snap.ComponentStates["h1"] || !snap.Scenario.LampOn {
		t.Fatalf("expected gate obstacle to trigger PH1 and H1 lamp, scenario=%+v states=%+v", snap.Scenario, snap.ComponentStates)
	}
}
