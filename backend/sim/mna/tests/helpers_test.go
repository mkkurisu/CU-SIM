// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package tests

import "github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"

func twoPin(a, b string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 40, RelY: 0},
	}
}

func threePinSemi(a, b, c string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 20, RelY: -40},
		{ID: "p3", Name: c, RelX: 20, RelY: 40},
	}
}

func threePinSemiTopRef(a, b, c string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: 0},
		{ID: "p2", Name: b, RelX: 20, RelY: 40},
		{ID: "p3", Name: c, RelX: 20, RelY: -40},
	}
}

func threePinPot(x, y, ohms, wiperPos float64) adapter.Component {
	return adapter.Component{
		ID: "res_pot1", Type: "potentiometer", Domain: "electronics", Label: "POT1",
		X: x, Y: y, Props: map[string]any{"ohms": ohms, "wiperPos": wiperPos},
		Pins: []adapter.Pin{
			{ID: "p1", Name: "A", RelX: -40, RelY: 0},
			{ID: "p2", Name: "W", RelX: 0, RelY: -40},
			{ID: "p3", Name: "B", RelX: 40, RelY: 0},
		},
	}
}

func gndComp(id string, x, y float64) adapter.Component {
	return adapter.Component{
		ID: id, Type: "gnd", Domain: "electronics", Label: "GND", X: x, Y: y,
		Pins: []adapter.Pin{{ID: "p1", Name: "GND", RelX: 0, RelY: -20}},
	}
}

func threePinVertGate(a, b, g string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: a, RelX: 0, RelY: -40},
		{ID: "p2", Name: b, RelX: 0, RelY: 40},
		{ID: "p3", Name: g, RelX: -40, RelY: 20},
	}
}

func threePinOpAmp() []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: "-", RelX: -40, RelY: -20},
		{ID: "p2", Name: "+", RelX: -40, RelY: 20},
		{ID: "p3", Name: "OUT", RelX: 40, RelY: 0},
	}
}

func threePinReg(mid string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: "IN", RelX: -40, RelY: 0},
		{ID: "p2", Name: mid, RelX: 0, RelY: 40},
		{ID: "p3", Name: "OUT", RelX: 40, RelY: 0},
	}
}

func fourPin(a, b, c, d string) []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: a, RelX: -40, RelY: -20},
		{ID: "p2", Name: b, RelX: -40, RelY: 20},
		{ID: "p3", Name: c, RelX: 40, RelY: -20},
		{ID: "p4", Name: d, RelX: 40, RelY: 20},
	}
}

func fivePinCT() []adapter.Pin {
	return []adapter.Pin{
		{ID: "p1", Name: "P1", RelX: -40, RelY: -20},
		{ID: "p2", Name: "P2", RelX: -40, RelY: 20},
		{ID: "p3", Name: "S1", RelX: 40, RelY: -40},
		{ID: "p4", Name: "CT", RelX: 40, RelY: 0},
		{ID: "p5", Name: "S2", RelX: 40, RelY: 40},
	}
}
