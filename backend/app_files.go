package backend

import (
	"path/filepath"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/project"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// SaveProject saves a tab's circuit directly to currentPath or via a Save dialog.
func (a *App) SaveProject(tabID string, p models.Project, currentPath string, saveAs bool) (string, error) {
	path := strings.TrimSpace(currentPath)
	if saveAs || path == "" {
		defaultName := "devre.cuecad"
		if path != "" {
			defaultName = filepath.Base(path)
		}
		chosen, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
			Title:           "Projeyi Kaydet",
			DefaultFilename: defaultName,
			Filters: []runtime.FileFilter{
				{DisplayName: "CU-ECAD Devre Dosyası (*.cuecad)", Pattern: "*.cuecad"},
				{DisplayName: "CU-SIM Devre Dosyası (*.cusim)", Pattern: "*.cusim"},
				{DisplayName: "JSON Devre Dosyası (*.json)", Pattern: "*.json"},
			},
		})
		if err != nil || chosen == "" {
			return "", err
		}
		path = chosen
		low := strings.ToLower(path)
		if !strings.HasSuffix(low, ".cuecad") && !strings.HasSuffix(low, ".cusim") && !strings.HasSuffix(low, ".json") {
			path += ".cuecad"
		}
	}
	if err := project.SaveToPath(path, p); err != nil {
		return "", err
	}
	a.projects[tabID] = p
	delete(a.dirtyTabs, tabID)
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		ctrl.SetProject(p)
	}
	return path, nil
}

// LoadProject opens a native file dialog and loads a .cuecad, .cusim, or .json project.
func (a *App) LoadProject() (*LoadedProject, error) {
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Proje Aç",
		Filters: []runtime.FileFilter{
			{DisplayName: "CU-ECAD / CU-SIM Devre Dosyası (*.cuecad, *.cusim, *.json)", Pattern: "*.cuecad;*.cusim;*.json"},
		},
	})
	if err != nil || path == "" {
		return nil, err
	}
	loaded, err := project.LoadFromPath(path)
	if err != nil {
		return nil, err
	}
	return &LoadedProject{Project: loaded, Path: path}, nil
}

// ExportCanvas saves a PNG, JPG, PDF, or vector SVG canvas snapshot.
func (a *App) ExportCanvas(format string, dataURL string, width int, height int) (string, error) {
	ext := strings.ToLower(strings.TrimSpace(format))
	filterLabel := "PNG Görseli (*.png)"
	if ext == "jpg" {
		filterLabel = "JPEG Görseli (*.jpg)"
	} else if ext == "pdf" {
		filterLabel = "PDF Belgesi (*.pdf)"
	} else if ext == "svg" {
		filterLabel = "SVG Vektör Görseli (*.svg)"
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
	var raw []byte
	if ext == "svg" && strings.HasPrefix(strings.TrimSpace(dataURL), "<") {
		raw = []byte(dataURL)
	} else {
		raw, err = project.DecodeDataURL(dataURL)
		if err != nil {
			return "", err
		}
	}
	if err := project.ExportImageToPath(path, ext, raw, width, height); err != nil {
		return "", err
	}
	return path, nil
}
