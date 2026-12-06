package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func twoPin(a, b string) []models.Pin {
	return []models.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 40, RelY: 0},
	}
}

func gndComp(id string, x, y float64) models.Component {
	return models.Component{
		ID: id, Type: "gnd", Domain: "electronics", Label: "GND", X: x, Y: y,
		Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
	}
}

func TestMNADCVoltageDivider(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	// Loop: src_v1(0,100) [pin0(-40,100), pin1(+40,100)]
	// Wait: let's connect pin0(+)=(0,100) -> ammeter(80,100) -> res_r1(200,100) -> res_r2(320,100) -> gnd(360,120) -> src pin1
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0}, Pins: twoPin("+", "-")},
		// rot=90: pin0(+)=(40,60), pin1(-)=(40,140)
		{ID: "meas_a1", Type: "ammeter", Label: "A1", X: 100, Y: 60, Props: map[string]any{}, Pins: twoPin("1", "2")},
		// pin0=(60,60), pin1=(140,60)
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 200, Y: 60, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		// pin0=(160,60), pin1=(240,60)
		{ID: "res_r2", Type: "resistor", Label: "R2", X: 240, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 2000.0}, Pins: twoPin("1", "2")},
		// rot=90: pin0=(240,60), pin1=(240,140)
		{ID: "meas_v1", Type: "voltmeter", Label: "V1", X: 320, Y: 100, Rotation: 90, Props: map[string]any{}, Pins: twoPin("+", "-")},
		// rot=90: pin0=(320,60), pin1=(320,140)
		gndComp("gnd_1", 40, 160), // pin=(40,140)
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 60, Y2: 60},
		{ID: "w2", X1: 140, Y1: 60, X2: 160, Y2: 60},
		{ID: "w3", X1: 240, Y1: 60, X2: 320, Y2: 60},
		{ID: "w4", X1: 40, Y1: 140, X2: 240, Y2: 140},
		{ID: "w5", X1: 240, Y1: 140, X2: 320, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	if res.ShortCircuit != nil && res.ShortCircuit.Active {
		t.Fatalf("unexpected short circuit: %+v", res.ShortCircuit)
	}
	if res.Warning != "" {
		t.Fatalf("expected no warning when GND is present, got %q", res.Warning)
	}
	vR2 := res.ComponentVoltages["res_r2"]
	if math.Abs(vR2-8.0) > 0.02 {
		t.Fatalf("expected R2 voltage ~8.00V, got %.4fV", vR2)
	}
	vMeter := res.MeterValues["meas_v1"]
	if math.Abs(vMeter-8.0) > 0.02 {
		t.Fatalf("expected voltmeter reading ~8.00V, got %.4fV", vMeter)
	}
	aMeter := res.MeterValues["meas_a1"]
	if math.Abs(aMeter-0.004) > 0.0001 {
		t.Fatalf("expected ammeter reading ~0.004A, got %.6fA", aMeter)
	}
	if math.Abs(res.WireCurrents["w1"]-0.004) > 0.0001 {
		t.Fatalf("expected wire w1 current ~0.004A, got %.6fA", res.WireCurrents["w1"])
	}
	if eng.FactorCount != 1 || eng.CacheHits == 0 {
		t.Fatalf("expected LU matrix cached after 1st substep (FactorCount=1, CacheHits>0), got FactorCount=%d CacheHits=%d",
			eng.FactorCount, eng.CacheHits)
	}
}

func TestMNARCChargingCurve(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 60, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "cap_c1", Type: "capacitor", Label: "C1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"capacitance": 100e-6}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}

	eng := NewEngine()
	var res StepResult
	// tau = R * C = 1000 * 100uF = 0.1s -> step 10 ticks of 0.01s = 0.1s
	for i := 0; i < 10; i++ {
		res = eng.Step(p, map[string]bool{}, 0.01, true, nil)
	}
	vc := res.ComponentVoltages["cap_c1"]
	if vc < 6.25 || vc > 6.40 {
		t.Fatalf("expected capacitor voltage at t=tau (~6.32V), got %.4fV", vc)
	}
}

func TestMNAACSineSourceRMSAndPeriod(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 10.0, "frequency": 50.0, "phaseAngle": 0.0}, Pins: twoPin("+", "-")},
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
	var res StepResult
	for i := 0; i < 4; i++ {
		res = eng.Step(p, map[string]bool{}, 0.01, true, watch)
		samples = append(samples, res.ScopeSamples["c:res_r1"]...)
	}

	if math.Abs(res.CompVoltagesRms["res_r1"]-10.0) > 0.2 {
		t.Fatalf("expected R1 Vrms ~10.0V, got %.4fV", res.CompVoltagesRms["res_r1"])
	}
	if math.Abs(res.CompCurrentsRms["res_r1"]-0.010) > 0.0003 {
		t.Fatalf("expected R1 Irms ~0.010A, got %.6fA", res.CompCurrentsRms["res_r1"])
	}

	var crossings []float64
	for i := 1; i < len(samples); i++ {
		if samples[i-1].V < 0 && samples[i].V >= 0 {
			frac := -samples[i-1].V / (samples[i].V - samples[i-1].V)
			crossings = append(crossings, samples[i-1].T+frac*(samples[i].T-samples[i-1].T))
		}
	}
	if len(crossings) < 2 {
		t.Fatalf("expected at least 2 rising zero crossings in 40ms of 50Hz AC, got %d", len(crossings))
	}
	period := crossings[1] - crossings[0]
	if math.Abs(period-0.020) > 0.001 {
		t.Fatalf("expected 50Hz period ~0.020s, got %.6fs", period)
	}
}

func TestMNAHalfWaveRectifier(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 10.0, "frequency": 50.0, "phaseAngle": 0.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}

	eng := NewEngine()
	watch := map[string]bool{"c:res_r1": true}
	var samples []models.ScopeSample
	for i := 0; i < 4; i++ {
		res := eng.Step(p, map[string]bool{}, 0.01, true, watch)
		samples = append(samples, res.ScopeSamples["c:res_r1"]...)
	}

	maxV := 0.0
	negChecked := 0
	for _, s := range samples {
		if s.V > maxV {
			maxV = s.V
		}
		if math.Sin(2.0*math.Pi*50.0*s.T) < -0.1 {
			negChecked++
			if s.I > 1e-5 || s.V > 0.01 {
				t.Fatalf("expected diode reverse cutoff at t=%.5f, got V=%.5f I=%.7f", s.T, s.V, s.I)
			}
		}
	}
	if maxV < 12.5 || maxV > 13.8 {
		t.Fatalf("expected positive half-wave peak ~13.4V, got %.3fV", maxV)
	}
	if negChecked == 0 {
		t.Fatalf("expected negative half-cycle samples to verify cutoff")
	}
}

func TestMNAMissingGNDFallbackWarning(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 9.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	eng := NewEngine()
	res := eng.Step(p, map[string]bool{}, 0.01, true, nil)
	if res.ShortCircuit != nil && res.ShortCircuit.Active {
		t.Fatalf("unexpected short circuit without GND: %+v", res.ShortCircuit)
	}
	if res.Warning != "" {
		t.Fatalf("expected silent GND fallback without warning banner, got %q", res.Warning)
	}
	if math.Abs(res.ComponentVoltages["res_r1"]-9.0) > 0.02 {
		t.Fatalf("expected 9.0V across R1 using fallback reference, got %.4fV", res.ComponentVoltages["res_r1"])
	}
}
