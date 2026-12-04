package backend

import (
	"context"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/project"
	"github.com/mkkurisu/cu-sim/backend/sim"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App exposes Go backend methods to the Wails frontend.
type App struct {
	ctx            context.Context
	sim            *sim.Controller
	currentProject models.Project
	activeModule   string
	dirty          bool
}

// NewApp creates a new App instance with an initialized simulation controller.
func NewApp() *App {
	return &App{
		sim:            sim.NewController(nil),
		currentProject: models.NewEmptyProject("electromechanical"),
		activeModule:   "launcher",
	}
}

// Startup is called by Wails when the application starts.
func (a *App) Startup(ctx context.Context) {
	a.ctx = ctx
	a.sim.SetEmitter(func(event string, data any) {
		if a.ctx != nil {
			runtime.EventsEmit(a.ctx, event, data)
		}
	})
}

// Shutdown is called by Wails when the application exits.
func (a *App) Shutdown(ctx context.Context) {
	a.sim.Stop()
}

// BeforeClose prompts for confirmation when there are unsaved canvas changes.
func (a *App) BeforeClose(ctx context.Context) bool {
	if !a.dirty {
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

// SetDirty marks whether the active workspace has unsaved modifications.
func (a *App) SetDirty(dirty bool) {
	a.dirty = dirty
}

// OpenModule unlocks window resizing, maximizes for workspace, and returns a new project.
func (a *App) OpenModule(module string) models.Project {
	a.activeModule = module
	a.dirty = false
	a.sim.Reset()
	a.currentProject = models.NewEmptyProject(module)
	a.sim.SetProject(a.currentProject)

	if a.ctx != nil {
		runtime.WindowSetMaxSize(a.ctx, 0, 0)
		runtime.WindowSetMinSize(a.ctx, 1024, 600)
		if !runtime.WindowIsMaximised(a.ctx) {
			runtime.WindowSetSize(a.ctx, 1280, 768)
			runtime.WindowMaximise(a.ctx)
		}
	}
	return a.currentProject
}

// SetLauncherMode returns the window to 1024x600 without blocking Windows maximize.
func (a *App) SetLauncherMode() {
	a.activeModule = "launcher"
	a.dirty = false
	a.sim.Reset()
	if a.ctx != nil {
		runtime.WindowUnmaximise(a.ctx)
		runtime.WindowSetMaxSize(a.ctx, 0, 0)
		runtime.WindowSetMinSize(a.ctx, 1024, 600)
		runtime.WindowSetSize(a.ctx, 1024, 600)
		runtime.WindowCenter(a.ctx)
	}
}

// SaveProject opens a native save dialog and writes the circuit as JSON.
func (a *App) SaveProject(p models.Project) (string, error) {
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Projeyi Kaydet",
		DefaultFilename: "devre.json",
		Filters: []runtime.FileFilter{
			{DisplayName: "ÇÜ-SİM Devre Dosyası (*.json)", Pattern: "*.json"},
		},
	})
	if err != nil || path == "" {
		return "", err
	}
	if err := project.SaveToPath(path, p); err != nil {
		return "", err
	}
	a.currentProject = p
	a.dirty = false
	a.sim.SetProject(p)
	return path, nil
}

// LoadProject opens a native file dialog and loads a circuit JSON file.
func (a *App) LoadProject() (*models.Project, error) {
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Proje Yükle",
		Filters: []runtime.FileFilter{
			{DisplayName: "ÇÜ-SİM Devre Dosyası (*.json)", Pattern: "*.json"},
		},
	})
	if err != nil || path == "" {
		return nil, err
	}
	loaded, err := project.LoadFromPath(path)
	if err != nil {
		return nil, err
	}
	a.currentProject = loaded
	a.dirty = false
	a.sim.Reset()
	a.sim.SetProject(loaded)
	return &loaded, nil
}

// ExportCanvas saves a base64-encoded PNG or JPEG canvas snapshot as PNG, JPG, or PDF.
func (a *App) ExportCanvas(format string, dataURL string, width int, height int) (string, error) {
	ext := strings.ToLower(strings.TrimSpace(format))
	filterLabel := "PNG Görseli (*.png)"
	if ext == "jpg" {
		filterLabel = "JPEG Görseli (*.jpg)"
	} else if ext == "pdf" {
		filterLabel = "PDF Belgesi (*.pdf)"
	} else {
		ext = "png"
	}

	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Devreyi Dışa Aktar",
		DefaultFilename: "devre." + ext,
		Filters: []runtime.FileFilter{
			{DisplayName: filterLabel, Pattern: "*." + ext},
		},
	})
	if err != nil || path == "" {
		return "", err
	}
	if !strings.HasSuffix(strings.ToLower(path), "."+ext) {
		path += "." + ext
	}
	raw, err := project.DecodeDataURL(dataURL)
	if err != nil {
		return "", err
	}
	if err := project.ExportImageToPath(path, ext, raw, width, height); err != nil {
		return "", err
	}
	return path, nil
}

// SyncProject updates the backend project state and returns the updated topology snapshot.
func (a *App) SyncProject(p models.Project) models.TickSnapshot {
	a.currentProject = p
	return a.sim.SetProject(p)
}

// SetComponentInput updates an interactive element's state during simulation.
func (a *App) SetComponentInput(id string, active bool) models.TickSnapshot {
	return a.sim.SetComponentInput(id, active)
}

// SetSwitchPosition updates a multi-position switch state during simulation.
func (a *App) SetSwitchPosition(id string, pos int) models.TickSnapshot {
	return a.sim.SetSwitchPosition(id, pos)
}

// UpdateComponentProp updates a live-adjustable numeric property during simulation.
func (a *App) UpdateComponentProp(id string, key string, value float64) models.TickSnapshot {
	for i := range a.currentProject.Components {
		if a.currentProject.Components[i].ID == id {
			if a.currentProject.Components[i].Props == nil {
				a.currentProject.Components[i].Props = make(map[string]any)
			}
			a.currentProject.Components[i].Props[key] = value
			break
		}
	}
	return a.sim.UpdateComponentProp(id, key, value)
}

// ResetDevice resets a tripped fuse or thermal relay during simulation.
func (a *App) ResetDevice(id string) models.TickSnapshot {
	return a.sim.ResetDevice(id)
}

// SimStart starts or resumes the simulation.
func (a *App) SimStart() models.TickSnapshot {
	return a.sim.Start()
}

// SimPause pauses the simulation.
func (a *App) SimPause() models.TickSnapshot {
	return a.sim.Pause()
}

// SimStep advances the simulation by one tick.
func (a *App) SimStep() models.TickSnapshot {
	return a.sim.Step()
}

// SimReset resets the simulation tick and time to zero.
func (a *App) SimReset() models.TickSnapshot {
	return a.sim.Reset()
}

// SimSetSpeed updates the simulation speed multiplier.
func (a *App) SimSetSpeed(speed float64) models.TickSnapshot {
	return a.sim.SetSpeed(speed)
}

// SimGetSnapshot returns the latest simulation snapshot.
func (a *App) SimGetSnapshot() models.TickSnapshot {
	return a.sim.Snapshot()
}
