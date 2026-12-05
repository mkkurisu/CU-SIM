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

func buildMotorAndLimitProject(cw bool, ls2Mode string) models.Project {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		{ID: "src", Type: "src_3ph", Label: "Q1", X: 100, Y: 0, Pins: testThreePhasePins()},
		{ID: "n1", Type: "src_n", Label: "N", X: 600, Y: 200, Pins: []models.Pin{{ID: "p1", Name: "N", RelX: 20, RelY: 0}}},
		{ID: "m1", Type: "motor_3ph", Label: "MO1", X: 240, Y: 100, Props: map[string]any{"nominalCurrent": 4.8, "powerKw": 2.2, "cosPhi": 0.83, "loadRatio": 0.5}, Pins: testMotorPins()},
		{ID: "ls1", Type: "limit_switch", Label: "LS1", X: 100, Y: 300, Pins: testLimitPins()},
		{ID: "ls2", Type: "limit_switch", Label: "LS2", X: 300, Y: 300, Props: map[string]any{"actuationMode": ls2Mode}, Pins: testLimitPins()},
		{ID: "ls3", Type: "limit_switch", Label: "LS3", X: 100, Y: 420, Pins: testLimitPins()},
		{ID: "lamp_nc", Type: "signal_lamp", Label: "H_NC", X: 460, Y: 280, Pins: testTwoPins("X1", "X2")},
		{ID: "lamp_no", Type: "signal_lamp", Label: "H_NO", X: 460, Y: 320, Pins: testTwoPins("X1", "X2")},
	}
	vTarget, wTarget := 100.0, 140.0
	if !cw {
		vTarget, wTarget = 140.0, 100.0
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 60, Y1: 40, X2: 200, Y2: 60},
		{ID: "w2", X1: 100, Y1: 40, X2: 200, Y2: vTarget},
		{ID: "w3", X1: 140, Y1: 40, X2: 200, Y2: wTarget},
		{ID: "w4", X1: 60, Y1: 40, X2: 260, Y2: 280},
		{ID: "w5", X1: 340, Y1: 280, X2: 420, Y2: 280},
		{ID: "w6", X1: 500, Y1: 280, X2: 620, Y2: 200},
		{ID: "w7", X1: 340, Y1: 320, X2: 420, Y2: 320},
		{ID: "w8", X1: 500, Y1: 320, X2: 620, Y2: 200},
	}
	return p
}

func TestElevatorCrashAndLatchingLimit(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true, "latching"))
	snap := c.ConfigureScenario(models.ScenarioConfig{
		Type:     "elevator",
		Enabled:  true,
		Bindings: map[string]string{"motor": "MO1", "ls1": "LS1", "ls2": "LS2", "ls3": "LS3"},
	})
	if snap.Scenario == nil || !snap.Scenario.ActiveSensors["ls1"] {
		t.Fatalf("expected LS1 active at ground floor, got %+v", snap.Scenario)
	}

	c.SetSpeed(2.0)
	sawMidLatch := false
	for i := 0; i < 300; i++ {
		snap = c.Step()
		if snap.Scenario.ActiveSensors["ls2"] && snap.ComponentStates["ls2"] {
			sawMidLatch = true
		}
		if snap.Scenario.Position > 0.70 && sawMidLatch {
			if !snap.ComponentStates["ls2"] || !snap.ComponentStates["lamp_no"] {
				t.Fatalf("expected latching LS2 to remain latched after cabin passed mid-floor")
			}
			break
		}
	}
	if !sawMidLatch {
		t.Fatalf("expected latching LS2 to trigger at mid-floor")
	}

	// Continue driving CW into top mechanical stop (1.0) -> ramps mechanical jam overload to 300% -> SimError fault.
	for i := 0; i < 300 && snap.Status != models.SimError; i++ {
		snap = c.Step()
	}
	if snap.Status != models.SimError || !snap.Scenario.FaultActive || snap.Scenario.FaultMessage != "HATA: Mekanik sıkışma — Aşırı yük (%300) nedeniyle motor hasar gördü!" {
		t.Fatalf("expected elevator jam SimError, got status=%s fault=%+v", snap.Status, snap.Scenario)
	}
}

func TestWaterTankLowerFloatOverflowAndDrainPump(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true, "momentary"))
	c.ConfigureScenario(models.ScenarioConfig{
		Type:     "water_tank",
		Enabled:  true,
		Bindings: map[string]string{"motor1": "MO1", "motor2": "MO2", "motor3": "MO3", "ls1": "LS1", "ls2": "LS2"},
	})
	c.ScenarioAction("set_drain", 0.0)
	snap := c.Step()
	if !snap.Scenario.ActiveSensors["ls1"] || !snap.ComponentStates["ls1"] {
		t.Fatalf("expected lower float LS1 active at 35%% (>=15%%), got %+v", snap.Scenario)
	}

	c.SetSpeed(5.0)
	for i := 0; i < 200 && snap.Status != models.SimError; i++ {
		snap = c.Step()
	}
	if snap.Status != models.SimError || !snap.Scenario.FaultActive || snap.Scenario.FaultMessage != "HATA: Su deposu taştı!" {
		t.Fatalf("expected tank overflow SimError, got status=%s fault=%+v", snap.Status, snap.Scenario)
	}

	// Drain pump mode: passive drain slider ignored; MO3 drains tank below 15% and releases LS1.
	p := buildMotorAndLimitProject(true, "momentary")
	p.Components[2].Label = "MO3"
	cDrain := NewController(nil)
	cDrain.SetProject(p)
	cDrain.ConfigureScenario(models.ScenarioConfig{
		Type:         "water_tank",
		Enabled:      true,
		UseDrainPump: true,
		Bindings:     map[string]string{"motor1": "MO1", "motor2": "MO2", "motor3": "MO3", "ls1": "LS1", "ls2": "LS2"},
	})
	cDrain.SetSpeed(5.0)
	for i := 0; i < 120; i++ {
		snap = cDrain.Step()
	}
	if snap.Scenario.Level >= 0.15 || snap.Scenario.ActiveSensors["ls1"] || snap.ComponentStates["ls1"] {
		t.Fatalf("expected MO3 drain pump to drop level <15%% and release LS1, level=%.3f ls1=%v", snap.Scenario.Level, snap.ComponentStates["ls1"])
	}
}

func TestConveyorDropAndPressCrush(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true, "momentary"))
	c.ConfigureScenario(models.ScenarioConfig{Type: "conveyor", Enabled: true})
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 150 && snap.Status != models.SimError; i++ {
		snap = c.Step()
	}
	if snap.Status != models.SimError || snap.Scenario.FaultMessage != "HATA: Kutu banttan düştü!" {
		t.Fatalf("expected box fall fault, got status=%s fault=%+v", snap.Status, snap.Scenario)
	}

	// Press station: box at LS2 (0.90), MO2 presses down, triggers LS3, then crushes box.
	p := buildMotorAndLimitProject(true, "momentary")
	p.Components[2].Label = "MO2"
	cPress := NewController(nil)
	cPress.SetProject(p)
	cPress.ConfigureScenario(models.ScenarioConfig{Type: "conveyor", Enabled: true, PressEnabled: true})
	cPress.scenario.position = 0.90
	cPress.SetSpeed(5.0)
	sawLS3 := false
	var snapPress models.TickSnapshot
	for i := 0; i < 150 && snapPress.Status != models.SimError; i++ {
		snapPress = cPress.Step()
		if snapPress.Scenario.ActiveSensors["ls3"] {
			sawLS3 = true
		}
	}
	if !sawLS3 || snapPress.Status != models.SimError || snapPress.Scenario.FaultMessage != "HATA: Kutu pres altında ezildi!" {
		t.Fatalf("expected press LS3 trigger and crush fault, sawLS3=%v status=%s fault=%+v", sawLS3, snapPress.Status, snapPress.Scenario)
	}
}

func TestGateObstacleLockAndCrash(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildMotorAndLimitProject(true, "momentary"))
	snap := c.ConfigureScenario(models.ScenarioConfig{Type: "gate", Enabled: true})
	snap = c.ScenarioAction("set_obstacle", 1.0)
	if snap.Scenario.ObstacleActive {
		t.Fatalf("expected obstacle button ignored while gate is closed (pos<=2%%)")
	}
	c.SetSpeed(5.0)
	for i := 0; i < 160 && snap.Status != models.SimError; i++ {
		snap = c.Step()
		if snap.Scenario.Position > 0.3 && !snap.Scenario.ObstacleActive {
			c.ScenarioAction("set_obstacle", 1.0)
		}
	}
	if snap.Status != models.SimError || snap.Scenario.FaultMessage != "HATA: Mekanik sıkışma — Aşırı yük (%300) nedeniyle motor hasar gördü!" {
		t.Fatalf("expected gate jam SimError, got status=%s fault=%+v", snap.Status, snap.Scenario)
	}
}
