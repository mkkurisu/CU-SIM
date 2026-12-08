package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna"
)

func TestElectronicsDefaultTimeScaleAndPrecision(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_v1", Type: "dc_source", Domain: "electronics", Label: "V1",
			X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 5.0},
			Pins: twoPin("+", "-"),
		},
		{
			ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1",
			X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 100000.0},
			Pins: twoPin("1", "2"),
		},
		{
			ID: "gnd_1", Type: "gnd", Domain: "electronics", Label: "GND",
			X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	c := NewController(nil)
	snap := c.SetProject(p)
	if math.Abs(snap.Speed-0.01) > 1e-6 {
		t.Fatalf("expected electronics default speed 0.01 (10 ms/s), got %v", snap.Speed)
	}

	snap = c.Step()
	if math.Abs(snap.SimTime-0.0001) > 1e-7 {
		t.Fatalf("expected Step() at 10ms/s to advance 0.0001s, got %v", snap.SimTime)
	}
	if math.Abs(snap.WireCurrents["w1"]-5e-5) > 1e-7 {
		t.Fatalf("expected sub-mA current 5e-5A preserved, got %v", snap.WireCurrents["w1"])
	}

	for _, preset := range []float64{0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 1.0} {
		s := c.SetSpeed(preset)
		if math.Abs(s.Speed-preset) > 1e-6 {
			t.Fatalf("expected electronics preset %v, got %v", preset, s.Speed)
		}
	}

	cEm := NewController(nil)
	cEm.SetProject(models.NewEmptyProject("electromechanical"))
	if s := cEm.SetSpeed(2.0); s.Speed != 2.0 {
		t.Fatalf("expected electromechanical 2x speed, got %v", s.Speed)
	}
	if s := cEm.SetSpeed(0.01); s.Speed != 0.1 {
		t.Fatalf("expected electromechanical min speed 0.1x, got %v", s.Speed)
	}
}

func runBatchedScopeTicks(t *testing.T, c *Controller, ticks int, dt float64, batchEvery int) (map[string][]models.ScopeSample, models.TickSnapshot) {
	t.Helper()
	collected := make(map[string][]models.ScopeSample)
	var lastSnap models.TickSnapshot
	for i := 0; i < ticks; i++ {
		c.withMu(func() {
			c.status = models.SimRunning
			c.advanceTickLocked(dt)
		})
		if (i+1)%batchEvery == 0 || i == ticks-1 {
			var snap models.TickSnapshot
			c.withMu(func() {
				snap = c.snapshotWithScopeLocked()
			})
			lastSnap = snap
			for k, ser := range snap.ScopeData {
				if len(ser.T) != len(ser.V) || len(ser.T) != len(ser.I) {
					t.Fatalf("%s mismatched series lengths: t=%d v=%d i=%d", k, len(ser.T), len(ser.V), len(ser.I))
				}
				arr := collected[k]
				for idx := range ser.T {
					if len(arr) > 0 && ser.T[idx] <= arr[len(arr)-1].T {
						t.Fatalf("%s non-monotonic T: prev=%v cur=%v (idx=%d)", k, arr[len(arr)-1].T, ser.T[idx], idx)
					}
					arr = append(arr, models.ScopeSample{T: ser.T[idx], V: ser.V[idx], I: ser.I[idx]})
				}
				collected[k] = arr
			}
		}
	}
	return collected, lastSnap
}

func scopeStats(samples []models.ScopeSample) (vpp, vrms float64) {
	if len(samples) == 0 {
		return 0, 0
	}
	minV, maxV := samples[0].V, samples[0].V
	sumSq := 0.0
	for _, s := range samples {
		if s.V < minV {
			minV = s.V
		}
		if s.V > maxV {
			maxV = s.V
		}
		sumSq += s.V * s.V
	}
	return maxV - minV, math.Sqrt(sumSq / float64(len(samples)))
}

func TestControllerScope50HzRCSeries100ms(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_v1", Type: "ac_source", Domain: "electronics", Label: "V1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1", X: 140, Y: 60, Rotation: 0, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "gnd_1", Type: "gnd", Domain: "electronics", Label: "GND", X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}}},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 100, Y2: 60},
		{ID: "w3", X1: 180, Y1: 60, X2: 260, Y2: 60},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetScopeWatch(true, []string{"c:res_r1", "c:cap_c1", "w:w3"})
	for i := 0; i < 200; i++ {
		c.Step()
	}
	if pre := c.GetScopePreRoll([]string{"w:w3"}); len(pre["w:w3"].T) == 0 {
		t.Fatalf("expected non-empty preRoll on floating w3 before wiring C1")
	}

	// Attach C1 to w3: stale floating pre-roll on w3 must invalidate!
	p.Components = append(p.Components,
		models.Component{ID: "cap_c1", Type: "capacitor", Domain: "electronics", Label: "C1", X: 260, Y: 100, Rotation: 90, Props: map[string]any{"capacitance": 100e-6}, Pins: twoPin("1", "2")},
		models.Component{ID: "gnd_2", Type: "gnd", Domain: "electronics", Label: "GND2", X: 260, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}}},
	)
	c.SetProject(p)
	if preAfter := c.GetScopePreRoll([]string{"w:w3"}); len(preAfter["w:w3"].T) != 0 {
		t.Fatalf("expected stale preRoll on w3 cleared when C1 attached, got %d samples", len(preAfter["w:w3"].T))
	}

	c.Reset()
	samples, lastSnap := runBatchedScopeTicks(t, c, 1000, baseDt*0.01, 20)
	if math.Abs(lastSnap.SimTime-0.100) > 0.002 {
		t.Fatalf("expected SimTime 0.100±0.002s, got %v", lastSnap.SimTime)
	}
	r1 := samples["c:res_r1"]
	if len(r1) < 200 {
		t.Fatalf("expected >=200 R1 samples, got %d", len(r1))
	}
	span := r1[len(r1)-1].T - r1[0].T
	if span < 0.095 || math.Abs(r1[len(r1)-1].T-lastSnap.SimTime) > 1e-4 {
		t.Fatalf("unexpected R1 span=%v lastT=%v vs SimTime=%v", span, r1[len(r1)-1].T, lastSnap.SimTime)
	}
	r1Vpp, _ := scopeStats(r1)
	if r1Vpp <= 30.0 {
		t.Fatalf("expected R1 Vpp > 30V, got %v", r1Vpp)
	}
	if freq := mna.EstimateFrequency(r1); math.Abs(freq-50.0) > 1.5 {
		t.Fatalf("expected R1 frequency 50±1.5Hz, got %v", freq)
	}
	for _, key := range []string{"c:cap_c1", "w:w3"} {
		_, vrms := scopeStats(samples[key])
		if vrms < 0.35 || vrms > 0.55 {
			t.Fatalf("expected %s Vrms in [0.35, 0.55]V, got %v", key, vrms)
		}
	}
}

func TestControllerScope100HzPWM50ms(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_pwm1", Type: "pwm_source", Domain: "electronics", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 100.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "gnd_1", Type: "gnd", Domain: "electronics", Label: "GND", X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}}},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w2", X1: 40, Y1: 140, X2: 140, Y2: 140},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetScopeWatch(true, []string{"c:res_r1", "w:w1"})
	samples, lastSnap := runBatchedScopeTicks(t, c, 500, baseDt*0.01, 20)
	if math.Abs(lastSnap.SimTime-0.050) > 0.001 {
		t.Fatalf("expected SimTime 0.050±0.001s, got %v", lastSnap.SimTime)
	}
	for _, key := range []string{"c:res_r1", "w:w1"} {
		vpp, _ := scopeStats(samples[key])
		if math.Abs(vpp-5.0) > 0.1 {
			t.Fatalf("expected %s Vpp ≈ 5.0V, got %v", key, vpp)
		}
		if f := mna.EstimateFrequency(samples[key]); math.Abs(f-100.0) > 2.0 {
			t.Fatalf("expected %s freq 100±2Hz, got %v", key, f)
		}
		if duty := mna.EstimateDutyCycle(samples[key]); math.Abs(duty-50.0) > 2.0 {
			t.Fatalf("expected %s duty 50±2%%, got %v", key, duty)
		}
	}
}

func TestControllerScopeConcurrent3950HzPWMAnd50HzAC40ms(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{ID: "src_pwm", Type: "pwm_source", Domain: "electronics", Label: "PWM1", X: 40, Y: 100, Rotation: 90, Props: map[string]any{"vHigh": 5.0, "vLow": 0.0, "frequency": 3950.0, "dutyCycle": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_rp", Type: "resistor", Domain: "electronics", Label: "Rp", X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "gnd_p", Type: "gnd", Domain: "electronics", Label: "GNDp", X: 40, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}}},
		{ID: "src_v1", Type: "ac_source", Domain: "electronics", Label: "V1", X: 300, Y: 100, Rotation: 90, Props: map[string]any{"voltageRms": 12.0, "frequency": 50.0}, Pins: twoPin("+", "-")},
		{ID: "res_ra", Type: "resistor", Domain: "electronics", Label: "Ra", X: 400, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0}, Pins: twoPin("1", "2")},
		{ID: "gnd_a", Type: "gnd", Domain: "electronics", Label: "GNDa", X: 300, Y: 160, Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}}},
	}
	p.Wires = []models.Wire{
		{ID: "w_p1", X1: 40, Y1: 60, X2: 140, Y2: 60},
		{ID: "w_p2", X1: 40, Y1: 140, X2: 140, Y2: 140},
		{ID: "w_ac", X1: 300, Y1: 60, X2: 400, Y2: 60},
		{ID: "w_ac2", X1: 300, Y1: 140, X2: 400, Y2: 140},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetScopeWatch(true, []string{"comp:res_rp", "c:res_ra", "wire:w_ac"})
	samples, lastSnap := runBatchedScopeTicks(t, c, 400, baseDt*0.01, 20)
	if math.Abs(lastSnap.SimTime-0.040) > 0.001 {
		t.Fatalf("expected 40ms SimTime without high-freq truncation, got %v", lastSnap.SimTime)
	}
	rpVpp, _ := scopeStats(samples["comp:res_rp"])
	if math.Abs(rpVpp-5.0) > 0.15 {
		t.Fatalf("expected 3950Hz PWM Vpp ≈ 5V, got %v", rpVpp)
	}
	if fp := mna.EstimateFrequency(samples["comp:res_rp"]); math.Abs(fp-3950.0) > 80.0 {
		t.Fatalf("expected PWM freq 3950Hz ±2%%, got %v", fp)
	}
	for _, key := range []string{"c:res_ra", "wire:w_ac"} {
		vpp, _ := scopeStats(samples[key])
		if vpp <= 30.0 {
			t.Fatalf("expected 50Hz AC %s Vpp > 30V (not slowed down!), got %v", key, vpp)
		}
		if fa := mna.EstimateFrequency(samples[key]); math.Abs(fa-50.0) > 1.5 {
			t.Fatalf("expected 50Hz AC %s freq 50±1.5Hz, got %v", key, fa)
		}
	}

	// Verify maxSubsteps = 1000 cap at 1x speed (dt = 10ms) never truncates SimTime or slows 50Hz AC.
	c.Reset()
	c.SetSpeed(1.0)
	samples1x, snap1x := runBatchedScopeTicks(t, c, 4, baseDt, 1)
	if math.Abs(snap1x.SimTime-0.040) > 0.001 {
		t.Fatalf("expected 1x speed 4 ticks SimTime 0.040±0.001s, got %v", snap1x.SimTime)
	}
	ra1xVpp, _ := scopeStats(samples1x["c:res_ra"])
	if ra1xVpp <= 30.0 {
		t.Fatalf("expected 1x speed 50Hz AC Vpp > 30V, got %v", ra1xVpp)
	}
	if fa1x := mna.EstimateFrequency(samples1x["c:res_ra"]); math.Abs(fa1x-50.0) > 1.5 {
		t.Fatalf("expected 1x speed 50Hz AC freq 50±1.5Hz, got %v", fa1x)
	}
}
