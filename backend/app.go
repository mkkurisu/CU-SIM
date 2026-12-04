package backend

import (
	"context"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// LoadedProject wraps a parsed circuit together with its file path on disk.
type LoadedProject struct {
	Project models.Project `json:"project"`
	Path    string         `json:"path"`
}

// App exposes Go backend methods to the Wails frontend.
type App struct {
	ctx       context.Context
	tabs      *sim.TabManager
	projects  map[string]models.Project
	dirtyTabs map[string]bool
}

// NewApp creates a new App instance with an initialized multi-tab simulation manager.
func NewApp() *App {
	return &App{
		tabs:      sim.NewTabManager(nil),
		projects:  make(map[string]models.Project),
		dirtyTabs: make(map[string]bool),
	}
}

// Startup is called by Wails when the application starts.
func (a *App) Startup(ctx context.Context) {
	a.ctx = ctx
	a.tabs.SetEmitter(func(event string, data any) {
		if a.ctx != nil {
			runtime.EventsEmit(a.ctx, event, data)
		}
	})
}

// Shutdown stops all background tab simulation loops cleanly.
func (a *App) Shutdown(ctx context.Context) {
	a.tabs.StopAll()
}

// BeforeClose prompts for confirmation when any open tab has unsaved changes.
func (a *App) BeforeClose(ctx context.Context) bool {
	hasDirty := false
	for _, dirty := range a.dirtyTabs {
		if dirty {
			hasDirty = true
			break
		}
	}
	if !hasDirty {
		return false
	}
	choice, err := runtime.MessageDialog(ctx, runtime.MessageDialogOptions{
		Type:          runtime.QuestionDialog,
		Title:         "Kaydedilmemiş Değişiklikler",
		Message:       "Kaydedilmemiş değişiklikleriniz var, çıkmak istediğinize emin misiniz?",
		Buttons:       []string{"Evet", "Hayır"},
		DefaultButton: "Hayır",
		CancelButton:  "Hayır",
	})
	if err != nil {
		return false
	}
	return choice != "Evet" && choice != "Yes"
}

func (a *App) expandWindowForWorkspace() {
	if a.ctx == nil {
		return
	}
	runtime.WindowSetMaxSize(a.ctx, 0, 0)
	runtime.WindowSetMinSize(a.ctx, 1024, 600)
	if !runtime.WindowIsMaximised(a.ctx) {
		runtime.WindowSetSize(a.ctx, 1280, 768)
		runtime.WindowMaximise(a.ctx)
	}
}

// SetTabDirty tracks unsaved modification state for a specific tab.
func (a *App) SetTabDirty(tabID string, dirty bool) {
	if dirty {
		a.dirtyTabs[tabID] = true
	} else {
		delete(a.dirtyTabs, tabID)
	}
}

// SetLowSystemOptimization toggles background-tab pausing across tabs.
func (a *App) SetLowSystemOptimization(enabled bool) {
	a.tabs.SetLowSystemOptimization(enabled)
}

// OpenTab creates an empty project for module, activates its tab, and expands the workspace.
func (a *App) OpenTab(tabID string, module string) models.Project {
	p := models.NewEmptyProject(module)
	a.projects[tabID] = p
	delete(a.dirtyTabs, tabID)
	a.tabs.OpenTab(tabID, p)
	a.expandWindowForWorkspace()
	return p
}

// OpenLoadedTab registers an already loaded project under tabID and activates it.
func (a *App) OpenLoadedTab(tabID string, p models.Project) models.TickSnapshot {
	a.projects[tabID] = p
	delete(a.dirtyTabs, tabID)
	ctrl := a.tabs.OpenTab(tabID, p)
	a.expandWindowForWorkspace()
	return ctrl.Snapshot()
}

// ActivateTab switches the active tab (empty tabID = Start tab) and returns its snapshot.
func (a *App) ActivateTab(tabID string) models.TickSnapshot {
	snap, _ := a.tabs.ActivateTab(tabID)
	return snap
}

// CloseTab stops and removes a tab's simulation state.
func (a *App) CloseTab(tabID string) {
	a.tabs.CloseTab(tabID)
	delete(a.projects, tabID)
	delete(a.dirtyTabs, tabID)
}

// SyncProject updates a tab's circuit model and returns the updated topology snapshot.
func (a *App) SyncProject(tabID string, p models.Project) models.TickSnapshot {
	a.projects[tabID] = p
	ctrl := a.tabs.Get(tabID)
	if ctrl == nil {
		ctrl = a.tabs.OpenTab(tabID, p)
		return ctrl.Snapshot()
	}
	return ctrl.SetProject(p)
}

// SetComponentInput updates an interactive element's state during simulation.
func (a *App) SetComponentInput(tabID string, id string, active bool) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.SetComponentInput(id, active)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SetSwitchPosition updates a multi-position switch state during simulation.
func (a *App) SetSwitchPosition(tabID string, id string, pos int) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.SetSwitchPosition(id, pos)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// UpdateComponentProp updates a live-adjustable numeric property during simulation.
func (a *App) UpdateComponentProp(tabID string, id string, key string, value float64) models.TickSnapshot {
	p := a.projects[tabID]
	for i := range p.Components {
		if p.Components[i].ID == id {
			if p.Components[i].Props == nil {
				p.Components[i].Props = make(map[string]any)
			}
			p.Components[i].Props[key] = value
			break
		}
	}
	a.projects[tabID] = p
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.UpdateComponentProp(id, key, value)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// ResetDevice resets a tripped fuse or thermal relay during simulation.
func (a *App) ResetDevice(tabID string, id string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.ResetDevice(id)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimStart starts or resumes the tab's simulation.
func (a *App) SimStart(tabID string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.Start()
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimPause pauses the tab's simulation.
func (a *App) SimPause(tabID string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.Pause()
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimStep advances the tab's simulation by one tick.
func (a *App) SimStep(tabID string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.Step()
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimReset resets the tab's simulation tick and time to zero.
func (a *App) SimReset(tabID string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.Reset()
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimSetSpeed updates the tab's simulation speed multiplier.
func (a *App) SimSetSpeed(tabID string, speed float64) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.SetSpeed(speed)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// SimGetSnapshot returns the latest simulation snapshot for tabID.
func (a *App) SimGetSnapshot(tabID string) models.TickSnapshot {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.Snapshot()
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}
