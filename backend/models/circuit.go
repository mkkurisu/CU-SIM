package models

import "time"

// SchemaVersion defines the current unified circuit JSON schema version.
const SchemaVersion = "1.0"

// Project is the root structure for saving and loading any CU-SIM circuit.
type Project struct {
	SchemaVersion string        `json:"schemaVersion"`
	Meta          ProjectMeta   `json:"meta"`
	Viewport      ViewportState `json:"viewport"`
	Components    []Component   `json:"components"`
	Wires         []Wire        `json:"wires"`
	PLCProgram    *PLCProgram   `json:"plcProgram"`
}

// ProjectMeta stores project metadata and target module identifier.
type ProjectMeta struct {
	Name           string `json:"name"`
	Module         string `json:"module"`
	SymbolStandard string `json:"symbolStandard"`
	CreatedAt      string `json:"createdAt"`
	UpdatedAt      string `json:"updatedAt"`
}

// ViewportState persists canvas pan, zoom, and grid snapping configuration.
type ViewportState struct {
	OffsetX  float64 `json:"offsetX"`
	OffsetY  float64 `json:"offsetY"`
	Zoom     float64 `json:"zoom"`
	GridSize float64 `json:"gridSize"`
}

// Component represents a placed circuit or PLC element on the canvas.
type Component struct {
	ID       string         `json:"id"`
	Type     string         `json:"type"`
	Domain   string         `json:"domain"`
	Label    string         `json:"label"`
	X        float64        `json:"x"`
	Y        float64        `json:"y"`
	Rotation int            `json:"rotation"`
	Props    map[string]any `json:"props"`
	Pins     []Pin          `json:"pins"`
}

// Pin represents a connection terminal on a component.
type Pin struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	RelX       float64 `json:"relX"`
	RelY       float64 `json:"relY"`
	NodeID     string  `json:"nodeId"`
	Voltage    float64 `json:"voltage"`
	Current    float64 `json:"current"`
	LogicState bool    `json:"logicState"`
}

// Wire represents a Falstad-style orthogonal conductor segment between two grid points.
type Wire struct {
	ID string  `json:"id"`
	X1 float64 `json:"x1"`
	Y1 float64 `json:"y1"`
	X2 float64 `json:"x2"`
	Y2 float64 `json:"y2"`
}

// Point is a 2D world coordinate.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// PLCProgram holds Ladder Diagram data (populated in Phase 4).
type PLCProgram struct {
	Rungs []any `json:"rungs"`
}

// NewEmptyProject returns a schema v1.0 project initialized for the given module.
func NewEmptyProject(module string) Project {
	now := time.Now().UTC().Format(time.RFC3339)
	return Project{
		SchemaVersion: SchemaVersion,
		Meta: ProjectMeta{
			Name:           "Yeni Proje",
			Module:         module,
			SymbolStandard: "ANSI",
			CreatedAt:      now,
			UpdatedAt:      now,
		},
		Viewport: ViewportState{
			OffsetX:  0,
			OffsetY:  0,
			Zoom:     1.0,
			GridSize: 20,
		},
		Components: []Component{},
		Wires:      []Wire{},
		PLCProgram: nil,
	}
}
