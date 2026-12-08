package backend

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// SetScopeWatch configures which component/wire targets are buffered for live oscilloscope streaming.
func (a *App) SetScopeWatch(tabID string, enabled bool, targetKeys []string) {
	defer recoverApp("SetScopeWatch")
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		ctrl.SetScopeWatch(enabled, targetKeys)
	}
}

// GetScopePreRoll returns recent background scope history for electronics targets.
func (a *App) GetScopePreRoll(tabID string, targetKeys []string) map[string]models.ScopeSeries {
	defer recoverApp("GetScopePreRoll")
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.GetScopePreRoll(targetKeys)
	}
	return nil
}

// SetSourceCurrentPassive toggles whether independent sources report current in SPICE passive sign convention.
func (a *App) SetSourceCurrentPassive(passive bool) {
	defer recoverApp("SetSourceCurrentPassive")
	a.tabs.SetSourceCurrentPassive(passive)
}

// SetElectronicAssumption configures the electronics MNA assumption mode ("ideal" or "realistic").
func (a *App) SetElectronicAssumption(mode string) {
	defer recoverApp("SetElectronicAssumption")
	a.tabs.SetElectronicAssumption(mode)
}

// ExportScopeCSV opens a native Save dialog and writes oscilloscope CSV samples to disk.
func (a *App) ExportScopeCSV(defaultName string, content string) (string, error) {
	name := strings.TrimSpace(filepath.Base(defaultName))
	if name == "" || name == "." || name == string(filepath.Separator) {
		name = "osiloskop.csv"
	}
	if !strings.HasSuffix(strings.ToLower(name), ".csv") {
		name += ".csv"
	}
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Osiloskop Verilerini CSV Olarak Kaydet",
		DefaultFilename: name,
		Filters: []runtime.FileFilter{
			{DisplayName: "CSV Dosyası (*.csv)", Pattern: "*.csv"},
		},
	})
	if err != nil || path == "" {
		return "", err
	}
	if !strings.HasSuffix(strings.ToLower(path), ".csv") {
		path += ".csv"
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		return "", err
	}
	return path, nil
}
