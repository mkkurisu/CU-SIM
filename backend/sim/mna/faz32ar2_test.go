package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func threePinSemiTopRef(a, b, c string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 20, RelY: 40},
		{ID: "p3", Name: c, RelX: 20, RelY: -40},
	}
}

func buildPMOSHighSideCircuit(withPullUp bool, pullUpOffsetY float64) models.Project {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "tr_m2", Type: "mosfet_p", Label: "M2", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": -2.0, "k": 0.002, "bodyDiode": false}, Pins: threePinSemiTopRef("G", "D", "S")},
		{ID: "led_6", Type: "led", Label: "LED6", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"forwardVoltage": 2.0, "nominalCurrent": 0.02}, Pins: twoPin("A", "K")},
		{ID: "res_rload", Type: "resistor", Label: "R1", X: 220, Y: 300, Rotation: 90, Props: map[string]any{"ohms": 220.0}, Pins: twoPin("1", "2")},
		{ID: "sw_1", Type: "switch_spst", Label: "S1", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"closed": false}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_2", 220, 360),
		gndComp("gnd_3", 100, 240),
	}
	p.Wires = []models.Wire{
		{ID: "w_vdd", X1: 40, Y1: 100, X2: 220, Y2: 100},
		{ID: "w_gate", X1: 100, Y1: 140, X2: 160, Y2: 140},
	}
	if withPullUp {
		p.Components = append(p.Components, models.Component{
			ID: "res_r9", Type: "resistor", Label: "R9", X: 100, Y: 60,
			Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2"),
		})
		p.Wires = append(p.Wires,
			models.Wire{ID: "w_pu1", X1: 60, Y1: 60, X2: 60, Y2: 100},
			models.Wire{ID: "w_pu2", X1: 140, Y1: 60, X2: 140, Y2: 140.0 + pullUpOffsetY},
		)
	}
	return p
}

func TestPMOSFloatingGatePullUpAndDeterministicTopology(t *testing.T) {
	// 1. Floating gate (switch open, no pull-up): Vgs ~ 0V, Id ~ 0A, Region == Kesim
	engFloat := NewEngine()
	resFloat := engFloat.Step(buildPMOSHighSideCircuit(false, 0), map[string]bool{}, 0.001, true, nil)
	stFloat := resFloat.SemiStates["tr_m2"]
	if stFloat.Region != "Kesim" || math.Abs(stFloat.V1) > 0.05 || math.Abs(stFloat.I2) > 1e-6 {
		t.Fatalf("expected floating-gate P-MOS in Kesim with Vgs~0 Id~0, got %+v", stFloat)
	}
	if resFloat.ComponentStates["led_6"] {
		t.Fatalf("expected LED6 OFF when P-MOS gate is floating")
	}

	// 2. 10k pull-up to +5V: open switch => Kesim; closed switch => Vgs ~ -5V, conducting, LED ON
	pPull := buildPMOSHighSideCircuit(true, 0)
	eng := NewEngine()
	resOpen := eng.Step(pPull, map[string]bool{}, 0.001, true, nil)
	stOpen := resOpen.SemiStates["tr_m2"]
	if stOpen.Region != "Kesim" || math.Abs(stOpen.I2) > 1e-6 {
		t.Fatalf("expected pull-up P-MOS open switch in Kesim, got %+v", stOpen)
	}

	resClosed := eng.Step(pPull, map[string]bool{"sw_1": true}, 0.001, true, nil)
	stClosed := resClosed.SemiStates["tr_m2"]
	if stClosed.Region == "Kesim" || math.Abs(stClosed.V1-(-5.0)) > 0.05 || math.Abs(stClosed.I2) < 1e-3 {
		t.Fatalf("expected closed-switch P-MOS conducting with Vgs~-5V, got %+v", stClosed)
	}
	if !resClosed.ComponentStates["led_6"] || resClosed.LedBrightness["led_6"] <= 0 {
		t.Fatalf("expected LED6 lit when P-MOS conducts, state=%v bright=%.3f", resClosed.ComponentStates["led_6"], resClosed.LedBrightness["led_6"])
	}

	// 3. Repeat R9 remove / re-add (with 1.5px T-junction offset) 10x: deterministic Id, never stuck at 0A
	pWithoutR9 := buildPMOSHighSideCircuit(false, 0)
	pWithR9 := buildPMOSHighSideCircuit(true, 1.5)
	inputsClosed := map[string]bool{"sw_1": true}
	var baselineId float64
	for k := 0; k < 10; k++ {
		eng.PruneMissing(pWithoutR9)
		rOff := eng.Step(pWithoutR9, inputsClosed, 0.001, true, nil)
		if !rOff.ComponentStates["led_6"] {
			t.Fatalf("iter %d (without R9): expected LED6 ON", k)
		}
		eng.PruneMissing(pWithR9)
		rOn := eng.Step(pWithR9, inputsClosed, 0.001, true, nil)
		id := rOn.SemiStates["tr_m2"].I2
		if math.Abs(id) < 1e-3 || !rOn.ComponentStates["led_6"] {
			t.Fatalf("iter %d (with R9 1.5px T-junction): stuck/non-conducting Id=%.6f LED=%v", k, id, rOn.ComponentStates["led_6"])
		}
		if k == 0 {
			baselineId = id
		} else if math.Abs(id-baselineId) > 1e-7 {
			t.Fatalf("iter %d: non-deterministic Id=%.9f vs baseline=%.9f", k, id, baselineId)
		}
	}
}

func TestJFETPositiveVgsClampAndRegions(t *testing.T) {
	// N-JFET: Idss = 8mA, Vp = -4V
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_vgg", Type: "dc_source", Label: "VGG", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "src_vdd", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rg", Type: "resistor", Label: "RG", X: 130, Y: 140, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 330.0}, Pins: twoPin("1", "2")},
		{ID: "tr_j1", Type: "jfet_n", Label: "J1", X: 200, Y: 140, Props: map[string]any{"idss": 0.008, "vp": -4.0}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 100, 240),
		gndComp("gnd_3", 220, 200),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 100, Y1: 140, X2: 90, Y2: 140},
		{ID: "w3", X1: 170, Y1: 140, X2: 160, Y2: 140},
	}

	eng := NewEngine()
	resPos := eng.Step(p, map[string]bool{}, 0.001, true, nil)
	stPos := resPos.SemiStates["tr_j1"]
	if math.Abs(stPos.I2) > 0.015 || stPos.V1 > 0.85 {
		t.Fatalf("expected N-JFET gate diode clamp preventing Id explosion (<15mA), got Id=%.4fmA Vgs=%.3fV", stPos.I2*1e3, stPos.V1)
	}

	// Vds = 9V, Vgs = 0V -> Id ~ 8mA and Region == Doyum
	p.Components[0].Props["voltage"] = 0.0
	p.Components[1].Props["voltage"] = 11.64
	resSat := eng.Step(p, map[string]bool{}, 0.001, true, nil)
	stSat := resSat.SemiStates["tr_j1"]
	if stSat.Region != "Doyum" || math.Abs(stSat.I2-0.008) > 0.2e-3 || math.Abs(stSat.V2-9.0) > 0.2 {
		t.Fatalf("expected JFET Doyum at Vds~9V Id~8mA, got %+v", stSat)
	}

	// Ohmic check: Vds = 2V < (0 - (-4)) = 4V
	p.Components[1].Props["voltage"] = 4.0
	resOhm := eng.Step(p, map[string]bool{}, 0.001, true, nil)
	if resOhm.SemiStates["tr_j1"].Region != "Ohmik" {
		t.Fatalf("expected JFET Ohmik at low Vds, got %+v", resOhm.SemiStates["tr_j1"])
	}

	// Cutoff check: Vgs = -5V <= Vp (-4V)
	p.Components[0].Props["voltage"] = -5.0
	resCut := eng.Step(p, map[string]bool{}, 0.001, true, nil)
	if resCut.SemiStates["tr_j1"].Region != "Kesim" || math.Abs(resCut.SemiStates["tr_j1"].I2) > 1e-6 {
		t.Fatalf("expected JFET Kesim at Vgs=-5V, got %+v", resCut.SemiStates["tr_j1"])
	}
}

func TestBJTSaturationLabelNPNAndPNP(t *testing.T) {
	// NPN saturated: Vcc=5V, RB=10k, RC=1k -> Vce < 0.35V => Doyum
	pNpn := models.NewEmptyProject("electronics")
	pNpn.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	pNpn.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 220, Y2: 20},
	}
	resNpn := NewEngine().Step(pNpn, map[string]bool{}, 0.001, true, nil)
	stNpn := resNpn.SemiStates["tr_q1"]
	if stNpn.Region != "Doyum" || math.Abs(stNpn.V2) >= 0.35 {
		t.Fatalf("expected NPN Doyum with |Vce|<0.35V, got %+v", stNpn)
	}

	// PNP saturated (Emitter top at +5V, Collector bottom -> RC -> GND, Base pulled via 10k to GND)
	pPnp := models.NewEmptyProject("electronics")
	pPnp.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemiTopRef("B", "C", "E")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	pPnp.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 100, X2: 220, Y2: 100},
		{ID: "w2", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}
	resPnp := NewEngine().Step(pPnp, map[string]bool{}, 0.001, true, nil)
	stPnp := resPnp.SemiStates["tr_q1"]
	if stPnp.Region != "Doyum" || math.Abs(stPnp.V2) >= 0.35 {
		t.Fatalf("expected PNP Doyum with |Vce|<0.35V, got %+v", stPnp)
	}
}
