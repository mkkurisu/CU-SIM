package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestSourceCurrentDirectionDCSource(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	eng := NewEngine()
	watch := map[string]bool{"c:src_v1": true, "c:res_r1": true}
	res := eng.Step(p, map[string]bool{}, 100e-6, true, watch)

	if math.Abs(res.ComponentCurrents["src_v1"]-0.01) > 1e-5 {
		t.Fatalf("expected generator default src_v1 I=+0.01A, got %.6fA", res.ComponentCurrents["src_v1"])
	}
	if math.Abs(res.ComponentPowers["src_v1"]-0.10) > 1e-4 {
		t.Fatalf("expected generator default src_v1 P=+0.10W, got %.6fW", res.ComponentPowers["src_v1"])
	}
	if math.Abs(res.WireCurrents["w1"]-0.01) > 1e-5 {
		t.Fatalf("expected wire w1 I=+0.01A, got %.6fA", res.WireCurrents["w1"])
	}
	sSrc := res.ScopeSamples["c:src_v1"]
	if len(sSrc) == 0 || math.Abs(sSrc[len(sSrc)-1].I-0.01) > 1e-5 {
		t.Fatalf("expected scope src_v1 sample I=+0.01A, got %+v", sSrc)
	}

	eng.SetSourceCurrentPassive(true)
	resP := eng.Step(p, map[string]bool{}, 100e-6, true, watch)
	if math.Abs(resP.ComponentCurrents["src_v1"]+0.01) > 1e-5 {
		t.Fatalf("expected SPICE passive src_v1 I=-0.01A, got %.6fA", resP.ComponentCurrents["src_v1"])
	}
	if math.Abs(resP.ComponentPowers["src_v1"]+0.10) > 1e-4 {
		t.Fatalf("expected SPICE passive src_v1 P=-0.10W, got %.6fW", resP.ComponentPowers["src_v1"])
	}
	if math.Abs(resP.WireCurrents["w1"]-0.01) > 1e-5 {
		t.Fatalf("expected wire w1 I invariant at +0.01A in passive mode, got %.6fA", resP.WireCurrents["w1"])
	}
	sSrcP := resP.ScopeSamples["c:src_v1"]
	if len(sSrcP) == 0 || math.Abs(sSrcP[len(sSrcP)-1].I+0.01) > 1e-5 {
		t.Fatalf("expected passive scope src_v1 sample I=-0.01A, got %+v", sSrcP)
	}
}

func TestSourceCurrentDirectionACSeriesRL(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 60, Props: map[string]any{"ohms": 100.0}, Pins: twoPin("1", "2")},
		{ID: "ind_l1", Type: "inductor", Label: "L1", X: 260, Y: 100, Rotation: 90, Props: map[string]any{"inductance": 0.1}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 260, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 260, Y2: 140},
	}

	watch := map[string]bool{"c:src_v1": true, "c:res_r1": true, "c:ind_l1": true}
	eng := NewEngine()
	var sSrc, sR, sL []models.ScopeSample
	for i := 0; i < 4; i++ {
		res := eng.Step(p, map[string]bool{}, 0.01, true, watch)
		sSrc = append(sSrc, res.ScopeSamples["c:src_v1"]...)
		sR = append(sR, res.ScopeSamples["c:res_r1"]...)
		sL = append(sL, res.ScopeSamples["c:ind_l1"]...)
	}
	if len(sSrc) < 10 || len(sSrc) != len(sR) || len(sSrc) != len(sL) {
		t.Fatalf("unexpected sample lengths src=%d R=%d L=%d", len(sSrc), len(sR), len(sL))
	}
	for k := range sSrc {
		if math.Abs(sSrc[k].I-sR[k].I) > 1e-5 || math.Abs(sSrc[k].I-sL[k].I) > 1e-5 {
			t.Fatalf("sample %d sign/value mismatch: src=%.6f R=%.6f L=%.6f", k, sSrc[k].I, sR[k].I, sL[k].I)
		}
	}

	eng.SetSourceCurrentPassive(true)
	resP := eng.Step(p, map[string]bool{}, 100e-6, true, watch)
	pSrc := resP.ScopeSamples["c:src_v1"]
	pR := resP.ScopeSamples["c:res_r1"]
	for k := range pSrc {
		if math.Abs(pSrc[k].I+pR[k].I) > 1e-5 {
			t.Fatalf("passive sample %d expected src=-R, got src=%.6f R=%.6f", k, pSrc[k].I, pR[k].I)
		}
	}
}

func TestSourceCurrentDirectionPWMAndDCCurrentSource(t *testing.T) {
	pPWM := models.NewEmptyProject("electronics")
	pPWM.Components = []models.Component{
		{ID: "src_pwm1", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 100.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pPWM.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	engPWM := NewEngine()
	resPWM := engPWM.Step(pPWM, map[string]bool{}, 0.002, true, nil)
	if math.Abs(resPWM.ComponentCurrents["src_pwm1"]-0.005) > 1e-5 ||
		math.Abs(resPWM.ComponentCurrents["src_pwm1"]-resPWM.ComponentCurrents["res_r1"]) > 1e-6 {
		t.Fatalf("expected PWM HIGH I=+5mA matching R1, got pwm=%.6f R=%.6f",
			resPWM.ComponentCurrents["src_pwm1"], resPWM.ComponentCurrents["res_r1"])
	}
	engPWM.SetSourceCurrentPassive(true)
	resPWMP := engPWM.Step(pPWM, map[string]bool{}, 0.0005, true, nil)
	if math.Abs(resPWMP.ComponentCurrents["src_pwm1"]+0.005) > 1e-5 {
		t.Fatalf("expected passive PWM HIGH I=-5mA, got %.6f", resPWMP.ComponentCurrents["src_pwm1"])
	}

	pI := models.NewEmptyProject("electronics")
	pI.Components = []models.Component{
		{ID: "src_i1", Type: "dc_current_source", Label: "I1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"current": 0.01}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pI.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	engI := NewEngine()
	resI := engI.Step(pI, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resI.ComponentCurrents["src_i1"]-0.01) > 1e-5 ||
		math.Abs(resI.ComponentCurrents["res_r1"]-0.01) > 1e-5 {
		t.Fatalf("expected generator dc_current_source I=+10mA matching R1, got src=%.6f R=%.6f",
			resI.ComponentCurrents["src_i1"], resI.ComponentCurrents["res_r1"])
	}
	engI.SetSourceCurrentPassive(true)
	resIP := engI.Step(pI, map[string]bool{}, 0.01, true, nil)
	if math.Abs(resIP.ComponentCurrents["src_i1"]+0.01) > 1e-5 {
		t.Fatalf("expected passive dc_current_source I=-10mA, got %.6f", resIP.ComponentCurrents["src_i1"])
	}
}
