// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/elements"
	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func makePhase2Element(c Component, nodes []int) solver.Element {
	switch c.Type {
	case "scr", "gto":
		if len(nodes) < 3 {
			return nil
		}
		t := elements.NewThyristor(c.ID, c.Type, nodes[0], nodes[1], nodes[2])
		t.TriggerI = propFloatPos(c, "triggerI", t.TriggerI)
		t.HoldingI = propFloatPos(c, "holdingI", t.HoldingI)
		t.ROn = propFloatPos(c, "rOn", t.ROn)
		t.ROff = propFloatPos(c, "rOff", t.ROff)
		t.GResistance = propFloatPos(c, "gResistance", t.GResistance)
		t.Vf = math.Max(0.1, propFloatPos(c, "vf", t.Vf))
		t.TurnOffGain = propFloatPos(c, "turnOffGain", t.TurnOffGain)
		t.Calibrate()
		return t
	case "diac":
		d := elements.NewDIAC(c.ID, nodes[0], nodes[1])
		d.Vbo = propFloatPos(c, "vbo", d.Vbo)
		d.HoldingI = propFloatPos(c, "holdingI", d.HoldingI)
		d.ROn = propFloatPos(c, "rOn", d.ROn)
		d.ROff = propFloatPos(c, "rOff", d.ROff)
		return d
	case "triac":
		if len(nodes) < 3 {
			return nil
		}
		tr := elements.NewTRIAC(c.ID, nodes[0], nodes[1], nodes[2])
		tr.TriggerI = propFloatPos(c, "triggerI", tr.TriggerI)
		tr.HoldingI = propFloatPos(c, "holdingI", tr.HoldingI)
		tr.GResistance = propFloatPos(c, "gResistance", tr.GResistance)
		tr.ROn = propFloatPos(c, "rOn", tr.ROn)
		tr.ROff = propFloatPos(c, "rOff", tr.ROff)
		tr.Vf = math.Max(0.1, propFloatPos(c, "vf", tr.Vf))
		tr.Calibrate()
		return tr
	case "igbt":
		if len(nodes) < 3 {
			return nil
		}
		g := elements.NewIGBT(c.ID, nodes[0], nodes[1], nodes[2])
		g.Vt = propFloatPos(c, "vt", g.Vt)
		g.K = propFloatPos(c, "k", g.K)
		g.VceSat = propFloatPos(c, "vceSat", g.VceSat)
		g.ROn = propFloatPos(c, "rOn", g.ROn)
		g.BodyDiode = propBool(c, "bodyDiode", false)
		g.Calibrate()
		return g
	case "transformer_1ph":
		if len(nodes) < 4 {
			return nil
		}
		xf := elements.NewTransformer1Ph(c.ID, nodes[0], nodes[1], nodes[2], nodes[3])
		xf.TurnsRatio = propFloatPos(c, "turnsRatio", xf.TurnsRatio)
		xf.LPrimary = propFloatPos(c, "lPrimary", xf.LPrimary)
		xf.Coupling = math.Max(0, propFloatAny(c, "coupling", 0))
		xf.RPrimary = math.Max(0, propFloatAny(c, "rPrimary", 0))
		xf.RSecondary = math.Max(0, propFloatAny(c, "rSecondary", 0))
		return xf
	case "transformer_ct":
		if len(nodes) < 5 {
			return nil
		}
		xf := elements.NewTransformerCT(c.ID, nodes[0], nodes[1], nodes[2], nodes[3], nodes[4])
		xf.TurnsRatio = propFloatPos(c, "turnsRatio", xf.TurnsRatio)
		xf.LPrimary = propFloatPos(c, "lPrimary", xf.LPrimary)
		xf.Coupling = math.Max(0, propFloatAny(c, "coupling", 0))
		xf.RPrimary = math.Max(0, propFloatAny(c, "rPrimary", 0))
		xf.RSecondary = math.Max(0, propFloatAny(c, "rSecondary", 0))
		return xf
	case "opamp":
		if len(nodes) < 3 {
			return nil
		}
		op := elements.NewOpAmp(c.ID, nodes[0], nodes[1], nodes[2])
		op.Gain = propFloatPos(c, "gain", op.Gain)
		op.VPos = propFloatAny(c, "vPos", op.VPos)
		op.VNeg = propFloatAny(c, "vNeg", op.VNeg)
		op.RIn = propFloatPos(c, "rIn", op.RIn)
		return op
	case "optocoupler":
		if len(nodes) < 4 {
			return nil
		}
		oc := elements.NewOptocoupler(c.ID, nodes[0], nodes[1], nodes[2], nodes[3])
		oc.CTR = propFloatPos(c, "ctr", oc.CTR)
		oc.Vf = propFloatPos(c, "vf", oc.Vf)
		oc.VceSat = propFloatPos(c, "vceSat", oc.VceSat)
		oc.Calibrate()
		return oc
	case "reg_78xx", "reg_lm317":
		if len(nodes) < 3 {
			return nil
		}
		reg := elements.NewLinearRegulator(c.ID, c.Type, nodes[0], nodes[1], nodes[2])
		reg.VOut = propFloatPos(c, "vOut", reg.VOut)
		reg.VRef = propFloatPos(c, "vRef", reg.VRef)
		reg.IAdj = math.Max(0, propFloatAny(c, "iAdj", reg.IAdj))
		reg.VDropout = math.Max(0, propFloatAny(c, "vDropout", reg.VDropout))
		reg.IMax = propFloatPos(c, "iMax", reg.IMax)
		return reg
	}
	return nil
}
