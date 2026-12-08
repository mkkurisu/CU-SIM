package sim

import (
	"math"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func buildFaz31r6Circuit() models.Project {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_v1", Type: "ac_source", Domain: "electronics", Label: "V1",
			X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 10.0, "freq": 50.0},
			Pins: twoPin("+", "-"),
		},
		{
			ID: "res_r1", Type: "resistor", Domain: "electronics", Label: "R1",
			X: 140, Y: 100, Rotation: 90, Props: map[string]any{"ohms": 1000.0},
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
	return p
}

func TestSingleMonotonicClockAcrossSpeedsShortsAndReset(t *testing.T) {
	p := buildFaz31r6Circuit()
	c := NewController(nil)
	c.SetProject(p)
	c.SetScopeWatch(true, []string{"c:res_r1", "w:w1"})

	lastT := -1.0
	for i := 0; i < 10; i++ {
		if i == 3 {
			c.SetSpeed(1.0)
		} else if i == 6 {
			c.SetSpeed(0.001)
		}
		snap := c.Step()
		if snap.SimTime <= lastT {
			t.Fatalf("expected strictly increasing SimTime at step %d: prev=%v cur=%v", i, lastT, snap.SimTime)
		}
		lastT = snap.SimTime
		samples := snap.ScopeData["c:res_r1"]
		if len(samples.T) == 0 {
			t.Fatalf("expected scope samples at step %d", i)
		}
		if len(samples.T) > maxScopePacketPoints {
			t.Fatalf("expected compressed scope packet <= %d points, got %d", maxScopePacketPoints, len(samples.T))
		}
		prevS := -1.0
		for _, s := range samples.T {
			if s <= prevS {
				t.Fatalf("non-monotonic sample T: prev=%v cur=%v", prevS, s)
			}
			prevS = s
		}
		if math.Abs(samples.T[len(samples.T)-1]-snap.SimTime) > 1e-7 {
			t.Fatalf("clock mismatch: scope=%v vs SimTime=%v", samples.T[len(samples.T)-1], snap.SimTime)
		}
	}

	// Inject direct voltage-source short circuit and verify clock does not jump/diverge.
	pShort := buildFaz31r6Circuit()
	pShort.Wires = append(pShort.Wires, models.Wire{ID: "w_short", X1: 40, Y1: 60, X2: 40, Y2: 140})
	c.SetProject(pShort)
	shortSnap := c.Step()
	if shortSnap.ShortCircuit == nil || !shortSnap.ShortCircuit.Active {
		t.Fatalf("expected active short circuit fault")
	}
	if math.Abs(c.mna.SimTime()-lastT) > 1e-7 {
		t.Fatalf("expected MNA clock preserved on short circuit (%v vs %v)", c.mna.SimTime(), lastT)
	}

	// Remove short circuit and resume: clock must continue monotonically from lastT.
	c.SetProject(p)
	resumeSnap := c.Step()
	if resumeSnap.SimTime <= lastT {
		t.Fatalf("expected monotonic continuation after short recovery: prev=%v cur=%v", lastT, resumeSnap.SimTime)
	}
	rSamples := resumeSnap.ScopeData["c:res_r1"]
	if len(rSamples.T) == 0 || math.Abs(rSamples.T[len(rSamples.T)-1]-resumeSnap.SimTime) > 1e-7 {
		t.Fatalf("expected synced scope clock after recovery")
	}

	resetSnap := c.Reset()
	if resetSnap.SimTime != 0 || c.mna.SimTime() != 0 {
		t.Fatalf("expected both clocks reset to 0, got snap=%v mna=%v", resetSnap.SimTime, c.mna.SimTime())
	}
}

func TestPreRollBufferCollectsPrunesAndResets(t *testing.T) {
	p := buildFaz31r6Circuit()
	c := NewController(nil)
	c.SetProject(p)
	// Scope is explicitly disabled (closed).
	c.SetScopeWatch(false, nil)
	c.SetSpeed(1.0) // 10ms per Step()

	for i := 0; i < 250; i++ { // 2.5s total -> exceeds 2.0s pre-roll window
		snap := c.Step()
		if len(snap.ScopeData) != 0 {
			t.Fatalf("expected no live ScopeData when scope disabled")
		}
	}

	pre := c.GetScopePreRoll([]string{"c:res_r1", "w:w1"})
	for _, k := range []string{"c:res_r1", "w:w1"} {
		arr := pre[k]
		if len(arr.T) < 512 || len(arr.T) > 1024 {
			t.Fatalf("expected pre-roll [%s] in 512..1024 samples, got %d", k, len(arr.T))
		}
		if arr.T[len(arr.T)-1]-arr.T[0] > 2.05 {
			t.Fatalf("expected <= 2.0s pre-roll window, got %.4fs", arr.T[len(arr.T)-1]-arr.T[0])
		}
		for i := 1; i < len(arr.T); i++ {
			if arr.T[i] <= arr.T[i-1] {
				t.Fatalf("non-monotonic pre-roll timestamp at %d: %v <= %v", i, arr.T[i], arr.T[i-1])
			}
		}
	}

	// Prune missing component when project changes.
	pTrim := buildFaz31r6Circuit()
	pTrim.Components = []models.Component{pTrim.Components[0], pTrim.Components[2]}
	pTrim.Wires = []models.Wire{pTrim.Wires[1]}
	c.SetProject(pTrim)
	preTrim := c.GetScopePreRoll([]string{"c:res_r1", "w:w1", "w:w2"})
	if len(preTrim["c:res_r1"].T) != 0 || len(preTrim["w:w1"].T) != 0 {
		t.Fatalf("expected pruned component/wire removed from pre-roll")
	}
	if len(preTrim["w:w2"].T) == 0 {
		t.Fatalf("expected surviving wire w2 retained in pre-roll")
	}

	c.Reset()
	if len(c.GetScopePreRoll([]string{"w:w2"})) != 0 {
		t.Fatalf("expected pre-roll cleared on Reset")
	}
}

func TestSnapshotSeqStrictlyMonotonic(t *testing.T) {
	c := NewController(nil)
	c.SetProject(buildFaz31r6Circuit())

	s1 := c.Step()
	s2 := c.UpdateComponentProp("res_r1", "ohms", 2000.0)
	s3 := c.Pause()
	s4 := c.Reset()
	seqs := []uint64{s1.Seq, s2.Seq, s3.Seq, s4.Seq}
	for i := 1; i < len(seqs); i++ {
		if seqs[i] <= seqs[i-1] {
			t.Fatalf("expected strictly increasing snapshot Seq, got %v", seqs)
		}
	}
}
