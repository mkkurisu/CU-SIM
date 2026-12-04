package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestMotor6PinSingleWindingStallAndFuseTrip(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{
			ID: "f1", Type: "fuse", Label: "F1", X: 80, Y: 0,
			Props: map[string]any{"ratedCurrent": 10.0, "curve": "B", "icnKa": 6.0},
			Pins:  twoPin("1", "2"),
		},
		{
			ID: "m6", Type: "motor_3ph_6pin", Label: "MO1", X: 200, Y: 100,
			Props: map[string]any{"nominalCurrent": 4.8, "powerKw": 2.2, "cosPhi": 0.85, "loadRatio": 1.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -60},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -60},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -60},
				{ID: "p4", Name: "W2", RelX: 60, RelY: -40},
				{ID: "p5", Name: "U2", RelX: 60, RelY: 0},
				{ID: "p6", Name: "V2", RelX: 60, RelY: 40},
			},
		},
		makeComp("n1", "src_n", 320, 140, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w_in", X1: 20, Y1: 0, X2: 40, Y2: 0},
		{ID: "w_v1", X1: 120, Y1: 0, X2: 200, Y2: 40},
		{ID: "w_v2", X1: 260, Y1: 140, X2: 300, Y2: 140},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	snap := c.Step()

	if snap.ShortCircuit != nil && snap.ShortCircuit.Active {
		t.Fatalf("expected no short circuit on single-winding V1-V2 connection, got %+v", snap.ShortCircuit)
	}
	if snap.MotorModes["m6"] != "STALL" || snap.MotorSpeeds["m6"] != 0 || snap.MotorDirections["m6"] != 0 {
		t.Fatalf("expected STALL with 0 speed/dir, got mode=%s speed=%v dir=%d",
			snap.MotorModes["m6"], snap.MotorSpeeds["m6"], snap.MotorDirections["m6"])
	}
	expected := 4.8 * 3.5
	if math.Abs(snap.MotorCurrents["m6"]-expected) > 0.05 {
		t.Fatalf("expected locked-rotor current ~%.3f A, got %.3f A", expected, snap.MotorCurrents["m6"])
	}
	if math.Abs(snap.WireCurrents["w_v1"]-expected) > 0.05 || math.Abs(snap.WireCurrents["w_v2"]-expected) > 0.05 {
		t.Fatalf("expected both V1/V2 wires carrying ~%.3f A, got v1=%.3f v2=%.3f",
			expected, snap.WireCurrents["w_v1"], snap.WireCurrents["w_v2"])
	}

	// 10A B-type fuse sees ~16.8A (1.68x In) -> trips via I^2t curve over time
	tripped := false
	for i := 0; i < 400; i++ {
		snap = c.Step()
		if snap.TrippedDevices["f1"] {
			tripped = true
			break
		}
	}
	if !tripped {
		t.Fatalf("expected 10A B-type fuse to trip on sustained locked-rotor current")
	}
}

func TestMotorInertiaCoastDownPreservesLastDir(t *testing.T) {
	buildSwitchMotor := func(kw float64, sixPin bool) models.Project {
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("q1", "src_3ph", 0, 0, []models.Pin{
				{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
				{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
				{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
			}),
			{ID: "qs1", Type: "cam_switch", Label: "QS1", X: 0, Y: 100, Props: map[string]any{"mode": "1-0-2"}, Pins: threePolePins()},
		}
		if sixPin {
			p.Components = append(p.Components, models.Component{
				ID: "mo1", Type: "motor_3ph_6pin", Label: "MO1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 4.8, "powerKw": kw, "cosPhi": 0.85, "loadRatio": 0.5, "hasBrake": false},
				Pins: []models.Pin{
					{ID: "p1", Name: "U1", RelX: -40, RelY: -40}, {ID: "p2", Name: "V1", RelX: 0, RelY: -40}, {ID: "p3", Name: "W1", RelX: 40, RelY: -40},
					{ID: "p4", Name: "W2", RelX: -40, RelY: 40}, {ID: "p5", Name: "U2", RelX: 0, RelY: 40}, {ID: "p6", Name: "V2", RelX: 40, RelY: 40},
				},
			})
			p.Wires = []models.Wire{{ID: "ys", X1: -40, Y1: 240, X2: 40, Y2: 240}}
		} else {
			p.Components = append(p.Components, models.Component{
				ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 4.8, "powerKw": kw, "cosPhi": 0.85, "loadRatio": 0.5, "hasBrake": false},
				Pins: []models.Pin{
					{ID: "p1", Name: "U1", RelX: -40, RelY: -40}, {ID: "p2", Name: "V1", RelX: 0, RelY: -40}, {ID: "p3", Name: "W1", RelX: 40, RelY: -40},
				},
			})
		}
		p.Wires = append(p.Wires,
			models.Wire{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60},
			models.Wire{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
			models.Wire{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
			models.Wire{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160},
			models.Wire{ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160},
			models.Wire{ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		)
		return p
	}

	measureCoastSteps := func(kw float64, sixPin bool) int {
		c := NewController(nil)
		c.SetProject(buildSwitchMotor(kw, sixPin))
		c.SetSpeed(5.0)
		c.SetSwitchPosition("qs1", 1)
		for i := 0; i < 120; i++ {
			c.Step()
		}
		snap := c.SetSwitchPosition("qs1", 0)
		if snap.MotorDirections["mo1"] != 0 || snap.MotorLastDirections["mo1"] != 1 || snap.MotorSpeeds["mo1"] <= 0.1 {
			t.Fatalf("expected dir=0, lastDir=1, speed>0.1 right after power cut, got dir=%d last=%d spd=%v",
				snap.MotorDirections["mo1"], snap.MotorLastDirections["mo1"], snap.MotorSpeeds["mo1"])
		}
		prevSpd := snap.MotorSpeeds["mo1"]
		coastSteps := 0
		for i := 0; i < 300; i++ {
			snap = c.Step()
			coastSteps++
			if snap.MotorSpeeds["mo1"] > 0 {
				if snap.MotorLastDirections["mo1"] != 1 {
					t.Fatalf("expected LastDir=1 preserved while coasting (spd=%v), got %d", snap.MotorSpeeds["mo1"], snap.MotorLastDirections["mo1"])
				}
				if snap.MotorSpeeds["mo1"] >= prevSpd {
					t.Fatalf("expected monotonic coast-down, prev=%v cur=%v", prevSpd, snap.MotorSpeeds["mo1"])
				}
				prevSpd = snap.MotorSpeeds["mo1"]
			} else {
				if snap.MotorLastDirections["mo1"] != 0 {
					t.Fatalf("expected LastDir=0 once speed hits 0, got %d", snap.MotorLastDirections["mo1"])
				}
				break
			}
		}
		if snap.MotorSpeeds["mo1"] != 0 {
			t.Fatalf("motor did not reach 0 speed within coast window, spd=%v", snap.MotorSpeeds["mo1"])
		}
		return coastSteps
	}

	smallCoast := measureCoastSteps(0.75, false)
	bigCoast := measureCoastSteps(18.5, true)
	if bigCoast <= smallCoast {
		t.Fatalf("expected larger 18.5kW motor to coast longer than 0.75kW motor, got big=%d small=%d", bigCoast, smallCoast)
	}
}

func TestLiveSliderUpdateComponentPropAndPrecision(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		{
			ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 140,
			Props: map[string]any{"nominalCurrent": 10.0, "powerKw": 2.2, "cosPhi": 0.85, "loadRatio": 1.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
		makeComp("l1_c", "src_l1", 200, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{ID: "r1", Type: "resistor", Label: "R1", X: 260, Y: 0, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		makeComp("n1_c", "src_n", 320, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 100},
		{ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 100},
		{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 100},
		{ID: "wr", X1: 300, Y1: 0, X2: 300, Y2: 0},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 80; i++ {
		snap = c.Step()
	}
	fullLoadCur := snap.MotorCurrents["mo1"]
	snap = c.UpdateComponentProp("mo1", "loadRatio", 0.2)
	lowLoadCur := snap.MotorCurrents["mo1"]
	if lowLoadCur >= fullLoadCur*0.75 {
		t.Fatalf("expected live loadRatio=0.2 to reduce steady current, full=%.3f low=%.3f", fullLoadCur, lowLoadCur)
	}

	snap = c.UpdateComponentProp("r1", "ohms", 333.0)
	// Verify 3-decimal rounding on float snapshot values
	if diff := math.Abs(snap.MotorCurrents["mo1"]*1000.0 - math.Round(snap.MotorCurrents["mo1"]*1000.0)); diff > 1e-9 {
		t.Fatalf("expected 3-decimal rounded MotorCurrents, got %v", snap.MotorCurrents["mo1"])
	}
}
