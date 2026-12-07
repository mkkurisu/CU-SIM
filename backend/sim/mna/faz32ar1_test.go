package mna

import (
	"math"
	"sync"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestMultiIslandGroundlessDC(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		// Island 1 (no GND)
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		// Island 2 (completely separate, no GND)
		{ID: "src_v2", Type: "dc_source", Label: "V2", X: 340, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 440, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 500.0}, Pins: twoPin("1", "2")},
		// Island 3: lone unconnected resistor (must remain isolated 0V/0A)
		{ID: "res_float", Type: "resistor", Label: "RF", X: 640, Y: 100, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
	}
	p.Wires = []models.Wire{
		{ID: "w1_top", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w1_bot", X1: 140, Y1: 140, X2: 40, Y2: 140},
		{ID: "w2_top", X1: 340, Y1: 60, X2: 440, Y2: 60},
		{ID: "w2_bot", X1: 440, Y1: 140, X2: 340, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)

	pv1 := res.PinVoltages["src_v1"]
	pv2 := res.PinVoltages["src_v2"]
	if len(pv1) < 2 || math.Abs(pv1[0]-5.0) > 1e-4 || math.Abs(pv1[1]-0.0) > 1e-4 {
		t.Fatalf("island 1 pin voltages mismatch: expected [+5, 0], got %v", pv1)
	}
	if len(pv2) < 2 || math.Abs(pv2[0]-5.0) > 1e-4 || math.Abs(pv2[1]-0.0) > 1e-4 {
		t.Fatalf("island 2 pin voltages mismatch: expected [+5, 0], got %v", pv2)
	}
	if math.Abs(res.ComponentCurrents["res_r1"]-0.005) > 1e-5 {
		t.Fatalf("island 1 R1 expected 5mA, got %.6fA", res.ComponentCurrents["res_r1"])
	}
	if math.Abs(res.ComponentCurrents["res_r2"]-0.010) > 1e-5 {
		t.Fatalf("island 2 R2 expected 10mA, got %.6fA", res.ComponentCurrents["res_r2"])
	}
	if math.Abs(res.ComponentVoltages["res_float"]) > 1e-6 || math.Abs(res.ComponentCurrents["res_float"]) > 1e-9 {
		t.Fatalf("expected isolated floating resistor to stay at 0V/0A, got V=%.4f I=%.6f",
			res.ComponentVoltages["res_float"], res.ComponentCurrents["res_float"])
	}
}

func TestBJTPNPNoOscillation200Steps(t *testing.T) {
	// Case A: Forward-biased PNP divider bias (VDD=+12V on Emitter via RE, divider RB1/RB2, collector RC)
	pFwd := models.NewEmptyProject("electronics")
	pFwd.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_re", Type: "resistor", Label: "RE", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 2200.0}, Pins: twoPin("1", "2")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 470000.0}, Pins: twoPin("1", "2")},
		// Rotate 180 flip-free: pin0=B(-40,0)->right(160->240), Wait keep default pin layout: E is top/bottom via RE->VCC, C->RC->GND
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 0),
	}
	pFwd.Wires = []models.Wire{
		{ID: "w_vcc_re", X1: 40, Y1: 60, X2: 220, Y2: 260}, // connects +12V to RE bottom pin
		{ID: "w_gnd_rc", X1: 220, Y1: 20, X2: 220, Y2: -20},
		{ID: "w_rb", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}

	// Case B: Reverse-biased / cutoff PNP BJT (Base pulled to +12V above Emitter/Collector -> deep cutoff)
	pRev := models.NewEmptyProject("electronics")
	pRev.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 2200.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	pRev.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 220, Y2: 20},
	}

	for _, tc := range []struct {
		name       string
		proj       models.Project
		wantRegion string
	}{
		{"forward_active_pnp", pFwd, "Aktif"},
		{"reverse_cutoff_pnp", pRev, "Kesim"},
	} {
		eng := NewEngine()
		minVce, maxVce := math.Inf(1), math.Inf(-1)
		minIc, maxIc := math.Inf(1), math.Inf(-1)
		var lastSt models.SemiState
		for step := 0; step < 200; step++ {
			res := eng.Step(tc.proj, map[string]bool{}, 100e-6, true, nil)
			st := res.SemiStates["tr_q1"]
			lastSt = st
			if st.V2 < minVce {
				minVce = st.V2
			}
			if st.V2 > maxVce {
				maxVce = st.V2
			}
			if st.I2 < minIc {
				minIc = st.I2
			}
			if st.I2 > maxIc {
				maxIc = st.I2
			}
		}
		if lastSt.Region != tc.wantRegion {
			t.Fatalf("%s: expected region %q, got %q (Vbe=%.4f Vce=%.4f Ic=%.4fmA)",
				tc.name, tc.wantRegion, lastSt.Region, lastSt.V1, lastSt.V2, lastSt.I2*1e3)
		}
		if maxVce-minVce > 1e-6 || maxIc-minIc > 1e-6 {
			t.Fatalf("%s: PNP DC oscillation detected over 200 steps! dVce=%.9f dIc=%.9f",
				tc.name, maxVce-minVce, maxIc-minIc)
		}
	}
}

func TestDCSourcePolarityAndWireCurrentDirection(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 7.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w_top", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w_bot", X1: 140, Y1: 140, X2: 40, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 100e-6, true, nil)

	if math.Abs(res.ComponentVoltages["src_v1"]-7.0) > 1e-4 {
		t.Fatalf("expected V1 voltage +7.00V, got %.6fV", res.ComponentVoltages["src_v1"])
	}
	if math.Abs(res.ComponentCurrents["src_v1"]-0.07) > 1e-5 {
		t.Fatalf("expected V1 generator current +70mA, got %.6fA", res.ComponentCurrents["src_v1"])
	}
	if math.Abs(res.WireCurrents["w_top"]-0.07) > 1e-5 || res.ActiveWires["w_top"] != 1 {
		t.Fatalf("expected w_top clockwise +70mA (dir=+1), got I=%.6fA dir=%d", res.WireCurrents["w_top"], res.ActiveWires["w_top"])
	}
	if math.Abs(res.WireCurrents["w_bot"]-0.07) > 1e-5 || res.ActiveWires["w_bot"] != 1 {
		t.Fatalf("expected w_bot clockwise +70mA (dir=+1), got I=%.6fA dir=%d", res.WireCurrents["w_bot"], res.ActiveWires["w_bot"])
	}
	path := res.ActiveCompPaths["src_v1"]
	if len(path) != 2 || path[0] != 1 || path[1] != 0 {
		t.Fatalf("expected source dots rising from - (1) to + (0) in generator mode, got %v", path)
	}

	eng.SetSourceCurrentPassive(true)
	resPassive := eng.Step(p, map[string]bool{}, 100e-6, true, nil)
	if math.Abs(resPassive.ComponentCurrents["src_v1"]+0.07) > 1e-5 {
		t.Fatalf("expected V1 passive current -70mA, got %.6fA", resPassive.ComponentCurrents["src_v1"])
	}
	if pth := resPassive.ActiveCompPaths["src_v1"]; len(pth) != 2 || pth[0] != 0 || pth[1] != 1 {
		t.Fatalf("expected passive mode comp path [0 1] so negative velocity still rises 1->0, got %v", pth)
	}
}

func TestMNAConcurrentStepAndCloneStress(t *testing.T) {
	base := models.NewEmptyProject("electronics")
	base.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r5", Type: "resistor", Label: "R5", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	base.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 140, Y1: 140, X2: 40, Y2: 140},
	}

	eng := NewEngine()
	var wg sync.WaitGroup
	for g := 0; g < 100; g++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			p := base.Clone()
			p.Components[1].Props["ohms"] = 200.0 + float64(idx*25)
			res := eng.Step(p, map[string]bool{}, 100e-6, true, nil)
			if res.ShortCircuit != nil && res.ShortCircuit.Active {
				t.Errorf("unexpected short circuit on iter %d", idx)
			}
		}(g)
	}
	wg.Wait()
}
