package project

import (
	"strings"
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestSerializeAndParseRoundTrip(t *testing.T) {
	p := models.NewEmptyProject("hybrid")
	p.Components = append(p.Components, models.Component{
		ID:       "cmp_1",
		Type:     "resistor",
		Domain:   "electronics",
		Label:    "R1",
		X:        120,
		Y:        80,
		Rotation: 90,
		Props:    map[string]any{"ohms": 1000},
		Pins: []models.Pin{
			{ID: "p1", Name: "1", RelX: -40, RelY: 0, NodeID: "n1"},
			{ID: "p2", Name: "2", RelX: 40, RelY: 0, NodeID: "n2"},
		},
	})

	raw, err := SerializeProject(p)
	if err != nil {
		t.Fatalf("SerializeProject failed: %v", err)
	}

	jsonStr := string(raw)
	if !strings.Contains(jsonStr, `"plcProgram": null`) {
		t.Fatalf("expected \"plcProgram\": null in serialized JSON, got:\n%s", jsonStr)
	}

	parsed, err := ParseProject(raw)
	if err != nil {
		t.Fatalf("ParseProject failed: %v", err)
	}
	if parsed.SchemaVersion != models.SchemaVersion {
		t.Fatalf("expected schemaVersion %q, got %q", models.SchemaVersion, parsed.SchemaVersion)
	}
	if len(parsed.Components) != 1 || parsed.Components[0].Label != "R1" {
		t.Fatalf("unexpected parsed components: %+v", parsed.Components)
	}
	if parsed.PLCProgram != nil {
		t.Fatalf("expected nil PLCProgram, got %+v", parsed.PLCProgram)
	}
}
