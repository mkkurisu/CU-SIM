// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

// Pin matches CU-SIM's models.Pin schema.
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

// Component matches CU-SIM's models.Component schema.
type Component struct {
	ID       string         `json:"id"`
	Type     string         `json:"type"`
	Domain   string         `json:"domain"`
	Label    string         `json:"label"`
	X        float64        `json:"x"`
	Y        float64        `json:"y"`
	Rotation float64        `json:"rotation"`
	Props    map[string]any `json:"props"`
	Pins     []Pin          `json:"pins"`
}

// Wire matches CU-SIM's models.Wire schema.
type Wire struct {
	ID string  `json:"id"`
	X1 float64 `json:"x1"`
	Y1 float64 `json:"y1"`
	X2 float64 `json:"x2"`
	Y2 float64 `json:"y2"`
}

// Project matches the subset of CU-SIM's models.Project needed for MNA simulation.
type Project struct {
	Module     string      `json:"module"`
	Components []Component `json:"components"`
	Wires      []Wire      `json:"wires"`
}

// NewEmptyProject constructs an initialized Project for the given module.
func NewEmptyProject(module string) Project {
	return Project{
		Module:     module,
		Components: []Component{},
		Wires:      []Wire{},
	}
}

// Clone returns a deep copy of Project so concurrent edits cannot race with Step.
func (p Project) Clone() Project {
	out := Project{
		Module:     p.Module,
		Components: make([]Component, len(p.Components)),
		Wires:      make([]Wire, len(p.Wires)),
	}
	copy(out.Wires, p.Wires)
	for i, c := range p.Components {
		cc := c
		if c.Props != nil {
			cc.Props = make(map[string]any, len(c.Props))
			for k, v := range c.Props {
				cc.Props[k] = clonePropValue(v)
			}
		}
		if c.Pins != nil {
			cc.Pins = make([]Pin, len(c.Pins))
			copy(cc.Pins, c.Pins)
		}
		out.Components[i] = cc
	}
	return out
}

func clonePropValue(v any) any {
	switch tv := v.(type) {
	case map[string]any:
		m := make(map[string]any, len(tv))
		for k, val := range tv {
			m[k] = clonePropValue(val)
		}
		return m
	case []any:
		s := make([]any, len(tv))
		for i, val := range tv {
			s[i] = clonePropValue(val)
		}
		return s
	default:
		return v
	}
}

// SemiState matches CU-SIM's models.SemiState telemetry structure.
type SemiState struct {
	Region   string  `json:"region"`
	V1       float64 `json:"v1"`
	V2       float64 `json:"v2"`
	I1       float64 `json:"i1"`
	I2       float64 `json:"i2"`
	I3       float64 `json:"i3"`
	Gm       float64 `json:"gm"`
	Power    float64 `json:"power"`
	Overload bool    `json:"overload"`
}

// ShortCircuitInfo matches CU-SIM's models.ShortCircuitInfo.
type ShortCircuitInfo struct {
	Active  bool   `json:"active"`
	Message string `json:"message"`
}

// ScopeSample matches CU-SIM's models.ScopeSample.
type ScopeSample struct {
	T float64 `json:"t"`
	V float64 `json:"v"`
	I float64 `json:"i"`
}

// ScopeSeries matches CU-SIM's models.ScopeSeries.
type ScopeSeries struct {
	T []float64 `json:"t"`
	V []float64 `json:"v"`
	I []float64 `json:"i"`
}

// StepResult matches CU-SIM's mna.StepResult contract.
type StepResult struct {
	WireNodeIDs       map[string]string
	PinNodeIDs        map[string][]string
	WireTypes         map[string]string
	ComponentStates   map[string]bool
	ActiveWires       map[string]int
	ActiveCompPaths   map[string][]int
	WireCurrents      map[string]float64
	WireVoltages      map[string]float64
	WireCurrentsRms   map[string]float64
	WireVoltagesRms   map[string]float64
	ComponentVoltages map[string]float64
	ComponentCurrents map[string]float64
	CompVoltagesRms   map[string]float64
	CompCurrentsRms   map[string]float64
	ComponentPowers   map[string]float64
	CompPowersAvg     map[string]float64
	PinVoltages       map[string][]float64
	MeterValues       map[string]float64
	LedBrightness     map[string]float64
	SemiStates        map[string]SemiState
	AcFrequency       float64
	Warning           string
	ShortCircuit      *ShortCircuitInfo
	ScopeSamples      map[string][]ScopeSample
}
