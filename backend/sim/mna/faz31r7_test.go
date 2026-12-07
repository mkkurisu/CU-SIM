package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestPWM3950HzAt50msPerSecDutyAndFrequency(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_pwm1", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90,
			Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 3950.0, "dutyCycle": 50.0},
			Pins:  twoPin("+", "-"),
		},
		{
			ID: "res_r1", Type: "resistor", Label: "R1", X: 140, Y: 100, Rotation: 90,
			Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2"),
		},
		gndComp("gnd_1", 40, 160),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	eng := NewEngine()
	watch := map[string]bool{"c:res_r1": true}
	var samples []models.ScopeSample
	// 50 ms/s simulation speed => dt = 500 us per tick. 20 ticks = 10 ms (~39.5 cycles at 3950 Hz).
	for i := 0; i < 20; i++ {
		res := eng.Step(p, map[string]bool{}, 500e-6, true, watch)
		batch := res.ScopeSamples["c:res_r1"]
		if len(batch) == 0 {
			t.Fatalf("tick %d returned no scope samples", i)
		}
		samples = append(samples, batch...)
	}

	freq := EstimateFrequency(samples)
	if math.Abs(freq-3950.0) > 3950.0*0.02 {
		t.Fatalf("expected 3950 Hz +-2%% (3871..4029 Hz), got %.2f Hz", freq)
	}

	// Measure rising-edge crossings and time-weighted duty cycle across complete cycles.
	var rising []int
	for k := 1; k < len(samples); k++ {
		if samples[k-1].V < 2.5 && samples[k].V >= 2.5 {
			rising = append(rising, k)
		}
	}
	if len(rising) < 10 {
		t.Fatalf("expected >= 10 rising PWM edges, got %d", len(rising))
	}
	highDt, totalDt := 0.0, 0.0
	for k := rising[0] + 1; k <= rising[len(rising)-1]; k++ {
		dt := samples[k].T - samples[k-1].T
		if dt <= 0 {
			t.Fatalf("non-monotonic sample T at %d: %v <= %v", k, samples[k].T, samples[k-1].T)
		}
		totalDt += dt
		if 0.5*(samples[k-1].V+samples[k].V) >= 2.5 {
			highDt += dt
		}
	}
	dutyPct := (highDt / totalDt) * 100.0
	if math.Abs(dutyPct-50.0) > 3.0 {
		t.Fatalf("expected 50%% +-3%% duty cycle at 50 ms/s, got %.2f%%", dutyPct)
	}

	// Verify compressed capture mode (> 256 substeps at 1x speed, dt = 10ms) preserves 0V/5V and exact clock.
	engFast := NewEngine()
	var fastSamples []models.ScopeSample
	for i := 0; i < 5; i++ {
		res := engFast.Step(p, map[string]bool{}, 0.01, true, watch)
		fastSamples = append(fastSamples, res.ScopeSamples["c:res_r1"]...)
	}
	hi, lo := 0, 0
	for _, s := range fastSamples {
		if s.V > 4.9 {
			hi++
		} else if s.V < 0.1 {
			lo++
		}
	}
	if hi < 50 || lo < 50 {
		t.Fatalf("expected crisp compressed 0V/5V extremes at 1x speed, got hi=%d lo=%d", hi, lo)
	}
	if math.Abs(fastSamples[len(fastSamples)-1].T-engFast.SimTime()) > 1e-7 {
		t.Fatalf("clock mismatch at end of compressed capture: sample=%v simTime=%v",
			fastSamples[len(fastSamples)-1].T, engFast.SimTime())
	}
}

func TestTJunctionParallelLCSeriesRDWireCurrents(t *testing.T) {
	baseComps := func(r3LeftRelX float64) []models.Component {
		return []models.Component{
			{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 120, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
			{ID: "cap_c3", Type: "capacitor", Label: "C3", X: 140, Y: 40, Props: map[string]any{"capacitance": 10e-6}, Pins: twoPin("1", "2")},
			{ID: "ind_l2", Type: "inductor", Label: "L2", X: 140, Y: 120, Props: map[string]any{"inductance": 0.1}, Pins: twoPin("1", "2")},
			{
				ID: "res_r3", Type: "resistor", Label: "R3", X: 300, Y: 80,
				Props: map[string]any{"ohms": 1000.0},
				Pins: []models.Pin{
					{ID: "p1", Name: "1", RelX: r3LeftRelX, RelY: 0},
					{ID: "p2", Name: "2", RelX: 40, RelY: 0},
				},
			},
			{ID: "dio_d1", Type: "diode", Label: "D1", X: 400, Y: 80, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
			gndComp("gnd_1", 40, 180),
		}
	}

	// Variant 1: Wire-on-wire T-junction (w3 taps midpoint of vertical bus connecting C3 and L2).
	pBusT := models.NewEmptyProject("electronics")
	pBusT.Components = baseComps(-40) // R3 left pin at (260, 80)
	pBusT.Wires = []models.Wire{
		{ID: "w_in_bus", X1: 100, Y1: 40, X2: 100, Y2: 120},
		{ID: "w_src", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w_out_bus", X1: 180, Y1: 40, X2: 180, Y2: 120},
		{ID: "w3", X1: 180, Y1: 80, X2: 260, Y2: 80},
		{ID: "w4", X1: 340, Y1: 80, X2: 360, Y2: 80},
		{ID: "w5", X1: 440, Y1: 80, X2: 440, Y2: 160},
		{ID: "w6", X1: 440, Y1: 160, X2: 40, Y2: 160},
	}

	// Variant 2: 3-wire star T-junction at (180, 80).
	pStarT := models.NewEmptyProject("electronics")
	pStarT.Components = baseComps(-40)
	pStarT.Wires = []models.Wire{
		{ID: "w_in_c", X1: 100, Y1: 40, X2: 100, Y2: 80},
		{ID: "w_in_l", X1: 100, Y1: 120, X2: 100, Y2: 80},
		{ID: "w_src", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w_c", X1: 180, Y1: 40, X2: 180, Y2: 80},
		{ID: "w_l", X1: 180, Y1: 120, X2: 180, Y2: 80},
		{ID: "w3", X1: 180, Y1: 80, X2: 260, Y2: 80},
		{ID: "w4", X1: 340, Y1: 80, X2: 360, Y2: 80},
		{ID: "w5", X1: 440, Y1: 80, X2: 440, Y2: 160},
		{ID: "w6", X1: 440, Y1: 160, X2: 40, Y2: 160},
	}

	// Variant 3: Lead-segment T-junction (w3 terminates at (250, 80) on R3's stretched lead [220..280]).
	pLeadT := models.NewEmptyProject("electronics")
	pLeadT.Components = baseComps(-80) // R3 left pin tip at (220, 80), body edge at (280, 80)
	pLeadT.Wires = []models.Wire{
		{ID: "w_in_bus", X1: 100, Y1: 40, X2: 100, Y2: 120},
		{ID: "w_src", X1: 40, Y1: 80, X2: 100, Y2: 80},
		{ID: "w_out_bus", X1: 180, Y1: 40, X2: 180, Y2: 120},
		{ID: "w3", X1: 180, Y1: 80, X2: 250, Y2: 80},
		{ID: "w4", X1: 340, Y1: 80, X2: 360, Y2: 80},
		{ID: "w5", X1: 440, Y1: 80, X2: 440, Y2: 160},
		{ID: "w6", X1: 440, Y1: 160, X2: 40, Y2: 160},
	}

	for name, proj := range map[string]models.Project{
		"bus_T":  pBusT,
		"star_T": pStarT,
		"lead_T": pLeadT,
	} {
		eng := NewEngine()
		var res StepResult
		for i := 0; i < 6; i++ {
			res = eng.Step(proj, map[string]bool{}, 0.01, true, nil)
		}
		iR3 := res.CompCurrentsRms["res_r3"]
		iW3 := res.WireCurrentsRms["w3"]
		iW4 := res.WireCurrentsRms["w4"]
		iD1 := res.CompCurrentsRms["dio_d1"]
		if iR3 < 0.002 {
			t.Fatalf("%s: expected significant R3 current (>2 mA), got %.6f A", name, iR3)
		}
		if math.Abs(iW3-iR3) > iR3*0.02 {
			t.Fatalf("%s: expected w3 Irms=%.6f A to match R3 Irms=%.6f A", name, iW3, iR3)
		}
		if math.Abs(iW4-iR3) > iR3*0.02 || math.Abs(iD1-iR3) > iR3*0.02 {
			t.Fatalf("%s: expected w4=%.6f A & D1=%.6f A to match R3=%.6f A", name, iW4, iD1, iR3)
		}
		if name == "star_T" {
			kcl := res.WireCurrents["w_c"] + res.WireCurrents["w_l"] - res.WireCurrents["w3"]
			if math.Abs(kcl) > 1e-5 {
				t.Fatalf("star_T KCL mismatch at T-node: I(w_c)+I(w_l)-I(w3) = %.8f A", kcl)
			}
		}
	}
}
