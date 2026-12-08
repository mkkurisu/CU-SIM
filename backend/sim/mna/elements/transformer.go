// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type xformer1Mem struct {
	i1Prev, i2Prev float64
}

// Transformer1Ph implements a galvanically isolated 1-phase transformer ("transformer_1ph")
// based on Falstad TransformerElm.java, using Backward Euler coupled-inductance inversion.
// Pins: [0]=P1, [1]=P2 (primary), [2]=S1, [3]=S2 (secondary).
type Transformer1Ph struct {
	BaseElement
	TurnsRatio float64 // a = N1 / N2 (default 10:1)
	LPrimary   float64 // Primary magnetizing inductance H (default 4 H)
	Coupling   float64 // 0 = auto per FidelityMode (ideal 0.9999, realistic 0.995)
	RPrimary   float64 // Realistic primary winding resistance (Ohm)
	RSecondary float64 // Realistic secondary winding resistance (Ohm)

	y11, y12, y22  float64
	i1Prev, i2Prev float64
	ieq1, ieq2     float64
}

// NewTransformer1Ph constructs a single-phase step-down/step-up transformer.
func NewTransformer1Ph(id string, p1, p2, s1, s2 int) *Transformer1Ph {
	return &Transformer1Ph{
		BaseElement: BaseElement{CompID: id, CompType: "transformer_1ph", ExtNodes: []int{p1, p2, s1, s2}},
		TurnsRatio:  10.0,
		LPrimary:    4.0,
	}
}

func (t *Transformer1Ph) ConductiveEdges(map[string]bool) [][2]int {
	// Primary and secondary remain galvanically isolated.
	return [][2]int{
		{t.ExtNodes[0], t.ExtNodes[1]},
		{t.ExtNodes[2], t.ExtNodes[3]},
	}
}

func (t *Transformer1Ph) effectiveParams(opts solver.SolverOptions) (a, l1, l2, m, r1, r2 float64) {
	a = math.Max(1e-3, t.TurnsRatio)
	l1 = math.Max(1e-4, t.LPrimary)
	l2 = l1 / (a * a)
	k := t.Coupling
	if k <= 0 {
		if opts.Assumption == solver.AssumptionRealistic {
			k = 0.995
		} else {
			k = 0.9999
		}
	}
	k = math.Min(0.99999, math.Max(0.01, k))
	m = k * l1 / a
	if opts.Assumption == solver.AssumptionRealistic {
		r1 = t.RPrimary
		if r1 <= 0 {
			r1 = 10.0
		}
		r2 = t.RSecondary
		if r2 <= 0 {
			r2 = 0.5
		}
	}
	return a, l1, l2, m, r1, r2
}

func (t *Transformer1Ph) computeAdmittance(ctx *solver.StepContext) (y11, y12, y22, l1, l2, m float64) {
	_, l1, l2, m, r1, r2 := t.effectiveParams(ctx.Options)
	if ctx.IsDC || ctx.Dt <= 0 {
		return 1.0 / math.Max(1e-3, r1), 0, 1.0 / math.Max(1e-3, r2), l1, l2, m
	}
	z11 := r1 + l1/ctx.Dt
	z22 := r2 + l2/ctx.Dt
	z12 := m / ctx.Dt
	det := z11*z22 - z12*z12
	if math.Abs(det) < 1e-18 {
		det = 1e-18
	}
	return z22 / det, -z12 / det, z11 / det, l1, l2, m
}

func (t *Transformer1Ph) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if t.IsIsol {
		return
	}
	y11, y12, y22, _, _, _ := t.computeAdmittance(ctx)
	p1, p2, s1, s2 := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ExtNodes[3]
	s.StampConductance(p1, p2, y11)
	s.StampConductance(s1, s2, y22)
	if y12 != 0 {
		s.StampVCCS(p1, p2, s1, s2, y12)
		s.StampVCCS(s1, s2, p1, p2, y12)
	}
}

func (t *Transformer1Ph) StartIteration(_ []float64, ctx *solver.StepContext) {
	y11, y12, y22, l1, l2, m := t.computeAdmittance(ctx)
	t.y11, t.y12, t.y22 = y11, y12, y22
	if ctx.IsDC || ctx.Dt <= 0 {
		t.ieq1, t.ieq2 = 0, 0
		return
	}
	b1 := (l1/ctx.Dt)*t.i1Prev + (m/ctx.Dt)*t.i2Prev
	b2 := (m/ctx.Dt)*t.i1Prev + (l2/ctx.Dt)*t.i2Prev
	t.ieq1 = y11*b1 + y12*b2
	t.ieq2 = y12*b1 + y22*b2
}

func (t *Transformer1Ph) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if t.IsIsol || ctx.IsDC || ctx.Dt <= 0 {
		return
	}
	s.StampCurrentSource(t.ExtNodes[0], t.ExtNodes[1], t.ieq1)
	s.StampCurrentSource(t.ExtNodes[2], t.ExtNodes[3], t.ieq2)
}

func (t *Transformer1Ph) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if t.IsIsol {
		t.i1Prev, t.i2Prev = 0, 0
		return solver.ElementState{ID: t.CompID, Type: t.CompType, NumPins: 4}
	}
	p1, p2, s1, s2 := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ExtNodes[3]
	v1 := NodeVolt(v, p1) - NodeVolt(v, p2)
	v2 := NodeVolt(v, s1) - NodeVolt(v, s2)
	i1 := t.y11*v1 + t.y12*v2 + t.ieq1
	i2 := t.y12*v1 + t.y22*v2 + t.ieq2
	if ctx.UpdateCompanion {
		t.i1Prev, t.i2Prev = i1, i2
	}
	reg := "İdeal Kuplaj"
	if ctx.Options.Assumption == solver.AssumptionRealistic {
		reg = "Gerçekçi Kuplaj"
	}
	loss := math.Max(0, v1*i1+v2*i2)
	return solver.ElementState{
		ID: t.CompID, Type: t.CompType, Voltage: v2, Current: -i2, Power: v1 * i1,
		PinCurrents: [6]float64{i1, -i1, i2, -i2}, NumPins: 4, Conducting: math.Abs(v1) > 1e-3 || math.Abs(v2) > 1e-3,
		HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: reg, V1: v1, V2: v2, I1: i1, I2: -i2, Power: loss,
		},
	}
}

func (t *Transformer1Ph) Reset()          { t.i1Prev, t.i2Prev, t.ieq1, t.ieq2 = 0, 0, 0, 0 }
func (t *Transformer1Ph) SaveMemory() any { return xformer1Mem{i1Prev: t.i1Prev, i2Prev: t.i2Prev} }
func (t *Transformer1Ph) RestoreMemory(mem any) {
	if m, ok := mem.(xformer1Mem); ok {
		t.i1Prev, t.i2Prev = m.i1Prev, m.i2Prev
	}
}
func (t *Transformer1Ph) TopologySignature() string {
	return fmt.Sprintf("XF1:%d:%d:%d:%d:%.4g:%.4g:%.5g:%.4g:%.4g",
		t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ExtNodes[3],
		t.TurnsRatio, t.LPrimary, t.Coupling, t.RPrimary, t.RSecondary)
}
