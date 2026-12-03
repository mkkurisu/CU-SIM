package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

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
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "fr1", Type: "thermal_relay", Label: "FR1", X: 0, Y: 200,
			Props: map[string]any{"nominalCurrent": thermalIn},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: -40}, {ID: "p2", Name: "2", RelX: -40, RelY: 40},
				{ID: "p3", Name: "3", RelX: 0, RelY: -40}, {ID: "p4", Name: "4", RelX: 0, RelY: 40},
				{ID: "p5", Name: "5", RelX: 40, RelY: -40}, {ID: "p6", Name: "6", RelX: 40, RelY: 40},
			},
		},
		{
			ID: "mo1", Type: "motor_3ph", Label: "MO1", X: 0, Y: 300,
			Props: map[string]any{"nominalCurrent": motorIn, "powerKw": motorKw, "cosPhi": 0.85},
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
		{ID: "w4", X1: -40, Y1: 140, X2: -40, Y2: 160},
		{ID: "w5", X1: 0, Y1: 140, X2: 0, Y2: 160},
		{ID: "w6", X1: 40, Y1: 140, X2: 40, Y2: 160},
		{ID: "w7", X1: -40, Y1: 240, X2: -40, Y2: 260},
		{ID: "w8", X1: 0, Y1: 240, X2: 0, Y2: 260},
		{ID: "w9", X1: 40, Y1: 240, X2: 40, Y2: 260},
	}
	if !dropL3 {
		p.Wires = append(p.Wires, models.Wire{ID: "w3", X1: 40, Y1: 40, X2: 40, Y2: 60})
	}
	return p
}

func TestThermalRelayClass10ToleratesNormalStartupAndTripsOnPhaseLoss(t *testing.T) {
	// 4.5A thermal relay + 4.5A 2.2kW motor must NOT trip during normal startup
	c := NewController(nil)
	c.SetProject(buildCalibMotorCircuit(16.0, "C", 4.5, 4.5, 2.2, false))
	c.SetSpeed(5.0) // 0.05s/step
	var snap models.TickSnapshot
	for i := 0; i < 60; i++ { // 3.0s sim time
		snap = c.Step()
		if snap.TrippedDevices["fr1"] {
			t.Fatalf("thermal relay tripped prematurely during normal startup at step %d (heat=%.2f)", i+1, snap.ThermalHeat["fr1"])
		}
	}
	if snap.MotorSpeeds["mo1"] < 0.99 {
		t.Fatalf("expected motor at full speed after 3s, got %v", snap.MotorSpeeds["mo1"])
	}

	// Phase loss (L3 disconnected): thermal relay must detect differential loss and trip
	cLoss := NewController(nil)
	cLoss.SetProject(buildCalibMotorCircuit(16.0, "C", 4.5, 4.5, 2.2, true))
	cLoss.SetSpeed(5.0)
	for i := 0; i < 300; i++ { // up to 15s sim time
		snap = cLoss.Step()
		if snap.TrippedDevices["fr1"] {
			break
		}
	}
	if !snap.TrippedDevices["fr1"] {
		t.Fatalf("expected thermal relay to trip on phase loss, got heat=%.2f", snap.ThermalHeat["fr1"])
	}
}

func TestFuseBCurveTripsOnMotorInrushWhileCCurveSurvives(t *testing.T) {
	// 6A B-curve (3.2x = 19.2A) trips instantaneously on 4.5A motor inrush (~24A)
	cB := NewController(nil)
	cB.SetProject(buildCalibMotorCircuit(6.0, "B", 4.5, 4.5, 2.2, false))
	cB.SetSpeed(5.0)
	snapB := cB.Step()
	if !snapB.TrippedDevices["f3"] {
		t.Fatalf("expected 6A B-curve fuse to trip on 4.5A motor inrush (~24A), got current=%.2f", snapB.MotorCurrents["mo1"])
	}

	// 6A L-curve (DIN fast) behaves identically
	cL := NewController(nil)
	cL.SetProject(buildCalibMotorCircuit(6.0, "L", 4.5, 4.5, 2.2, false))
	cL.SetSpeed(5.0)
	if snapL := cL.Step(); !snapL.TrippedDevices["f3"] {
		t.Fatalf("expected 6A L-curve fuse to trip on 4.5A motor inrush")
	}

	// 6A C-curve (8.2x = 49.2A) tolerates 4.5A motor startup (~24A)
	cC := NewController(nil)
	cC.SetProject(buildCalibMotorCircuit(6.0, "C", 4.5, 4.5, 2.2, false))
	cC.SetSpeed(5.0)
	var snapC models.TickSnapshot
	for i := 0; i < 60; i++ {
		snapC = cC.Step()
		if snapC.TrippedDevices["f3"] {
			t.Fatalf("expected 6A C-curve fuse to survive 4.5A motor startup, tripped at step %d", i+1)
		}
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
	checkRatio(0.37, 4.95, 5.05) // ~5.0x
	checkRatio(7.5, 6.2, 6.7)    // ~6.46x
	checkRatio(22.0, 7.95, 8.05) // clamped at 8.0x
}

func TestOscilloscopeProbeValidation(t *testing.T) {
	makeProbeProj := func(chPinX, chPinY, gndPinX, gndPinY float64, dc bool) models.Project {
		p := models.NewEmptyProject("electronics")
		if dc {
			p.Components = []models.Component{
				makeComp("dc1", "dc_source", 0, 0, []models.Pin{
					{ID: "p1", Name: "+", RelX: 0, RelY: 0},
					{ID: "p2", Name: "-", RelX: 100, RelY: 0},
				}),
			}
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

	// Correct AC connection (CH1 -> L1, REF -> N)
	cOk := NewController(nil)
	cOk.SetProject(makeProbeProj(0, 0, 100, 0, false))
	if snap := cOk.Start(); snap.Status != models.SimRunning {
		t.Fatalf("expected valid AC probes to start simulation, got status=%s err=%+v", snap.Status, snap.ShortCircuit)
	}
	cOk.Stop()

	// Reversed AC: CH1 -> N, REF -> L1
	cBadAC := NewController(nil)
	cBadAC.SetProject(makeProbeProj(100, 0, 0, 0, false))
	if snap := cBadAC.Start(); snap.Status != models.SimError || snap.ShortCircuit == nil || !snap.ShortCircuit.Active {
		t.Fatalf("expected AC probe error on CH->N / GND->L1, got %+v", snap)
	}

	// Reversed DC polarity: CH1 -> DC-, REF -> DC+
	cBadDC := NewController(nil)
	cBadDC.SetProject(makeProbeProj(100, 0, 0, 0, true))
	if snap := cBadDC.Start(); snap.Status != models.SimError || snap.ShortCircuit == nil || !snap.ShortCircuit.Active {
		t.Fatalf("expected DC reverse polarity error, got %+v", snap)
	}

	// Same node: CH1 -> L1, REF -> L1
	cSame := NewController(nil)
	cSame.SetProject(makeProbeProj(0, 0, 0, 0, false))
	if snap := cSame.Start(); snap.Status != models.SimError || snap.ShortCircuit == nil || !snap.ShortCircuit.Active {
		t.Fatalf("expected same-node probe error, got %+v", snap)
	}
}
