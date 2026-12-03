package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestStepSpeedSynchronization(t *testing.T) {
	c := NewController(nil)
	c.SetSpeed(5.0)
	snap := c.Step()
	if math.Abs(snap.SimTime-0.05) > 1e-6 {
		t.Fatalf("expected 5x step to advance 0.05s, got %v", snap.SimTime)
	}
	c.SetSpeed(0.1)
	snap = c.Step()
	if math.Abs(snap.SimTime-0.051) > 1e-6 {
		t.Fatalf("expected 0.1x step to advance +0.001s to 0.051s, got %v", snap.SimTime)
	}
}

func TestJOGButtonsSwitchNCAndNO(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{
			ID: "jog1", Type: "jog_3pin", Label: "J1", X: 60, Y: 0,
			Pins: []models.Pin{
				{ID: "p1", Name: "COM", RelX: -40, RelY: 0},
				{ID: "p2", Name: "NC", RelX: 40, RelY: -20},
				{ID: "p3", Name: "NO", RelX: 40, RelY: 20},
			},
		},
		{ID: "k_nc", Type: "contactor_coil", Label: "K1", X: 140, Y: -20, Pins: twoPin("A1", "A2")},
		{ID: "k_no", Type: "contactor_coil", Label: "K2", X: 140, Y: 20, Pins: twoPin("A1", "A2")},
		makeComp("n1", "src_n", 220, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w_n", X1: 180, Y1: -20, X2: 180, Y2: 20},
		{ID: "w_n2", X1: 180, Y1: 0, X2: 200, Y2: 0},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.Start()
	snap := c.SetComponentInput("jog1", false)
	if !snap.ComponentStates["k_nc"] || snap.ComponentStates["k_no"] {
		t.Fatalf("expected JOG at rest: K1 ON, K2 OFF, got %+v", snap.ComponentStates)
	}

	snap = c.SetComponentInput("jog1", true)
	if snap.ComponentStates["k_nc"] || !snap.ComponentStates["k_no"] {
		t.Fatalf("expected JOG pressed: K1 OFF, K2 ON, got %+v", snap.ComponentStates)
	}
	c.Stop()
}

func TestThermalRelayVirtualHeatTripsAndResets(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		{
			ID: "fr1", Type: "thermal_relay", Label: "FR1", X: 0, Y: 100,
			Props: map[string]any{"nominalCurrent": 2.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "m1", Type: "motor_3ph", Label: "M1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": 6.0, "cosPhi": 0.85},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
		{ID: "fr_nc", Type: "contact_nc", Label: "FR1", X: 200, Y: 0, Pins: twoPin("95", "96")},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60},
		{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
		{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
		{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160},
		{ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160},
		{ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0) // 0.05s per step; Trip Class 10 trips on sustained 3x overload
	var snap models.TickSnapshot
	for i := 0; i < 400; i++ {
		snap = c.Step()
		if snap.TrippedDevices["fr1"] {
			break
		}
	}
	if !snap.TrippedDevices["fr1"] || !snap.ComponentStates["fr_nc"] {
		t.Fatalf("expected thermal relay fr1 and auxiliary NC contact fr_nc tripped, got tripped=%+v states=%+v heat=%+v",
			snap.TrippedDevices, snap.ComponentStates, snap.ThermalHeat)
	}
	if snap.MotorDirections["m1"] == 0 {
		t.Fatalf("expected direct-wired main path to stay conductive when thermal relay trips without contactor, got %+v", snap.MotorDirections)
	}

	snap = c.ResetDevice("fr1")
	if snap.TrippedDevices["fr1"] || snap.ThermalHeat["fr1"] != 0 {
		t.Fatalf("expected thermal relay cleared on ResetDevice, got %+v", snap)
	}
}

func TestFuseBlowsOnShortCircuitAndResets(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{ID: "f1", Type: "fuse", Label: "F1", X: 60, Y: 0, Pins: twoPin("1", "2")},
		makeComp("n1", "src_n", 120, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	c := NewController(nil)
	c.SetProject(p)
	snap := c.Start()
	if !snap.TrippedDevices["f1"] {
		t.Fatalf("expected fuse f1 to blow and isolate short circuit, got %+v", snap)
	}
	if snap.ShortCircuit != nil && snap.ShortCircuit.Active {
		t.Fatalf("expected short circuit cleared once fuse opened circuit")
	}
	c.Stop()
}

func TestFuse10ATripsOn15AMotorAndCCurveToleratesInrush(t *testing.T) {
	buildMotorCircuit := func(rated float64, curve string, icnKa float64) models.Project {
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("q1", "src_3ph", 0, 0, []models.Pin{
				{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
				{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
				{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
			}),
			{
				ID: "f3", Type: "fuse_3ph", Label: "F1", X: 0, Y: 100,
				Props: map[string]any{"ratedCurrent": rated, "curve": curve, "icnKa": icnKa},
				Pins: []models.Pin{
					{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
					{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
					{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
				},
			},
			{
				ID: "m1", Type: "motor_3ph", Label: "M1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 15.0, "powerKw": 2.2, "cosPhi": 0.85},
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

	// 10A C-curve fuse with 15A motor MUST trip reliably (fixes 10A vs 15A bug)
	c1 := NewController(nil)
	c1.SetProject(buildMotorCircuit(10.0, "C", 6.0))
	c1.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 1000; i++ {
		snap = c1.Step()
		if snap.TrippedDevices["f3"] {
			break
		}
	}
	if !snap.TrippedDevices["f3"] {
		t.Fatalf("expected 10A fuse to trip on 15A motor, got tripped=%+v", snap.TrippedDevices)
	}

	// 16A C-curve fuse MUST tolerate 15A motor startup inrush and settle to ~15A at SpeedRatio=1
	c2 := NewController(nil)
	c2.SetProject(buildMotorCircuit(16.0, "C", 6.0))
	c2.SetSpeed(5.0)
	firstSnap := c2.Step()
	if firstSnap.MotorCurrents["m1"] < 60.0 {
		t.Fatalf("expected motor startup inrush >= 60A for 15A motor, got %v", firstSnap.MotorCurrents["m1"])
	}
	for i := 0; i < 30; i++ {
		snap = c2.Step()
	}
	if snap.TrippedDevices["f3"] {
		t.Fatalf("expected 16A C-curve fuse to survive 15A motor startup, got tripped")
	}
	if snap.MotorSpeeds["m1"] < 0.99 || snap.MotorCurrents["m1"] > 16.0 {
		t.Fatalf("expected motor at full speed (~15A), got speed=%v cur=%v", snap.MotorSpeeds["m1"], snap.MotorCurrents["m1"])
	}
}

func TestFuseExceedingIcnTriggersCriticalShortAlert(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		{
			ID: "f3", Type: "fuse_3ph", Label: "F1", X: 0, Y: 100,
			Props: map[string]any{"ratedCurrent": 16.0, "curve": "C", "icnKa": 6.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60},
		{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
		{ID: "w_short", X1: -40, Y1: 140, X2: 0, Y2: 140},
	}
	c := NewController(nil)
	c.SetProject(p)
	snap := c.Start()
	if snap.ShortCircuit == nil || !snap.ShortCircuit.Active {
		t.Fatalf("expected critical short-circuit alert when 3ph fault (7.5 kA) > Icn (6.0 kA)")
	}
	c.Stop()
}
