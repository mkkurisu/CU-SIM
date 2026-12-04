package sim

import (
	"sync"
	"testing"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestTabManagerOptimizationOnPausesPreviousTab(t *testing.T) {
	tm := NewTabManager(nil)
	defer tm.StopAll()

	if !tm.IsLowSystemOptimization() {
		t.Fatalf("expected lowSystemOptimization to default to true")
	}

	c1 := tm.OpenTab("tab1", models.NewEmptyProject("electromechanical"))
	c1.Start()
	time.Sleep(40 * time.Millisecond)

	c2 := tm.OpenTab("tab2", models.NewEmptyProject("electromechanical"))
	c2.Start()

	if st := c1.Status(); st != models.SimPaused {
		t.Fatalf("expected tab1 to pause on switch when optimization is ON, got %s", st)
	}
	snap1Before := c1.Snapshot()
	time.Sleep(50 * time.Millisecond)
	snap1After := c1.Snapshot()
	if snap1After.Tick != snap1Before.Tick {
		t.Fatalf("expected paused tab1 tick to stay frozen (%d vs %d)", snap1Before.Tick, snap1After.Tick)
	}
	if st := c2.Status(); st != models.SimRunning {
		t.Fatalf("expected tab2 to remain running, got %s", st)
	}
}

func TestTabManagerOptimizationOffRunsConcurrentlyAndEmitsOnlyActive(t *testing.T) {
	var mu sync.Mutex
	var emitted []models.TickSnapshot
	tm := NewTabManager(func(event string, data any) {
		if event != "sim:tick" {
			return
		}
		if snap, ok := data.(models.TickSnapshot); ok {
			mu.Lock()
			emitted = append(emitted, snap)
			mu.Unlock()
		}
	})
	defer tm.StopAll()
	tm.SetLowSystemOptimization(false)

	c1 := tm.OpenTab("tab1", models.NewEmptyProject("electromechanical"))
	c1.Start()

	c2 := tm.OpenTab("tab2", models.NewEmptyProject("electromechanical"))
	c2.Start()

	mu.Lock()
	emitted = nil
	mu.Unlock()

	t1Start := c1.Snapshot().Tick
	t2Start := c2.Snapshot().Tick
	time.Sleep(160 * time.Millisecond)
	t1End := c1.Snapshot().Tick
	t2End := c2.Snapshot().Tick

	if c1.Status() != models.SimRunning || c2.Status() != models.SimRunning {
		t.Fatalf("expected both tabs running with optimization OFF, got tab1=%s tab2=%s", c1.Status(), c2.Status())
	}
	if t1End <= t1Start || t2End <= t2Start {
		t.Fatalf("expected both tabs to advance ticks concurrently, got tab1:%d->%d tab2:%d->%d", t1Start, t1End, t2Start, t2End)
	}

	mu.Lock()
	rec := append([]models.TickSnapshot(nil), emitted...)
	mu.Unlock()
	if len(rec) == 0 {
		t.Fatalf("expected active tab2 to emit at least one tick")
	}
	for _, s := range rec {
		if s.TabID != "tab2" {
			t.Fatalf("expected only active tab2 emits, got background emit from %q", s.TabID)
		}
	}

	// Switching to Start/Launcher ("") must suppress all emits while background loops run.
	tm.ActivateTab("")
	mu.Lock()
	emitted = nil
	mu.Unlock()
	time.Sleep(80 * time.Millisecond)
	mu.Lock()
	launcherEmits := len(emitted)
	mu.Unlock()
	if launcherEmits != 0 {
		t.Fatalf("expected 0 emits while Start tab is active, got %d", launcherEmits)
	}
}

func TestTabManagerToggleOptimizationOnPausesBackgroundTabs(t *testing.T) {
	tm := NewTabManager(nil)
	defer tm.StopAll()
	tm.SetLowSystemOptimization(false)

	c1 := tm.OpenTab("tab1", models.NewEmptyProject("electromechanical"))
	c1.Start()
	c2 := tm.OpenTab("tab2", models.NewEmptyProject("electromechanical"))
	c2.Start()

	tm.SetLowSystemOptimization(true)
	if c1.Status() != models.SimPaused {
		t.Fatalf("expected background tab1 to pause when optimization turned ON, got %s", c1.Status())
	}
	if c2.Status() != models.SimRunning {
		t.Fatalf("expected active tab2 to keep running, got %s", c2.Status())
	}
}

func TestTabManagerCloseStopsTab(t *testing.T) {
	tm := NewTabManager(nil)
	defer tm.StopAll()

	c1 := tm.OpenTab("tab1", models.NewEmptyProject("electromechanical"))
	c1.Start()
	tm.CloseTab("tab1")

	if tm.Get("tab1") != nil {
		t.Fatalf("expected closed tab to be removed")
	}
	snapBefore := c1.Snapshot()
	time.Sleep(40 * time.Millisecond)
	if c1.Snapshot().Tick != snapBefore.Tick {
		t.Fatalf("expected closed tab loop to stop advancing")
	}
}

func TestTabManagerSwitchOpenCloseWhileRunning(t *testing.T) {
	for _, opt := range []bool{true, false} {
		tm := NewTabManager(nil)
		tm.SetLowSystemOptimization(opt)

		c1 := tm.OpenTab("tab1", models.NewEmptyProject("electromechanical"))
		c1.Start()
		time.Sleep(30 * time.Millisecond)

		// Switch to Start tab while running
		if _, ok := tm.ActivateTab(""); ok {
			t.Fatalf("expected Start tab ActivateTab to report false")
		}
		if opt && c1.Status() != models.SimPaused {
			t.Fatalf("opt=true: expected tab1 paused when switching to Start, got %s", c1.Status())
		}
		if !opt && c1.Status() != models.SimRunning {
			t.Fatalf("opt=false: expected tab1 still running on Start, got %s", c1.Status())
		}

		// Open tab2 while tab1 is active/running, switch back, then close tab1 while running
		c2 := tm.OpenTab("tab2", models.NewEmptyProject("electromechanical"))
		c2.Start()
		tm.ActivateTab("tab1")
		c1.Start()
		tm.CloseTab("tab1")
		if tm.Get("tab1") != nil {
			t.Fatalf("expected tab1 closed while running")
		}
		tm.StopAll()
	}
}
