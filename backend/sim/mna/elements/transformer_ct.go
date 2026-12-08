// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type xformerCTMem struct {
	iPrev [3]float64
}

// TransformerCT implements a 5-pin center-tapped transformer ("transformer_ct")
// based on Falstad TappedTransformerElm.java, with galvanically isolated primary/secondary.
// Pins: [0]=P1, [1]=P2 (primary), [2]=S1, [3]=CT, [4]=S2 (secondary).
type TransformerCT struct {
	BaseElement
	TurnsRatio float64 // Total N1 / N_sec_total (default 10:1 -> each half is N1 / (2a))
	LPrimary   float64 // Primary magnetizing inductance H (default 4 H)
	Coupling   float64 // 0 = auto per FidelityMode
	RPrimary   float64 // Primary winding resistance (Ohm, realistic mode)
	RSecondary float64 // Total secondary winding resistance (Ohm, split across halves)

	y     [3][3]float64
	iPrev [3]float64
	ieq   [3]float64
}

// NewTransformerCT constructs a center-tapped transformer for full-wave rectifier circuits.
func NewTransformerCT(id string, p1, p2, s1, ct, s2 int) *TransformerCT {
	return &TransformerCT{
		BaseElement: BaseElement{CompID: id, CompType: "transformer_ct", ExtNodes: []int{p1, p2, s1, ct, s2}},
		TurnsRatio:  10.0,
		LPrimary:    4.0,
	}
}

func (t *TransformerCT) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{
		{t.ExtNodes[0], t.ExtNodes[1]},
		{t.ExtNodes[2], t.ExtNodes[3]},
		{t.ExtNodes[3], t.ExtNodes[4]},
	}
}

func (t *TransformerCT) inductanceAndRes(opts solver.SolverOptions) (l [3][3]float64, r [3]float64) {
	a := math.Max(1e-3, t.TurnsRatio)
	l1 := math.Max(1e-4, t.LPrimary)
	l2 := l1 / (4.0 * a * a)
	k := t.Coupling
	if k <= 0 {
		if opts.Assumption == solver.AssumptionRealistic {
			k = 0.995
		} else {
			k = 0.9999
		}
	}
	k = math.Min(0.99999, math.Max(0.01, k))
	m12 := k * l1 / (2.0 * a)
	m23 := k * l2
	l = [3][3]float64{
		{l1, m12, m12},
		{m12, l2, m23},
		{m12, m23, l2},
	}
	if opts.Assumption == solver.AssumptionRealistic {
		r1 := t.RPrimary
		if r1 <= 0 {
			r1 = 10.0
		}
		rs := t.RSecondary
		if rs <= 0 {
			rs = 0.5
		}
		r = [3]float64{r1, 0.5 * rs, 0.5 * rs}
	}
	return l, r
}

func invert3x3Sym(z [3][3]float64) [3][3]float64 {
	c00 := z[1][1]*z[2][2] - z[1][2]*z[2][1]
	c01 := -(z[1][0]*z[2][2] - z[1][2]*z[2][0])
	c02 := z[1][0]*z[2][1] - z[1][1]*z[2][0]
	c11 := z[0][0]*z[2][2] - z[0][2]*z[2][0]
	c12 := -(z[0][0]*z[2][1] - z[0][1]*z[2][0])
	c22 := z[0][0]*z[1][1] - z[0][1]*z[1][0]
	det := z[0][0]*c00 + z[0][1]*c01 + z[0][2]*c02
	if math.Abs(det) < 1e-24 {
		det = 1e-24
	}
	inv := 1.0 / det
	return [3][3]float64{
		{c00 * inv, c01 * inv, c02 * inv},
		{c01 * inv, c11 * inv, c12 * inv},
		{c02 * inv, c12 * inv, c22 * inv},
	}
}

func (t *TransformerCT) computeAdmittance(ctx *solver.StepContext) (y, l [3][3]float64) {
	l, r := t.inductanceAndRes(ctx.Options)
	if ctx.IsDC || ctx.Dt <= 0 {
		y[0][0] = 1.0 / math.Max(1e-3, r[0])
		y[1][1] = 1.0 / math.Max(1e-3, r[1])
		y[2][2] = 1.0 / math.Max(1e-3, r[2])
		return y, l
	}
	var z [3][3]float64
	invDt := 1.0 / ctx.Dt
	for i := 0; i < 3; i++ {
		for j := 0; j < 3; j++ {
			z[i][j] = l[i][j] * invDt
		}
		z[i][i] += r[i]
	}
	return invert3x3Sym(z), l
}

func (t *TransformerCT) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	if t.IsIsol {
		return
	}
	y, _ := t.computeAdmittance(ctx)
	pairs := [3][2]int{
		{t.ExtNodes[0], t.ExtNodes[1]},
		{t.ExtNodes[2], t.ExtNodes[3]},
		{t.ExtNodes[3], t.ExtNodes[4]},
	}
	for i := 0; i < 3; i++ {
		s.StampConductance(pairs[i][0], pairs[i][1], y[i][i])
		for j := 0; j < 3; j++ {
			if i != j && y[i][j] != 0 {
				s.StampVCCS(pairs[i][0], pairs[i][1], pairs[j][0], pairs[j][1], y[i][j])
			}
		}
	}
}

func (t *TransformerCT) StartIteration(_ []float64, ctx *solver.StepContext) {
	y, l := t.computeAdmittance(ctx)
	t.y = y
	if ctx.IsDC || ctx.Dt <= 0 {
		t.ieq = [3]float64{}
		return
	}
	invDt := 1.0 / ctx.Dt
	var b [3]float64
	for i := 0; i < 3; i++ {
		for j := 0; j < 3; j++ {
			b[i] += l[i][j] * invDt * t.iPrev[j]
		}
	}
	for i := 0; i < 3; i++ {
		t.ieq[i] = y[i][0]*b[0] + y[i][1]*b[1] + y[i][2]*b[2]
	}
}

func (t *TransformerCT) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	if t.IsIsol || ctx.IsDC || ctx.Dt <= 0 {
		return
	}
	s.StampCurrentSource(t.ExtNodes[0], t.ExtNodes[1], t.ieq[0])
	s.StampCurrentSource(t.ExtNodes[2], t.ExtNodes[3], t.ieq[1])
	s.StampCurrentSource(t.ExtNodes[3], t.ExtNodes[4], t.ieq[2])
}

func (t *TransformerCT) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if t.IsIsol {
		t.iPrev = [3]float64{}
		return solver.ElementState{ID: t.CompID, Type: t.CompType, NumPins: 5}
	}
	p1, p2, s1, ct, s2 := t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ExtNodes[3], t.ExtNodes[4]
	vw := [3]float64{
		NodeVolt(v, p1) - NodeVolt(v, p2),
		NodeVolt(v, s1) - NodeVolt(v, ct),
		NodeVolt(v, ct) - NodeVolt(v, s2),
	}
	var iw [3]float64
	for i := 0; i < 3; i++ {
		iw[i] = t.y[i][0]*vw[0] + t.y[i][1]*vw[1] + t.y[i][2]*vw[2] + t.ieq[i]
	}
	if ctx.UpdateCompanion {
		t.iPrev = iw
	}
	reg := "İdeal Kuplaj"
	if ctx.Options.Assumption == solver.AssumptionRealistic {
		reg = "Gerçekçi Kuplaj"
	}
	loss := math.Max(0, vw[0]*iw[0]+vw[1]*iw[1]+vw[2]*iw[2])
	return solver.ElementState{
		ID: t.CompID, Type: t.CompType, Voltage: vw[1], Current: -iw[1], Power: vw[0] * iw[0],
		PinCurrents: [6]float64{iw[0], -iw[0], iw[1], iw[2] - iw[1], -iw[2]},
		NumPins:     5, Conducting: math.Abs(vw[0]) > 1e-3, HasSemi: true,
		Semi: &solver.SemiTelemetry{
			Region: reg, V1: vw[0], V2: vw[1] + vw[2], I1: iw[0], I2: -iw[1], I3: iw[2], Power: loss,
		},
	}
}

func (t *TransformerCT) Reset()          { t.iPrev, t.ieq = [3]float64{}, [3]float64{} }
func (t *TransformerCT) SaveMemory() any { return xformerCTMem{iPrev: t.iPrev} }
func (t *TransformerCT) RestoreMemory(mem any) {
	if m, ok := mem.(xformerCTMem); ok {
		t.iPrev = m.iPrev
	}
}
func (t *TransformerCT) TopologySignature() string {
	return fmt.Sprintf("XFCT:%d:%d:%d:%d:%d:%.4g:%.4g:%.5g:%.4g:%.4g",
		t.ExtNodes[0], t.ExtNodes[1], t.ExtNodes[2], t.ExtNodes[3], t.ExtNodes[4],
		t.TurnsRatio, t.LPrimary, t.Coupling, t.RPrimary, t.RSecondary)
}
