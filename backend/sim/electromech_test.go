package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func twoPin(p1, p2 string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: p1, RelX: -40, RelY: 0},
		{ID: "p2", Name: p2, RelX: 40, RelY: 0},
	}
}

func TestCoilContactMatchingAndLatch(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("s1", "push_button", 60, 0, twoPin("3", "4")),
		makeComp("k1", "contactor_coil", 140, 0, twoPin("A1", "A2")),
		makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
		// Self-holding seal NO contact labeled K1 in parallel with Start button s1
		makeComp("k1_no", "contact_no", 60, 60, twoPin("13", "14")),
		// Auxiliary NC contact labeled K1
		makeComp("k1_nc", "contact_nc", 60, 120, twoPin("21", "22")),
	}
	p.Components[2].Label = "M"
	p.Components[4].Label = "M"
	p.Components[5].Label = "M"
	p.Wires = []models.Wire{
		{ID: "w_l1_s1", X1: 20, Y1: 0, X2: 20, Y2: 60},
		{ID: "w_s1_k1", X1: 100, Y1: 0, X2: 100, Y2: 60},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.Start()

	// Press Start button -> coil M energizes
	snap := c.SetComponentInput("s1", true)
	if !snap.ComponentStates["k1"] || !snap.ComponentStates["k1_no"] || !snap.ComponentStates["k1_nc"] {
		t.Fatalf("expected M coil & M contacts active on start press, got %+v", snap.ComponentStates)
	}

	// Release Start button -> self-holding latch keeps M energized!
	snap = c.SetComponentInput("s1", false)
	if !snap.ComponentStates["k1"] {
		t.Fatalf("expected M coil to stay latched via M NO contact after releasing Start")
	}
	c.Stop()
}

func TestTimerCoilTONDelayAndReset(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("s1", "push_button", 60, 0, twoPin("3", "4")),
		{
			ID: "t1", Type: "timer_coil", Label: "T1", X: 140, Y: 0,
			Props: map[string]any{"delaySec": 0.04},
			Pins:  twoPin("A1", "A2"),
		},
		makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
		{ID: "t1_no", Type: "timer_contact_no", Label: "T1", X: 60, Y: 60, Pins: twoPin("17", "18")},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetComponentInput("s1", true)

	// Step 3 times (0.03s < 0.04s): timer coil powered, contact not done yet
	for i := 0; i < 3; i++ {
		snap := c.Step()
		if snap.ComponentStates["t1_no"] {
			t.Fatalf("timer contact closed too early at tick %d", i+1)
		}
	}
	// Step 4th time (0.04s >= 0.04s): TON contact closes!
	snap := c.Step()
	if !snap.ComponentStates["t1_no"] {
		t.Fatalf("expected TON contact to close at 0.04s, progress=%+v", snap.TimerProgress)
	}

	// Release button -> TON resets immediately
	snap = c.SetComponentInput("s1", false)
	snap = c.Step()
	if snap.ComponentStates["t1_no"] || snap.TimerProgress["t1"] != 0 {
		t.Fatalf("expected TON to reset when unpowered, got states=%+v prog=%+v", snap.ComponentStates, snap.TimerProgress)
	}
}

func TestMotorPhaseSequenceDirection(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: 40, RelY: -20},
			{ID: "p2", Name: "L2", RelX: 40, RelY: 0},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 20},
		}),
		makeComp("m1", "motor_3ph", 140, 0, []models.Pin{
			{ID: "p1", Name: "U1", RelX: -40, RelY: -20},
			{ID: "p2", Name: "V1", RelX: -40, RelY: 0},
			{ID: "p3", Name: "W1", RelX: -40, RelY: 20},
		}),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: -20, X2: 100, Y2: -20},
		{ID: "w2", X1: 40, Y1: 0, X2: 100, Y2: 0},
		{ID: "w3", X1: 40, Y1: 20, X2: 100, Y2: 20},
	}

	c := NewController(nil)
	c.SetProject(p)
	snap := c.Step()
	if snap.MotorDirections["m1"] != 1 {
		t.Fatalf("expected CW (+1) for L1-L2-L3, got %+v", snap.MotorDirections)
	}

	// Swap V1 and W1 -> CCW (-1)
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: -20, X2: 100, Y2: -20},
		{ID: "w2", X1: 40, Y1: 0, X2: 100, Y2: 20},
		{ID: "w3", X1: 40, Y1: 20, X2: 100, Y2: 0},
	}
	c.SetProject(p)
	snap = c.Step()
	if snap.MotorDirections["m1"] != -1 {
		t.Fatalf("expected CCW (-1) for L1-L3-L2, got %+v", snap.MotorDirections)
	}
}
