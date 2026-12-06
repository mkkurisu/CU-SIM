package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func threePinPot(x, y, ohms, wiperPos float64) models.Component {
	return models.Component{
		ID: "res_pot1", Type: "potentiometer", Domain: "electronics", Label: "POT1",
		X: x, Y: y, Props: map[string]any{"ohms": ohms, "wiperPos": wiperPos},
		Pins: []models.Pin{
			{ID: "p1", Name: "A", RelX: -40, RelY: 0},
			{ID: "p2", Name: "W", RelX: 0, RelY: -40},
			{ID: "p3", Name: "B", RelX: 40, RelY: 0},
		},
	}
}

func TestWireCurrentMatchesSeriesRLBranch(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 60, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "ind_l1", Type: "inductor", Label: "L1", X: 260, Y: 100, Rotation: 90, Props: map[string]any{"inductance": 0.1}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 260, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 260, Y2: 60},
		{ID: "w3", X1: 260, Y1: 140, X2: 140, Y2: 140},
		{ID: "w4", X1: 140, Y1: 140, X2: 40, Y2: 140},
	}

	eng := NewEngine()
	watch := map[string]bool{
		"c:res_r1": true, "c:ind_l1": true,
		"w:w1": true, "w:w2": true, "w:w3": true, "w:w4": true,
	}
	var res StepResult
	var sR, sL, sW1, sW2, sW3, sW4 []models.ScopeSample
	for i := 0; i < 400; i++ {
		res = eng.Step(p, map[string]bool{}, 100e-6, true, watch)
		sR = append(sR, res.ScopeSamples["c:res_r1"]...)
		sL = append(sL, res.ScopeSamples["c:ind_l1"]...)
		sW1 = append(sW1, res.ScopeSamples["w:w1"]...)
		sW2 = append(sW2, res.ScopeSamples["w:w2"]...)
		sW3 = append(sW3, res.ScopeSamples["w:w3"]...)
		sW4 = append(sW4, res.ScopeSamples["w:w4"]...)
	}

	irmsR := res.CompCurrentsRms["res_r1"]
	irmsL := res.CompCurrentsRms["ind_l1"]
	if irmsR < 0.05 || math.Abs(irmsR-irmsL) > 1e-4 {
		t.Fatalf("expected matching series R-L Irms > 0.05A, got R=%.6f L=%.6f", irmsR, irmsL)
	}
	for _, wid := range []string{"w1", "w2", "w3", "w4"} {
		if math.Abs(res.WireCurrentsRms[wid]-irmsR) > 1e-4 {
			t.Fatalf("expected wire %s Irms=%.6f to match R-L Irms=%.6f", wid, res.WireCurrentsRms[wid], irmsR)
		}
	}
	for i := range sR {
		rAbs := math.Abs(sR[i].I)
		if math.Abs(rAbs-math.Abs(sL[i].I)) > 1e-6 ||
			math.Abs(rAbs-math.Abs(sW1[i].I)) > 1e-6 ||
			math.Abs(rAbs-math.Abs(sW2[i].I)) > 1e-6 ||
			math.Abs(rAbs-math.Abs(sW3[i].I)) > 1e-6 ||
			math.Abs(rAbs-math.Abs(sW4[i].I)) > 1e-6 {
			t.Fatalf("sample %d wire current mismatch: R=%.6f L=%.6f w1=%.6f w2=%.6f w3=%.6f w4=%.6f",
				i, sR[i].I, sL[i].I, sW1[i].I, sW2[i].I, sW3[i].I, sW4[i].I)
		}
	}
}

func TestDCCurrentSourceNortonDivider(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 300.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w_feed", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w_top2", X1: 140, Y1: 60, X2: 220, Y2: 60},
		{ID: "w_bot1", X1: 40, Y1: 140, X2: 140, Y2: 140},
		{ID: "w_bot2", X1: 140, Y1: 140, X2: 220, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	if math.Abs(res.ComponentVoltages["res_r1"]-0.75) > 1e-3 {
		t.Fatalf("expected Norton node voltage 0.75V, got %.5fV", res.ComponentVoltages["res_r1"])
	}
	if math.Abs(res.ComponentCurrents["res_r1"]-0.0075) > 1e-5 {
		t.Fatalf("expected I_R1 = 7.5mA, got %.6fA", res.ComponentCurrents["res_r1"])
	}
	if math.Abs(res.ComponentCurrents["res_r2"]-0.0025) > 1e-5 {
		t.Fatalf("expected I_R2 = 2.5mA, got %.6fA", res.ComponentCurrents["res_r2"])
	}
	if math.Abs(res.WireCurrents["w_feed"]-0.01) > 1e-5 {
		t.Fatalf("expected feeder wire 10.0mA, got %.6fA", res.WireCurrents["w_feed"])
	}
}

func TestPotentiometerVoltageDivider(t *testing.T) {
	cases := []struct {
		wiper float64
		wantV float64
	}{
		{0.25, 7.5},
		{0.50, 5.0},
		{0.75, 2.5},
		{0.00, 10.0},
		{1.00, 0.0},
	}
	for _, tc := range cases {
		p := models.NewEmptyProject("electronics")
		p.Components = []models.Component{
			{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
			threePinPot(140, 100, 10000.0, tc.wiper),
			gndComp("gnd_1", 180, 160),
		}
		p.Wires = []models.Wire{
			{ID: "w_a", X1: 40, Y1: 60, X2: 100, Y2: 60},
			{ID: "w_a2", X1: 100, Y1: 60, X2: 100, Y2: 100},
			{ID: "w_b", X1: 40, Y1: 140, X2: 180, Y2: 140},
			{ID: "w_b2", X1: 180, Y1: 140, X2: 180, Y2: 100},
		}
		eng := NewEngine()
		res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
		vw := res.PinVoltages["res_pot1"][1]
		if math.Abs(vw-tc.wantV) > 0.01 {
			t.Fatalf("wiper=%.2f: expected V(W)=%.2fV, got %.4fV", tc.wiper, tc.wantV, vw)
		}
	}

	// Loaded wiper KCL check: 10V across 10k pot at 50% with 5k load on W -> Req = 5k || 5k = 2.5k, Vw = 10 * 2.5/7.5 = 3.3333V
	pLoad := models.NewEmptyProject("electronics")
	pLoad.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		threePinPot(140, 100, 10000.0, 0.5),
		{ID: "res_rl", Type: "resistor", Label: "RL", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 5000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pLoad.Wires = []models.Wire{
		{ID: "w_a", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w_a2", X1: 100, Y1: 60, X2: 100, Y2: 100},
		{ID: "w_w", X1: 140, Y1: 60, X2: 240, Y2: 60},
		{ID: "w_b", X1: 40, Y1: 140, X2: 180, Y2: 140},
		{ID: "w_b2", X1: 180, Y1: 140, X2: 180, Y2: 100},
		{ID: "w_rlg", X1: 180, Y1: 140, X2: 240, Y2: 140},
	}
	engL := NewEngine()
	resL := engL.Step(pLoad, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resL.PinVoltages["res_pot1"][1]-10.0/3.0) > 1e-3 {
		t.Fatalf("loaded pot expected 3.333V, got %.4fV", resL.PinVoltages["res_pot1"][1])
	}
	if math.Abs(resL.WireCurrents["w_w"]-resL.ComponentCurrents["res_rl"]) > 1e-6 {
		t.Fatalf("wiper wire w_w current %.6f != RL current %.6f", resL.WireCurrents["w_w"], resL.ComponentCurrents["res_rl"])
	}
}

func TestPWMSourceDutyCycleAverage(t *testing.T) {
	for _, tc := range []struct {
		duty  float64
		wantV float64
	}{
		{25.0, 2.5},
		{75.0, 7.5},
	} {
		p := models.NewEmptyProject("electronics")
		p.Components = []models.Component{
			{ID: "src_pwm1", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 10.0, "vLow": 0.0, "frequency": 100.0, "dutyCycle": tc.duty}, Pins: twoPin("+", "-")},
			{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
			{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
		}
		eng := NewEngine()
		watch := map[string]bool{"c:res_r1": true}
		var samples []models.ScopeSample
		for i := 0; i < 200; i++ {
			res := eng.Step(p, map[string]bool{}, 100e-6, true, watch)
			samples = append(samples, res.ScopeSamples["c:res_r1"]...)
		}
		sum := 0.0
		for _, s := range samples {
			sum += s.V
		}
		avg := sum / float64(len(samples))
		if math.Abs(avg-tc.wantV) > 0.15 {
			t.Fatalf("duty=%.0f%%: expected avg V=%.2fV, got %.4fV", tc.duty, tc.wantV, avg)
		}
	}
}

func TestDCSourceInternalResistanceMaxPowerTransfer(t *testing.T) {
	solvePower := func(rLoad float64) float64 {
		p := models.NewEmptyProject("electronics")
		p.Components = []models.Component{
			{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0, "rInt": 2.0}, Pins: twoPin("+", "-")},
			{ID: "res_r1", Type: "resistor", Label: "RL", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": rLoad}, Pins: twoPin("1", "2")},
			gndComp("gnd_1", 40, 160),
		}
		p.Wires = []models.Wire{
			{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
			{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
		}
		eng := NewEngine()
		res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
		return res.ComponentPowers["res_r1"]
	}

	p1 := solvePower(1.0)
	p2 := solvePower(2.0)
	p4 := solvePower(4.0)
	if math.Abs(p2-12.5) > 0.01 {
		t.Fatalf("expected max load power 12.50W at R_load=rInt=2ohm, got %.4fW", p2)
	}
	if p2 <= p1 || p2 <= p4 {
		t.Fatalf("expected P(2ohm)=%.3f > P(1ohm)=%.3f and P(4ohm)=%.3f", p2, p1, p4)
	}

	// Shorted source with rInt=2ohm must not report fatal ideal-source short circuit and gives 5A.
	pShort := models.NewEmptyProject("electronics")
	pShort.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0, "rInt": 2.0}, Pins: twoPin("+", "-")},
		gndComp("gnd_1", 40, 160),
	}
	pShort.Wires = []models.Wire{{ID: "w_short", X1: 40, Y1: 60, X2: 40, Y2: 140}}
	resS := NewEngine().Step(pShort, map[string]bool{}, 0.01, true, nil)
	if resS.ShortCircuit != nil && resS.ShortCircuit.Active {
		t.Fatalf("did not expect ideal short circuit error when rInt=2ohm")
	}
	if math.Abs(math.Abs(resS.ComponentCurrents["src_v1"])-5.0) > 1e-4 {
		t.Fatalf("expected shorted current 5.0A, got %.4fA", resS.ComponentCurrents["src_v1"])
	}
}
