package sim

import (
	"sync"
	"testing"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestControllerStepPauseReset(t *testing.T) {
	c := NewController(nil)
	snap := c.Step()
	if snap.Status != models.SimPaused || snap.Tick != 1 {
		t.Fatalf("expected paused tick 1, got %+v", snap)
	}

	snap = c.Reset()
	if snap.Status != models.SimIdle || snap.Tick != 0 || snap.SimTime != 0 {
		t.Fatalf("expected idle zeroed snapshot, got %+v", snap)
	}
}

func TestControllerEmitThrottledAtHighSpeed(t *testing.T) {
	var mu sync.Mutex
	emitCount := 0
	c := NewController(func(event string, data any) {
		mu.Lock()
		emitCount++
		mu.Unlock()
	})

	c.SetSpeed(5.0)
	mu.Lock()
	emitCount = 0 // reset after explicit SetSpeed emit
	mu.Unlock()

	c.Start()
	time.Sleep(300 * time.Millisecond)
	snap := c.Pause()

	mu.Lock()
	count := emitCount
	mu.Unlock()

	if snap.Tick < 30 {
		t.Fatalf("expected internal tick to advance rapidly at 5x, got %d", snap.Tick)
	}
	// Over 300ms at max ~30 FPS (33ms interval) + Start + Pause force emits,
	// emit count must be bounded well below raw tick count.
	if count > 13 {
		t.Fatalf("expected throttled emits <= 13 in 300ms, got %d (ticks=%d)", count, snap.Tick)
	}
}
