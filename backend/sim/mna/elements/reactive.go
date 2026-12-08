// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type reactiveMem struct {
	prevV float64
	prevI float64
}

// Capacitor implements Backward Euler (default) and Trapezoidal companion models with optional ESR.
type Capacitor struct {
	BaseElement
	Capacitance float64
	ESR         float64
	prevV       float64
	prevI       float64
	compG       float64
	iEq         float64
	lastRSafe   float64
}

func NewCapacitor(id string, n0, n1 int, capVal, esr float64) *Capacitor {
	return &Capacitor{
		BaseElement: BaseElement{CompID: id, CompType: "capacitor", ExtNodes: []int{n0, n1}},
		Capacitance: math.Max(1e-12, capVal),
		ESR:         math.Max(0, esr),
	}
}

func (c *Capacitor) ReactiveValues() (float64, float64) { return c.Capacitance, 0 }
func (c *Capacitor) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{c.ExtNodes[0], c.ExtNodes[1]}}
}

func (c *Capacitor) effectiveESR(opts solver.SolverOptions) float64 {
	if opts.Assumption != solver.AssumptionRealistic {
		return 0
	}
	if c.ESR > 0 {
		return c.ESR
	}
	if opts.Parasitics.EnableESR {
		return math.Max(0, opts.Parasitics.DefaultESR)
	}
	return 0
}

func (c *Capacitor) companion(ctx *solver.StepContext) (float64, float64, float64) {
	if ctx.IsDC || ctx.Dt <= 0 {
		return 1e-12, 0, 0
	}
	esr := c.effectiveESR(ctx.Options)
	rc := ctx.Dt / c.Capacitance
	if ctx.Options.Integration == solver.IntegrationTrapezoidal {
		rc = ctx.Dt / (2.0 * c.Capacitance)
	}
	rSafe := esr
	if rSafe < 1e-3 && rc < 1e-2 {
		rSafe = 1e-3
	}
	return 1.0 / (rSafe + rc), rc, rSafe
}

func (c *Capacitor) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	g, _, _ := c.companion(ctx)
	s.StampConductance(c.ExtNodes[0], c.ExtNodes[1], g)
}

func (c *Capacitor) StartIteration(_ []float64, ctx *solver.StepContext) {
	g, rc, rSafe := c.companion(ctx)
	c.compG = g
	c.lastRSafe = rSafe
	if ctx.IsDC || ctx.Dt <= 0 {
		c.iEq = 0
		return
	}
	if ctx.Options.Integration == solver.IntegrationTrapezoidal {
		c.iEq = g * (c.prevV + rc*c.prevI)
	} else {
		c.iEq = g * c.prevV
	}
}

func (c *Capacitor) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if ctx.IsDC || ctx.Dt <= 0 || c.iEq == 0 {
		return
	}
	s.StampCurrentSource(c.ExtNodes[1], c.ExtNodes[0], c.iEq)
}

func (c *Capacitor) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if c.IsIsol {
		c.prevV, c.prevI = 0, 0
		return solver.ElementState{ID: c.CompID, Type: c.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, c.ExtNodes[0]) - NodeVolt(v, c.ExtNodes[1])
	cur := c.compG*vd - c.iEq
	if ctx.UpdateCompanion {
		c.prevV = vd - c.lastRSafe*cur
		c.prevI = cur
	}
	return solver.ElementState{
		ID: c.CompID, Type: c.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2,
	}
}

func (c *Capacitor) Reset()          { c.prevV, c.prevI, c.iEq = 0, 0, 0 }
func (c *Capacitor) SaveMemory() any { return reactiveMem{prevV: c.prevV, prevI: c.prevI} }
func (c *Capacitor) RestoreMemory(m any) {
	if rm, ok := m.(reactiveMem); ok {
		c.prevV, c.prevI = rm.prevV, rm.prevI
	}
}
func (c *Capacitor) TopologySignature() string {
	return fmt.Sprintf("C:%d:%d:%.6g:%.6g", c.ExtNodes[0], c.ExtNodes[1], c.Capacitance, c.ESR)
}

// Inductor implements Backward Euler (default, ringing-free) and Trapezoidal models with optional RDC.
type Inductor struct {
	BaseElement
	Inductance float64
	RDC        float64
	prevI      float64
	prevV      float64
	compG      float64
	iEq        float64
}

func NewInductor(id string, n0, n1 int, indVal, rdc float64) *Inductor {
	return &Inductor{
		BaseElement: BaseElement{CompID: id, CompType: "inductor", ExtNodes: []int{n0, n1}},
		Inductance:  math.Max(1e-9, indVal),
		RDC:         math.Max(0, rdc),
	}
}

func (l *Inductor) ReactiveValues() (float64, float64) { return 0, l.Inductance }
func (l *Inductor) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{l.ExtNodes[0], l.ExtNodes[1]}}
}

func (l *Inductor) effectiveRDC(opts solver.SolverOptions) float64 {
	if opts.Assumption != solver.AssumptionRealistic {
		return 0
	}
	if l.RDC > 0 {
		return l.RDC
	}
	if opts.Parasitics.EnableRDC {
		return math.Max(0, opts.Parasitics.DefaultRDC)
	}
	return 0
}

func (l *Inductor) companion(ctx *solver.StepContext) (float64, float64) {
	rdc := l.effectiveRDC(ctx.Options)
	if ctx.IsDC || ctx.Dt <= 0 {
		return 1.0 / math.Max(1e-4, rdc), 0
	}
	rl := l.Inductance / ctx.Dt
	if ctx.Options.Integration == solver.IntegrationTrapezoidal {
		rl = 2.0 * l.Inductance / ctx.Dt
	}
	return 1.0 / (rdc + rl), rl
}

func (l *Inductor) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	g, _ := l.companion(ctx)
	s.StampConductance(l.ExtNodes[0], l.ExtNodes[1], g)
}

func (l *Inductor) StartIteration(_ []float64, ctx *solver.StepContext) {
	g, rl := l.companion(ctx)
	l.compG = g
	if ctx.IsDC || ctx.Dt <= 0 {
		l.iEq = 0
		return
	}
	if ctx.Options.Integration == solver.IntegrationTrapezoidal {
		rdc := l.effectiveRDC(ctx.Options)
		vLPrev := l.prevV - rdc*l.prevI
		l.iEq = g * (rl*l.prevI + vLPrev)
	} else {
		l.iEq = (g * rl) * l.prevI
	}
}

func (l *Inductor) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if ctx.IsDC || ctx.Dt <= 0 || l.iEq == 0 {
		return
	}
	s.StampCurrentSource(l.ExtNodes[0], l.ExtNodes[1], l.iEq)
}

func (l *Inductor) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if l.IsIsol {
		l.prevV, l.prevI = 0, 0
		return solver.ElementState{ID: l.CompID, Type: l.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, l.ExtNodes[0]) - NodeVolt(v, l.ExtNodes[1])
	cur := l.compG*vd + l.iEq
	if ctx.UpdateCompanion {
		l.prevI = cur
		l.prevV = vd
	}
	return solver.ElementState{
		ID: l.CompID, Type: l.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2,
	}
}

func (l *Inductor) Reset()          { l.prevV, l.prevI, l.iEq = 0, 0, 0 }
func (l *Inductor) SaveMemory() any { return reactiveMem{prevV: l.prevV, prevI: l.prevI} }
func (l *Inductor) RestoreMemory(m any) {
	if rm, ok := m.(reactiveMem); ok {
		l.prevV, l.prevI = rm.prevV, rm.prevI
	}
}
func (l *Inductor) TopologySignature() string {
	return fmt.Sprintf("L:%d:%d:%.6g:%.6g", l.ExtNodes[0], l.ExtNodes[1], l.Inductance, l.RDC)
}
