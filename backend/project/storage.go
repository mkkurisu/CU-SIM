package project

import (
	"encoding/json"
	"errors"
	"os"
	"time"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// ValidateProject ensures required schema fields and slices are normalized.
func ValidateProject(p *models.Project) error {
	if p == nil {
		return errors.New("project is nil")
	}
	if p.SchemaVersion == "" {
		return errors.New("missing schemaVersion")
	}
	if p.Viewport.Zoom <= 0 {
		p.Viewport.Zoom = 1.0
	}
	if p.Viewport.GridSize <= 0 {
		p.Viewport.GridSize = 20
	}
	if p.Components == nil {
		p.Components = []models.Component{}
	}
	if p.Wires == nil {
		p.Wires = []models.Wire{}
	}
	for i := range p.Components {
		if p.Components[i].Props == nil {
			p.Components[i].Props = map[string]any{}
		}
		if p.Components[i].Pins == nil {
			p.Components[i].Pins = []models.Pin{}
		}
	}
	for i := range p.Wires {
		if p.Wires[i].Waypoints == nil {
			p.Wires[i].Waypoints = []models.Point{}
		}
	}
	return nil
}

// SerializeProject validates and marshals a project into indented JSON.
func SerializeProject(p models.Project) ([]byte, error) {
	if p.SchemaVersion == "" {
		p.SchemaVersion = models.SchemaVersion
	}
	p.Meta.UpdatedAt = time.Now().UTC().Format(time.RFC3339)
	if err := ValidateProject(&p); err != nil {
		return nil, err
	}
	return json.MarshalIndent(p, "", "  ")
}

// ParseProject unmarshals JSON bytes into a validated Project.
func ParseProject(data []byte) (models.Project, error) {
	var p models.Project
	if err := json.Unmarshal(data, &p); err != nil {
		return models.Project{}, err
	}
	if err := ValidateProject(&p); err != nil {
		return models.Project{}, err
	}
	return p, nil
}

// SaveToPath writes a serialized project JSON file to disk.
func SaveToPath(path string, p models.Project) error {
	data, err := SerializeProject(p)
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0644)
}

// LoadFromPath reads and parses a project JSON file from disk.
func LoadFromPath(path string) (models.Project, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return models.Project{}, err
	}
	return ParseProject(data)
}
