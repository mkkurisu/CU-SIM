package mna

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestFloatingCathodeDiodeStaysZeroAndOff(t *testing.T) {
	// 1. Negative DC (-12V) applied to anode of diode with floating cathode.
	pDC := models.NewEmptyProject("electronics")
	pDC.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": -12.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		gndComp("gnd_1", 40, 160),
	}
	pDC.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
	}
	eng := NewEngine()
	res := eng.Step(pDC, map[string]bool{}, 0.01, true, nil)
	vCathode := res.PinVoltages["dio_d1"][1]
	if math.Abs(vCathode) > 0.01 {
		t.Fatalf("expected floating cathode near 0V, got %.5fV", vCathode)
	}
	if res.ComponentStates["dio_d1"] {
		t.Fatalf("expected diode conducting=false when cathode is floating")
	}
	if math.Abs(res.ComponentCurrents["dio_d1"]) > 1e-9 {
		t.Fatalf("expected zero current on floating cathode diode, got %.9fA", res.ComponentCurrents["dio_d1"])
	}

	// 2. AC source negative half-cycle on anode with floating cathode wire stub.
	pAC := models.NewEmptyProject("electronics")
	pAC.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		gndComp("gnd_1", 40, 160),
	}
	pAC.Wires = []models.Wire{
		{ID: "w_an", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w_stub", X1: 180, Y1: 60, X2: 240, Y2: 60},
	}
	engAC := NewEngine()
	for i := 0; i < 200; i++ {
		r := engAC.Step(pAC, map[string]bool{}, 100e-6, true, nil)
		if r.ComponentStates["dio_d1"] {
			t.Fatalf("floating cathode diode must never conduct at tick %d", i)
		}
		if math.Abs(r.WireVoltages["w_stub"]) > 0.01 {
			t.Fatalf("expected floating cathode stub near 0V, got %.5fV", r.WireVoltages["w_stub"])
		}
	}

	// 3. Live disconnect of previously conducting diode must immediately clear conducting, V, I.
	pLive := models.NewEmptyProject("electronics")
	pLive.Components = []models.Component{
		{ID: "src_v1", Type: "dc_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0}, Pins: twoPin("+", "-")},
		{ID: "dio_d1", Type: "diode", Label: "D1", X: 140, Y: 60, Props: map[string]any{"forwardVoltage": 0.7}, Pins: twoPin("A", "K")},
		{ID: "res_r1", Type: "resistor", Label: "R1", X: 220, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		gndComp("gnd_1", 40, 160),
	}
	pLive.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w2", X1: 180, Y1: 60, X2: 220, Y2: 60},
		{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140},
	}
	engLive := NewEngine()
	rOn := engLive.Step(pLive, map[string]bool{}, 0.01, true, nil)
	if !rOn.ComponentStates["dio_d1"] {
		t.Fatalf("expected connected forward diode to conduct")
	}
	// Disconnect diode completely in live edit.
	pLive.Wires = []models.Wire{{ID: "w3", X1: 40, Y1: 140, X2: 220, Y2: 140}}
	engLive.PruneMissing(pLive)
	rOff := engLive.Step(pLive, map[string]bool{}, 0, true, nil)
	if rOff.ComponentStates["dio_d1"] || rOff.ComponentVoltages["dio_d1"] != 0 || rOff.ComponentCurrents["dio_d1"] != 0 {
		t.Fatalf("expected detached diode cleared (state=false, V=0, I=0), got state=%v V=%.4f I=%.6f",
			rOff.ComponentStates["dio_d1"], rOff.ComponentVoltages["dio_d1"], rOff.ComponentCurrents["dio_d1"])
	}
}

func TestHalfWaveDiodeOffInNegativeHalfCycle(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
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
	posSeen, negSeen := 0, 0
	for i := 0; i < 200; i++ {
		res := eng.Step(p, map[string]bool{}, 100e-6, true, nil)
		s := math.Sin(2.0 * math.Pi * 50.0 * eng.simTime)
		if s > 0.5 {
			posSeen++
			if !res.ComponentStates["dio_d1"] || res.ComponentCurrents["dio_d1"] <= 0.005 {
				t.Fatalf("expected diode conducting in positive half-cycle at t=%.5f, got state=%v I=%.6f",
					eng.simTime, res.ComponentStates["dio_d1"], res.ComponentCurrents["dio_d1"])
			}
		} else if s < -0.1 {
			negSeen++
			if res.ComponentStates["dio_d1"] || res.ComponentCurrents["dio_d1"] > 1e-6 {
				t.Fatalf("expected diode OFF in negative half-cycle at t=%.5f, got state=%v I=%.9f",
					eng.simTime, res.ComponentStates["dio_d1"], res.ComponentCurrents["dio_d1"])
			}
		}
	}
	if posSeen == 0 || negSeen == 0 {
		t.Fatalf("expected both positive and negative half-cycle observations")
	}
}

func TestHighFreq4kHzPWMAdaptiveResolutionAndFrequency(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_pwm1", Type: "pwm_source", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 4000.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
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
	// Default 10 ms/s electronics tick = 100 us per tick over 30 ticks = 3 ms (12 periods at 4 kHz).
	for i := 0; i < 30; i++ {
		res := eng.Step(p, map[string]bool{}, 100e-6, true, watch)
		samples = append(samples, res.ScopeSamples["c:res_r1"]...)
	}
	if len(samples) < 300 {
		t.Fatalf("expected >= 300 adaptive samples across 12 periods of 4 kHz PWM, got %d", len(samples))
	}
	freq := EstimateFrequency(samples)
	if math.Abs(freq-4000.0) > 80.0 {
		t.Fatalf("expected 4 kHz PWM measured within +-2%% (3920..4080 Hz), got %.2f Hz", freq)
	}
	hiCount, loCount, sum := 0, 0, 0.0
	for _, s := range samples {
		sum += s.V
		if s.V > 4.9 {
			hiCount++
		} else if s.V < 0.1 {
			loCount++
		}
	}
	avg := sum / float64(len(samples))
	if hiCount == 0 || loCount == 0 || math.Abs(avg-2.5) > 0.15 {
		t.Fatalf("expected crisp 0V/5V square wave avg ~2.50V, got avg=%.3fV (hi=%d lo=%d)", avg, hiCount, loCount)
	}
}
