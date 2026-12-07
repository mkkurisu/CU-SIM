package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func threePinSemi(a, b, c string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 20, RelY: -40},
		{ID: "p3", Name: c, RelX: 20, RelY: 40},
	}
}

func TestBJTFixedBiasSaturationAndPNP(t *testing.T) {
	// Notlar Şekil 6.5: VCC=12V, RB=240k, RC=2.2k, beta=50 -> Ib~47.08uA, Ic~2.35mA, Vce~6.83V
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 240000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 2200.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 50.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 160, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 220, Y2: 20},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	st := res.SemiStates["tr_q1"]
	if math.Abs(st.I1-47.08e-6) > 2e-6 {
		t.Fatalf("expected Ib ~ 47.08uA, got %.4fuA", st.I1*1e6)
	}
	if math.Abs(st.I2-2.35e-3) > 0.1e-3 {
		t.Fatalf("expected Ic ~ 2.35mA, got %.4fmA", st.I2*1e3)
	}
	if math.Abs(st.V2-6.83) > 0.25 {
		t.Fatalf("expected Vce ~ 6.83V, got %.4fV", st.V2)
	}
	if st.Region != "Aktif" {
		t.Fatalf("expected Aktif region, got %q", st.Region)
	}

	// Saturation check: RB=10k, RC=1k, VCC=5V, beta=100 -> Vce ~ 0.3V, Doyum
	p.Components[0].Props["voltage"] = 5.0
	p.Components[1].Props["ohms"] = 10000.0
	p.Components[2].Props["ohms"] = 1000.0
	p.Components[3].Props["beta"] = 100.0
	resSat := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	stSat := resSat.SemiStates["tr_q1"]
	if stSat.Region != "Doyum" || stSat.V2 < 0.15 || stSat.V2 > 0.45 {
		t.Fatalf("expected Doyum with Vce ~ 0.3V, got region=%q Vce=%.4fV", stSat.Region, stSat.V2)
	}

	// Symmetric PNP test: negative supply -12V on collector rail (via inverted dc_source)
	pPnp := models.NewEmptyProject("electronics")
	pPnp.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VEE", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 160, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 240000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 2200.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_pnp", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 50.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 220, 200),
	}
	pPnp.Wires = p.Wires
	resPnp := NewEngine().Step(pPnp, map[string]bool{}, 0.01, true, nil)
	stPnp := resPnp.SemiStates["tr_q1"]
	if stPnp.Region != "Aktif" || math.Abs(stPnp.V2-(-6.83)) > 0.25 {
		t.Fatalf("expected PNP Aktif with Vce ~ -6.83V, got region=%q Vce=%.4fV", stPnp.Region, stPnp.V2)
	}
}

func TestBJTVoltageDividerBias(t *testing.T) {
	// Notlar Şekil 6.29: VCC=22V, R1=39k, R2=3.9k, RC=10k, RE=1.5k, beta=100 -> Ic~0.84mA, Vce~12.34V
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VCC", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 22.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 39000.0}, Pins: twoPin("1", "2")},
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 3900.0}, Pins: twoPin("1", "2")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 10000.0}, Pins: twoPin("1", "2")},
		{ID: "res_re", Type: "resistor", Label: "RE", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1500.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 140, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 220, Y2: 20},
		{ID: "w3", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}

	res := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	st := res.SemiStates["tr_q1"]
	if math.Abs(st.I2-0.84e-3) > 0.05e-3 {
		t.Fatalf("expected Ic ~ 0.84mA, got %.4fmA", st.I2*1e3)
	}
	if math.Abs(st.V2-12.34) > 0.3 {
		t.Fatalf("expected Vce ~ 12.34V, got %.4fV", st.V2)
	}
	if st.Region != "Aktif" {
		t.Fatalf("expected Aktif region, got %q", st.Region)
	}
}

func TestJFETSelfBiasAndPJFET(t *testing.T) {
	// Notlar s.158: VDD=20V, RD=3.3k, RS=1k, RG=1M, Idss=8mA, Vp=-6V -> Vgs~-2.59V, Id~2.59mA, Vds~8.86V
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 20.0}, Pins: twoPin("+", "-")},
		{ID: "res_rg", Type: "resistor", Label: "RG", X: 140, Y: 180, Rotation: 90, Props: map[string]any{"ohms": 1000000.0}, Pins: twoPin("1", "2")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 3300.0}, Pins: twoPin("1", "2")},
		{ID: "res_rs", Type: "resistor", Label: "RS", X: 220, Y: 220, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_j1", Type: "jfet_n", Label: "J1", X: 200, Y: 140, Props: map[string]any{"idss": 0.008, "vp": -6.0}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 140, 240),
		gndComp("gnd_3", 220, 280),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 140, Y1: 140, X2: 160, Y2: 140},
	}

	res := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	st := res.SemiStates["tr_j1"]
	if math.Abs(st.V1-(-2.59)) > 0.05 {
		t.Fatalf("expected Vgs ~ -2.59V, got %.4fV", st.V1)
	}
	if math.Abs(st.I2-2.59e-3) > 0.05e-3 {
		t.Fatalf("expected Id ~ 2.59mA, got %.4fmA", st.I2*1e3)
	}
	if math.Abs(st.V2-8.86) > 0.2 {
		t.Fatalf("expected Vds ~ 8.86V, got %.4fV", st.V2)
	}
	if st.Region != "Doyum" {
		t.Fatalf("expected Doyum region, got %q", st.Region)
	}

	// Symmetric P-JFET test with VDD = -20V, Vp = +6V
	p.Components[0].Props["voltage"] = -20.0
	p.Components[4].Type = "jfet_p"
	p.Components[4].Props["vp"] = 6.0
	resP := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	stP := resP.SemiStates["tr_j1"]
	if stP.Region != "Doyum" || math.Abs(stP.V1-2.59) > 0.05 || math.Abs(stP.V2-(-8.86)) > 0.2 {
		t.Fatalf("expected symmetric P-JFET Vgs~+2.59V Vds~-8.86V, got %+v", stP)
	}
}

func TestEMOSFETAndDMOSFETAndBodyDiode(t *testing.T) {
	// E-MOSFET: Vt=2.5V, k=0.3mA/V^2, Vgs=6V -> Id=3.675mA, gm=2.1mS
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_vgg", Type: "dc_source", Label: "VGG", X: 100, Y: 180, Rotation: 90, Props: map[string]any{"voltage": 6.0}, Pins: twoPin("+", "-")},
		{ID: "src_vdd", Type: "dc_source", Label: "VDD", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rd", Type: "resistor", Label: "RD", X: 220, Y: 60, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_m1", Type: "mosfet_n", Label: "M1", X: 200, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": false}, Pins: threePinSemi("G", "D", "S")},
		gndComp("gnd_1", 40, 160),
		gndComp("gnd_2", 100, 240),
		gndComp("gnd_3", 220, 200),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 220, Y2: 20},
		{ID: "w2", X1: 100, Y1: 140, X2: 160, Y2: 140},
	}

	res := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	st := res.SemiStates["tr_m1"]
	if math.Abs(st.I2-3.675e-3) > 0.05e-3 {
		t.Fatalf("expected E-MOSFET Id ~ 3.675mA, got %.4fmA", st.I2*1e3)
	}
	if math.Abs(st.Gm-2.1e-3) > 0.05e-3 {
		t.Fatalf("expected E-MOSFET gm ~ 2.1mS, got %.4fmS", st.Gm*1e3)
	}
	if st.Region != "Doyum" {
		t.Fatalf("expected Doyum region, got %q", st.Region)
	}

	// D-MOSFET enhancement regime (Vgs = +1V, Idss = 8mA, Vp = -4V -> Id = 12.5mA)
	p.Components[0].Props["voltage"] = 1.0
	p.Components[2].Props["ohms"] = 200.0
	p.Components[3].Props = map[string]any{"mosfetMode": "depletion", "idss": 0.008, "vp": -4.0}
	resDep := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resDep.SemiStates["tr_m1"].I2-12.5e-3) > 0.2e-3 {
		t.Fatalf("expected D-MOSFET Id ~ 12.5mA at Vgs=+1V, got %.4fmA", resDep.SemiStates["tr_m1"].I2*1e3)
	}

	// Body diode reverse conduction: Vgs=0, VDD=-2V, RD=100 ohm, bodyDiode=true
	p.Components[0].Props["voltage"] = 0.0
	p.Components[1].Props["voltage"] = -2.0
	p.Components[2].Props["ohms"] = 100.0
	p.Components[3].Props = map[string]any{"mosfetMode": "enhancement", "vt": 2.5, "k": 0.0003, "bodyDiode": true}
	resBody := NewEngine().Step(p, map[string]bool{}, 0.01, true, nil)
	if resBody.SemiStates["tr_m1"].I2 >= -0.005 {
		t.Fatalf("expected reverse body diode conduction Id < -5mA, got %.4fmA", resBody.SemiStates["tr_m1"].I2*1e3)
	}
}

func TestNonlinearPWMConvergenceAndStability(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_pwm", Type: "pwm_source", Label: "PWM1", X: 40, Y: 140, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 5000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "src_vcc", Type: "dc_source", Label: "VCC", X: 340, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		{ID: "res_rb", Type: "resistor", Label: "RB", X: 120, Y: 100, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_q1", Type: "bjt_npn", Label: "Q1", X: 200, Y: 100, Props: map[string]any{"beta": 100.0, "vbeOn": 0.7, "vceSat": 0.3}, Pins: threePinSemi("B", "C", "E")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 220, Y: 20, Rotation: 90, Props: map[string]any{"diodeModel": "shockley"}, Pins: twoPin("A", "K")},
		{ID: "res_rc", Type: "resistor", Label: "RC", X: 280, Y: -20, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "tr_m1", Type: "mosfet_n", Label: "M1", X: 400, Y: 220, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.0, "k": 0.005, "bodyDiode": true}, Pins: threePinSemi("G", "D", "S")},
		{ID: "res_rm", Type: "resistor", Label: "RM", X: 420, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 200),
		gndComp("gnd_2", 220, 160),
		gndComp("gnd_3", 340, 160),
		gndComp("gnd_4", 420, 280),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 100, X2: 80, Y2: 100},
		{ID: "w2", X1: 220, Y1: -20, X2: 240, Y2: -20},
		{ID: "w3", X1: 320, Y1: -20, X2: 340, Y2: -20},
		{ID: "w4", X1: 340, Y1: -20, X2: 340, Y2: 60},
		{ID: "w7", X1: 40, Y1: 100, X2: 0, Y2: 100},
		{ID: "w8", X1: 0, Y1: 100, X2: 0, Y2: 220},
		{ID: "w9", X1: 0, Y1: 220, X2: 360, Y2: 220},
		{ID: "w10", X1: 340, Y1: 60, X2: 420, Y2: 60},
		{ID: "w11", X1: 420, Y1: 140, X2: 420, Y2: 180},
	}

	eng := NewEngine()
	for i := 0; i < 40; i++ {
		res := eng.Step(p, map[string]bool{}, 100e-6, true, nil)
		if res.ShortCircuit != nil && res.ShortCircuit.Active {
			t.Fatalf("unexpected short circuit at step %d: %s", i, res.ShortCircuit.Message)
		}
		for _, id := range []string{"tr_q1", "tr_m1", "dio_d1"} {
			v := res.ComponentVoltages[id]
			cur := res.ComponentCurrents[id]
			if math.IsNaN(v) || math.IsInf(v, 0) || math.IsNaN(cur) || math.IsInf(cur, 0) {
				t.Fatalf("NaN/Inf detected on %s at step %d: V=%.4f I=%.6f", id, i, v, cur)
			}
		}
	}
}
