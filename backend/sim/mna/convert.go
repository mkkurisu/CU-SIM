// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package mna

import (
	"github.com/mkkurisu/cu-sim/backend/models"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/adapter"
)

func toAdapterProject(p models.Project) adapter.Project {
	cp := p.Clone()
	comps := make([]adapter.Component, len(cp.Components))
	for i, c := range cp.Components {
		pins := make([]adapter.Pin, len(c.Pins))
		for j, pin := range c.Pins {
			pins[j] = adapter.Pin{
				ID:         pin.ID,
				Name:       pin.Name,
				RelX:       pin.RelX,
				RelY:       pin.RelY,
				NodeID:     pin.NodeID,
				Voltage:    pin.Voltage,
				Current:    pin.Current,
				LogicState: pin.LogicState,
			}
		}
		comps[i] = adapter.Component{
			ID:       c.ID,
			Type:     c.Type,
			Domain:   c.Domain,
			Label:    c.Label,
			X:        c.X,
			Y:        c.Y,
			Rotation: c.Rotation,
			Props:    c.Props,
			Pins:     pins,
		}
	}
	wires := make([]adapter.Wire, len(cp.Wires))
	for i, w := range cp.Wires {
		wires[i] = adapter.Wire{
			ID: w.ID,
			X1: w.X1,
			Y1: w.Y1,
			X2: w.X2,
			Y2: w.Y2,
		}
	}
	return adapter.Project{
		Module:     cp.Meta.Module,
		Components: comps,
		Wires:      wires,
	}
}

func fromAdapterStepResult(ar adapter.StepResult) StepResult {
	res := StepResult{
		WireNodeIDs:       ar.WireNodeIDs,
		PinNodeIDs:        ar.PinNodeIDs,
		WireTypes:         ar.WireTypes,
		ComponentStates:   ar.ComponentStates,
		ActiveWires:       ar.ActiveWires,
		ActiveCompPaths:   ar.ActiveCompPaths,
		WireCurrents:      ar.WireCurrents,
		WireVoltages:      ar.WireVoltages,
		WireCurrentsRms:   ar.WireCurrentsRms,
		WireVoltagesRms:   ar.WireVoltagesRms,
		ComponentVoltages: ar.ComponentVoltages,
		ComponentCurrents: ar.ComponentCurrents,
		CompVoltagesRms:   ar.CompVoltagesRms,
		CompCurrentsRms:   ar.CompCurrentsRms,
		ComponentPowers:   ar.ComponentPowers,
		CompPowersAvg:     ar.CompPowersAvg,
		PinVoltages:       ar.PinVoltages,
		MeterValues:       ar.MeterValues,
		LedBrightness:     ar.LedBrightness,
		AcFrequency:       ar.AcFrequency,
		Warning:           ar.Warning,
	}
	if len(ar.SemiStates) > 0 {
		res.SemiStates = make(map[string]models.SemiState, len(ar.SemiStates))
		for k, s := range ar.SemiStates {
			res.SemiStates[k] = models.SemiState{
				Region:   s.Region,
				V1:       s.V1,
				V2:       s.V2,
				I1:       s.I1,
				I2:       s.I2,
				I3:       s.I3,
				Gm:       s.Gm,
				Power:    s.Power,
				Overload: s.Overload,
			}
		}
	}
	if ar.ShortCircuit != nil {
		res.ShortCircuit = &models.ShortCircuitInfo{
			Active:  ar.ShortCircuit.Active,
			Message: ar.ShortCircuit.Message,
		}
	}
	if len(ar.ScopeSamples) > 0 {
		res.ScopeSamples = make(map[string][]models.ScopeSample, len(ar.ScopeSamples))
		for k, list := range ar.ScopeSamples {
			conv := make([]models.ScopeSample, len(list))
			for i, s := range list {
				conv[i] = models.ScopeSample{T: s.T, V: s.V, I: s.I}
			}
			res.ScopeSamples[k] = conv
		}
	}
	return res
}

func fromAdapterPreRoll(src map[string]adapter.ScopeSeries) map[string]models.ScopeSeries {
	if len(src) == 0 {
		return nil
	}
	out := make(map[string]models.ScopeSeries, len(src))
	for k, s := range src {
		out[k] = models.ScopeSeries{T: s.T, V: s.V, I: s.I}
	}
	return out
}

func toAdapterScopeSamples(samples []models.ScopeSample) []adapter.ScopeSample {
	if len(samples) == 0 {
		return nil
	}
	out := make([]adapter.ScopeSample, len(samples))
	for i, s := range samples {
		out[i] = adapter.ScopeSample{T: s.T, V: s.V, I: s.I}
	}
	return out
}
