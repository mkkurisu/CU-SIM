package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func threePolePins() []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
		{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
		{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
	}
}

func buildCalibMotorCircuit(fuseRated float64, curve string, thermalIn, motorIn, motorKw float64, dropL3 bool) models.Project {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: -40, RelY: 40},
			{ID: "p2", Name: "L2", RelX: 0, RelY: 40},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 40},
		}),
		{
			ID: "f3", Type: "fuse_3ph", Label: "F1", X: 0, Y: 100,
			Props: map[string]any{"ratedCurrent": fuseRated, "curve": curve, "icnKa": 6.0},
			Pins:  threePolePins(),
		},
		{
			ID: "fr1", Type: "thermal_relay", Label: "FR1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": thermalIn, "tripClass": "10A"},
			Pins:  threePolePins(),
		},
		{
			ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 300,
			Props: map[string]any{"nominalCurrent": motorIn, "powerKw": motorKw, "cosPhi": 0.85, "loadRatio": 1.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "U1", RelX: -40, RelY: -40},
				{ID: "p2", Name: "V1", RelX: 0, RelY: -40},
				{ID: "p3", Name: "W1", RelX: 40, RelY: -40},
			},
		},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60}, {ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60},
		{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160}, {ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160}, {ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		{ID: "w7", X1: -40, Y1: 240, X2: -40, Y2: 260}, {ID: "w8", X1: 0, Y1: 240, X2: 0, Y2: 260}, {ID: "w9", X1: 40, Y1: 240, X2: 40, Y2: 260},
	}
	if !dropL3 {
		p.Wires = append(p.Wires, models.Wire{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60})
	}
	return p
}

func TestThermalRelayClass10ToleratesNormalStartupAndTripsOnPhaseLoss(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildCalibMotorCircuit(16.0, "C", 4.5, 4.5, 2.2, false))
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 70; i++ { // 3.5s sim time
		snap = c.Step()
		if snap.TrippedDevices["fr1"] {
			t.Fatalf("thermal relay tripped prematurely at step %d (heat=%.2f)", i+1, snap.ThermalHeat["fr1"])
		}
	}
	if snap.MotorSpeeds["mo1"] < 0.99 {
		t.Fatalf("expected motor at full speed after 3.5s, got %v", snap.MotorSpeeds["mo1"])
	}

	// Phase loss (L3 disconnected): thermal relay must detect differential loss and trip
	cLoss := NewController(nil)
	cLoss.SetProject(buildCalibMotorCircuit(16.0, "C", 4.5, 4.5, 2.2, true))
	cLoss.SetSpeed(5.0)
	for i := 0; i < 650; i++ { // up to 32.5s sim time
		snap = cLoss.Step()
		if snap.TrippedDevices["fr1"] {
			break
		}
	}
	if !snap.TrippedDevices["fr1"] {
		t.Fatalf("expected thermal relay to trip on phase loss, got heat=%.2f", snap.ThermalHeat["fr1"])
	}
}

func TestIECFuseBCAndThermalCalibration(t *testing.T) {
	// 1) 6A B-curve + 4.5A / 2.2kW motor -> magnetic instant trip on step 1 (k = 4.36 >= 3.0)
	cB6 := NewController(nil)
	cB6.SetProject(buildCalibMotorCircuit(6.0, "B", 4.5, 4.5, 2.2, false))
	if snap := cB6.Step(); !snap.TrippedDevices["f3"] {
		t.Fatalf("expected 6A B-curve magnetic instant trip, cur=%.2f", snap.MotorCurrents["mo1"])
	}

	// 2) 10A B-curve in thermal region (1.13 < k < 3.0) with 4.5A / 5.5kW motor -> fast thermal trip
	cB10 := NewController(nil)
	cB10.SetProject(buildCalibMotorCircuit(10.0, "B", 4.5, 4.5, 5.5, false))
	cB10.SetSpeed(5.0)
	var snapB10 models.TickSnapshot
	for i := 0; i < 60; i++ {
		snapB10 = cB10.Step()
		if snapB10.TrippedDevices["f3"] {
			break
		}
	}
	if !snapB10.TrippedDevices["f3"] {
		t.Fatalf("expected 10A B-curve fast thermal trip on 5.5kW motor startup")
	}

	// 3) 10A C-curve + 4.5A / 2.2kW motor -> startup completes without tripping
	cC10 := NewController(nil)
	cC10.SetProject(buildCalibMotorCircuit(10.0, "C", 4.5, 4.5, 2.2, false))
	cC10.SetSpeed(5.0)
	var snapC10 models.TickSnapshot
	for i := 0; i < 70; i++ {
		snapC10 = cC10.Step()
		if snapC10.TrippedDevices["f3"] {
			t.Fatalf("10A C-curve tripped prematurely at step %d", i+1)
		}
	}
	if snapC10.MotorSpeeds["mo1"] < 0.99 {
		t.Fatalf("expected motor at full speed under 10A C fuse, got %v", snapC10.MotorSpeeds["mo1"])
	}

	// 4) 6A C-curve + 7A continuous load -> trips thermally via K_C=22.0
	pOver := models.NewEmptyProject("electromechanical")
	pOver.Components = []models.Component{
		makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{ID: "f1", Type: "fuse", Label: "F1", X: 60, Y: 0, Props: map[string]any{"ratedCurrent": 6.0, "curve": "C"}, Pins: twoPin("1", "2")},
		{ID: "r1", Type: "resistor", Label: "R1", X: 140, Y: 0, Props: map[string]any{"ohms": 220.0 / 7.0}, Pins: twoPin("1", "2")},
		makeComp("n1", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	cC6 := NewController(nil)
	cC6.SetProject(pOver)
	cC6.SetSpeed(5.0)
	var snapC6 models.TickSnapshot
	for i := 0; i < 6000; i++ {
		snapC6 = cC6.Step()
		if snapC6.TrippedDevices["f1"] {
			break
		}
	}
	if !snapC6.TrippedDevices["f1"] {
		t.Fatalf("expected 6A C-curve fuse to trip thermally on 7A continuous load")
	}
}

func TestThermalRelayTripClasses10Avs20(t *testing.T) {
	measureTripTime := func(tripClass string) float64 {
		// Locked-rotor 7.2 x In (32.4A through 4.5A relay) via resistor load
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("q1", "src_3ph", 0, 0, []models.Pin{
				{ID: "p1", Name: "L1", RelX: -40, RelY: 40}, {ID: "p2", Name: "L2", RelX: 0, RelY: 40}, {ID: "p3", Name: "L3", RelX: 40, RelY: 40},
			}),
			{ID: "fr1", Type: "thermal_relay", Label: "FR1", X: 0, Y: 100, Props: map[string]any{"nominalCurrent": 4.5, "tripClass": tripClass}, Pins: threePolePins()},
			// 3x motor stalled by low voltage? Simpler: 32.4A steady motor with huge load/kW or 14A motor -> let's use 32.4A / 500kW motor (at Speed=0, wait: 32.4A motor at 1x -> 4.5A * 7.2 = 32.4A)
			{
				ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 32.4, "powerKw": 0.1, "cosPhi": 0.85, "loadRatio": 1.0},
				Pins:  []models.Pin{{ID: "p1", Name: "U1", RelX: -40, RelY: -40}, {ID: "p2", Name: "V1", RelX: 0, RelY: -40}, {ID: "p3", Name: "W1", RelX: 40, RelY: -40}},
			},
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60}, {ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60}, {ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
			{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160}, {ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160}, {ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		}
		c := NewController(nil)
		c.SetProject(p)
		c.SetSpeed(5.0)
		for i := 0; i < 600; i++ {
			snap := c.Step()
			if snap.TrippedDevices["fr1"] {
				return snap.SimTime
			}
		}
		return -1
	}

	t10A := measureTripTime("10A")
	t20 := measureTripTime("20")
	if t10A <= 0 || t20 <= 0 || t20 <= t10A*2.0 {
		t.Fatalf("expected Class 20 (~15s) > 2x Class 10A (~6s) at 7.2xIn, got t10A=%.2fs t20=%.2fs", t10A, t20)
	}
}

func TestMotorInrushScalesWithPowerKw(t *testing.T) {
	checkRatio := func(kw, minMult, maxMult float64) {
		c := NewController(nil)
		c.SetProject(buildCalibMotorCircuit(100.0, "C", 10.0, 10.0, kw, false))
		snap := c.Step()
		ratio := snap.MotorCurrents["mo1"] / 10.0
		if ratio < minMult || ratio > maxMult {
			t.Fatalf("for %.2fkW motor expected inrush ratio in [%.2f, %.2f], got %.2f", kw, minMult, maxMult, ratio)
		}
	}
	checkRatio(0.37, 5.18, 5.26)
	checkRatio(7.5, 6.45, 6.55)
	checkRatio(100.0, 8.18, 8.22)
}

func TestMotor6PinStarDeltaAndShortFault(t *testing.T) {
	build6Pin := func(extraWires []models.Wire) models.Project {
		p := models.NewEmptyProject("electromechanical")
		p.Components = []models.Component{
			makeComp("q1", "src_3ph", 0, 0, []models.Pin{
				{ID: "p1", Name: "L1", RelX: -40, RelY: 40}, {ID: "p2", Name: "L2", RelX: 0, RelY: 40}, {ID: "p3", Name: "L3", RelX: 40, RelY: 40},
			}),
			{ID: "f3", Type: "fuse_3ph", Label: "F1", X: 0, Y: 100, Props: map[string]any{"ratedCurrent": 50.0, "curve": "C", "icnKa": 10.0}, Pins: threePolePins()},
			{
				ID: "m6", Type: "motor_3ph_6pin", Label: "MO1", X: 0, Y: 200,
				Props: map[string]any{"nominalCurrent": 10.0, "powerKw": 2.2, "cosPhi": 0.85, "loadRatio": 1.0},
				Pins: []models.Pin{
					{ID: "p1", Name: "U1", RelX: -40, RelY: -40}, {ID: "p2", Name: "V1", RelX: 0, RelY: -40}, {ID: "p3", Name: "W1", RelX: 40, RelY: -40},
					{ID: "p4", Name: "W2", RelX: -40, RelY: 40}, {ID: "p5", Name: "U2", RelX: 0, RelY: 40}, {ID: "p6", Name: "V2", RelX: 40, RelY: 40},
				},
			},
		}
		p.Wires = append([]models.Wire{
			{ID: "w1", X1: -40, Y1: 40, X2: -40, Y2: 60}, {ID: "w2", X1: 0, Y1: 40, X2: 0, Y2: 60}, {ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60},
			{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160}, {ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160}, {ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		}, extraWires...)
		return p
	}

	// Star (W2-U2-V2 bridged): Mode == "Y", 1/3 inrush current
	starWires := []models.Wire{{ID: "ys", X1: -40, Y1: 240, X2: 40, Y2: 240}}
	cStar := NewController(nil)
	cStar.SetProject(build6Pin(starWires))
	snapY := cStar.Step()

	// Delta (vertical jumpers U1-W2, V1-U2, W1-V2): Mode == "D", full inrush current
	deltaWires := []models.Wire{
		{ID: "d1", X1: -40, Y1: 160, X2: -40, Y2: 240},
		{ID: "d2", X1: 0, Y1: 160, X2: 0, Y2: 240},
		{ID: "d3", X1: 40, Y1: 160, X2: 40, Y2: 240},
	}
	cDelta := NewController(nil)
	cDelta.SetProject(build6Pin(deltaWires))
	snapD := cDelta.Step()

	if snapY.MotorModes["m6"] != "Y" || snapD.MotorModes["m6"] != "D" {
		t.Fatalf("expected modes Y and D, got %s and %s", snapY.MotorModes["m6"], snapD.MotorModes["m6"])
	}
	if diff := snapY.MotorCurrents["m6"]*3.0 - snapD.MotorCurrents["m6"]; diff < -0.1 || diff > 0.1 {
		t.Fatalf("expected Star inrush = 1/3 Delta inrush, got Y=%.2f D=%.2f", snapY.MotorCurrents["m6"], snapD.MotorCurrents["m6"])
	}

	// Simultaneous Star + Delta -> phase-phase short circuit & fuse blows immediately
	cShort := NewController(nil)
	cShort.SetProject(build6Pin(append(starWires, deltaWires...)))
	if snapS := cShort.Start(); !snapS.TrippedDevices["f3"] {
		t.Fatalf("expected fuse f3 to trip immediately on simultaneous Star+Delta short, got %+v", snapS)
	}
}

func TestOscilloscopeProbeValidation(t *testing.T) {
	makeProbeProj := func(chPinX, chPinY, gndPinX, gndPinY float64, dc bool) models.Project {
		p := models.NewEmptyProject("electronics")
		if dc {
			p.Components = []models.Component{makeComp("dc1", "dc_source", 0, 0, []models.Pin{{ID: "p1", Name: "+", RelX: 0, RelY: 0}, {ID: "p2", Name: "-", RelX: 100, RelY: 0}})}
		} else {
			p.Components = []models.Component{
				makeComp("l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 0, RelY: 0}}),
				makeComp("n1", "src_n", 100, 0, []models.Pin{{ID: "p1", Name: "N", RelX: 0, RelY: 0}}),
			}
		}
		p.Components = append(p.Components,
			makeComp("ch1", "scope_probe", chPinX, chPinY-20, []models.Pin{{ID: "p1", Name: "IN", RelX: 0, RelY: 20}}),
			makeComp("gnd1", "scope_gnd", gndPinX, gndPinY-20, []models.Pin{{ID: "p1", Name: "REF", RelX: 0, RelY: 20}}),
		)
		p.Components[len(p.Components)-2].Label = "CH1"
		p.Components[len(p.Components)-1].Label = "REF"
		return p
	}
	cOk := NewController(nil)
	cOk.SetProject(makeProbeProj(0, 0, 100, 0, false))
	if snap := cOk.Start(); snap.Status != models.SimRunning {
		t.Fatalf("expected valid AC probes to start, got %s", snap.Status)
	}
	cOk.Stop()
	for _, tc := range []struct {
		chX, gndX float64
		dc        bool
	}{{100, 0, false}, {100, 0, true}, {0, 0, false}} {
		c := NewController(nil)
		c.SetProject(makeProbeProj(tc.chX, 0, tc.gndX, 0, tc.dc))
		if snap := c.Start(); snap.Status != models.SimError || snap.ShortCircuit == nil || !snap.ShortCircuit.Active {
			t.Fatalf("expected probe error for %+v, got %+v", tc, snap)
		}
	}
}
