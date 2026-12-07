package backend

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func buildLiveMosfetBjtProject() models.Project {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		{
			ID: "src_v1", Type: "dc_source", Label: "VDD", Domain: "electronics",
			X: 40, Y: 100, Rotation: 90, Props: map[string]any{"voltage": 12.0},
			Pins: []models.Pin{
				{ID: "p1", Name: "+", RelX: -40, RelY: 0},
				{ID: "p2", Name: "-", RelX: 40, RelY: 0},
			},
		},
		{
			ID: "res_r5", Type: "resistor", Label: "R5", Domain: "electronics",
			X: 120, Y: 60, Props: map[string]any{"ohms": 1000.0, "sliders": []any{"ohms"}},
			Pins: []models.Pin{
				{ID: "p1", Name: "1", RelX: -40, RelY: 0},
				{ID: "p2", Name: "2", RelX: 40, RelY: 0},
			},
		},
		{
			ID: "tr_m1", Type: "mosfet_n", Label: "M1", Domain: "electronics",
			X: 180, Y: 140, Props: map[string]any{"mosfetMode": "enhancement", "vt": 2.0, "k": 0.005},
			Pins: []models.Pin{
				{ID: "p1", Name: "G", RelX: -40, RelY: 0},
				{ID: "p2", Name: "D", RelX: 20, RelY: -40},
				{ID: "p3", Name: "S", RelX: 20, RelY: 40},
			},
		},
		{
			ID: "gnd_1", Type: "gnd", Label: "GND", Domain: "electronics",
			X: 40, Y: 160, Props: map[string]any{},
			Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
		{
			ID: "gnd_2", Type: "gnd", Label: "GND", Domain: "electronics",
			X: 200, Y: 200, Props: map[string]any{},
			Pins: []models.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
		},
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: 60, X2: 80, Y2: 60},
		{ID: "w2", X1: 160, Y1: 60, X2: 200, Y2: 60},
		{ID: "w3", X1: 200, Y1: 60, X2: 200, Y2: 100},
		{ID: "w4", X1: 40, Y1: 60, X2: 140, Y2: 140},
	}
	return p
}

func TestAppLiveSliderConcurrentUpdateStress(t *testing.T) {
	app := NewApp()
	defer app.Shutdown(context.Background())

	tabID := "tab_stress"
	base := buildLiveMosfetBjtProject()
	app.OpenLoadedTab(tabID, base)
	app.SimStart(tabID)

	time.Sleep(15 * time.Millisecond)

	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			if idx%4 == 0 {
				cp := base.Clone()
				cp.Components[1].Props["ohms"] = 250.0 + float64(idx*20)
				app.SyncProject(tabID, cp)
			} else {
				app.UpdateComponentProp(tabID, "res_r5", "ohms", 100.0+float64(idx*30))
			}
		}(i)
	}
	wg.Wait()
	app.SimPause(tabID)
}
