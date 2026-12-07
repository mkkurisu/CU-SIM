package models

// Clone returns a deep copy of the Project so callers and simulation threads never share mutable maps or slices.
func (p Project) Clone() Project {
	cp := p
	if p.Components != nil {
		cp.Components = make([]Component, len(p.Components))
		for i, c := range p.Components {
			cp.Components[i] = c.Clone()
		}
	}
	if p.Wires != nil {
		cp.Wires = make([]Wire, len(p.Wires))
		copy(cp.Wires, p.Wires)
	}
	if p.PLCProgram != nil {
		plc := &PLCProgram{}
		if p.PLCProgram.Rungs != nil {
			plc.Rungs = make([]any, len(p.PLCProgram.Rungs))
			for i, r := range p.PLCProgram.Rungs {
				plc.Rungs[i] = cloneAnyValue(r)
			}
		}
		cp.PLCProgram = plc
	}
	return cp
}

// Clone returns a deep copy of a Component including its Props map and Pins slice.
func (c Component) Clone() Component {
	cp := c
	if c.Props != nil {
		cp.Props = cloneAnyMap(c.Props)
	}
	if c.Pins != nil {
		cp.Pins = make([]Pin, len(c.Pins))
		copy(cp.Pins, c.Pins)
	}
	return cp
}

func cloneAnyMap(src map[string]any) map[string]any {
	out := make(map[string]any, len(src))
	for k, v := range src {
		out[k] = cloneAnyValue(v)
	}
	return out
}

func cloneAnyValue(v any) any {
	switch val := v.(type) {
	case map[string]any:
		return cloneAnyMap(val)
	case []any:
		out := make([]any, len(val))
		for i, item := range val {
			out[i] = cloneAnyValue(item)
		}
		return out
	case []map[string]any:
		out := make([]map[string]any, len(val))
		for i, item := range val {
			out[i] = cloneAnyMap(item)
		}
		return out
	case []string:
		out := make([]string, len(val))
		copy(out, val)
		return out
	case []float64:
		out := make([]float64, len(val))
		copy(out, val)
		return out
	default:
		return v
	}
}
