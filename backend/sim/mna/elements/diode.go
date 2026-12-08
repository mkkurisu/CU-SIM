// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

// Diode implements PN junction diodes, LEDs, and Zener diodes (Falstad Diode.java / ZenerElm.java).
type Diode struct {
	BaseElement
	Model  string // "shockley", "practical", "ideal", "complete"
	Vf     float64
	SatCur float64
	Eta    float64
	Rd     float64
	Rs     float64 // Bulk series resistance active in AssumptionRealistic
	Vz     float64
	Zz     float64
	NomCur float64
	PMax   float64
	Cj0    float64 // Phase 2 hook: zero-bias junction capacitance (F)
	Tt     float64 // Phase 2 hook: transit time / reverse recovery tau_rr (s)

	vOp        float64
	conducting bool
	semiRegion int8
}

type diodeMem struct {
	vOp        float64
	conducting bool
	semiRegion int8
}

// NewDiode constructs a diode, LED, or Zener diode (n0=Anode, n1=Cathode).
func NewDiode(id, kind string, nAnode, nCathode int) *Diode {
	d := &Diode{
		BaseElement: BaseElement{CompID: id, CompType: kind, ExtNodes: []int{nAnode, nCathode}},
		Model:       "shockley",
		Vf:          0.7,
		Eta:         1.0,
		SatCur:      DefaultIsSi,
		Rd:          10.0,
		Vz:          5.1,
		Zz:          5.0,
		NomCur:      0.02,
		PMax:        0.5,
	}
	if kind == "led" {
		d.Vf = 2.0
	}
	return d
}

// CalibrateSatCur derives saturation current from Vf and Eta if SatCur was not explicitly set.
func (d *Diode) CalibrateSatCur() {
	if math.Abs(d.Vf-0.7) < 1e-4 && math.Abs(d.Eta-1.0) < 1e-4 {
		d.SatCur = DefaultIsSi
		return
	}
	d.SatCur = math.Max(1e-20, 2.02e-3*math.Exp(-d.Vf/(math.Max(1e-3, d.Eta)*VtThermal)))
}

func (d *Diode) IsNonLinear() bool     { return true }
func (d *Diode) IsOpenableDiode() bool { return true }
func (d *Diode) ConductiveEdges(map[string]bool) [][2]int {
	return [][2]int{{d.ExtNodes[0], d.ExtNodes[1]}}
}

func (d *Diode) StampLinear(s solver.MatrixStamper, ctx *solver.StepContext) {
	_, g, _ := d.evalIV(d.vOp, ctx.Options)
	s.StampConductance(d.ExtNodes[0], d.ExtNodes[1], g)
}

func (d *Diode) StampStep(s solver.MatrixStamper, ctx *solver.StepContext) {
	i0, g, _ := d.evalIV(d.vOp, ctx.Options)
	s.StampCurrentSource(d.ExtNodes[1], d.ExtNodes[0], g*d.vOp-i0)
}

func (d *Diode) UpdateNR(v []float64, _ []float64, ctx *solver.StepContext) bool {
	if d.IsIsol || d.IsOpenPin {
		changed := d.conducting || d.vOp != 0
		d.ResetNonLinear()
		return changed
	}
	vRaw := NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.ExtNodes[1])
	if (d.CompType == "diode" && (d.Model == "shockley" || d.Model == "")) ||
		(d.CompType == "zener_diode" && ctx.Options.Assumption == solver.AssumptionRealistic && d.Zz <= 0.1) {
		nVt := math.Max(1e-3, d.Eta) * VtThermal
		is := math.Max(1e-20, d.SatCur)
		vCrit := nVt * math.Log(nVt/(math.Sqrt2*is))
		vLim := PNJLim(vRaw, d.vOp, nVt, vCrit)
		if d.CompType == "zener_diode" && vRaw < 0 {
			zOff := d.zenerOffset()
			vzCrit := VtThermal * math.Log(VtThermal/(math.Sqrt2*is))
			vLim = -(PNJLim(-vRaw-zOff, -d.vOp-zOff, VtThermal, vzCrit) + zOff)
		}
		alpha := 1.0
		if ctx.SubIter >= 50 {
			alpha = 0.25
		} else if ctx.SubIter >= 20 {
			alpha = 0.5
		}
		vNew := d.vOp + alpha*(vLim-d.vOp)
		changed := math.Abs(vNew-d.vOp) > 1e-6 || math.Abs(vRaw-vNew) > 1e-6
		d.vOp = vNew
		i, _, reg := d.evalIV(vNew, ctx.Options)
		d.semiRegion = reg
		d.conducting = i > 1e-6 || (d.CompType == "zener_diode" && reg == 2)
		return changed
	}

	_, _, prevReg := d.evalIV(d.vOp, ctx.Options)
	_, _, nextReg := d.evalIV(vRaw, ctx.Options)
	d.conducting = nextReg == 1 || (d.CompType == "zener_diode" && nextReg == 2)
	vClamped := math.Max(-1e4, math.Min(1e4, vRaw))
	changed := prevReg != nextReg || math.Abs(vClamped-d.vOp) > 1e-6
	d.vOp = vClamped
	d.semiRegion = nextReg
	return changed
}

func (d *Diode) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if d.IsIsol {
		d.ResetNonLinear()
		return solver.ElementState{ID: d.CompID, Type: d.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, d.ExtNodes[0]) - NodeVolt(v, d.ExtNodes[1])
	d.vOp = vd
	cur, _, reg := d.evalIV(vd, ctx.Options)
	d.semiRegion = reg
	pwr := math.Abs(vd * cur)

	st := solver.ElementState{
		ID: d.CompID, Type: d.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{cur, -cur}, NumPins: 2,
	}
	switch d.CompType {
	case "zener_diode":
		d.conducting = reg == 1 || reg == 2
		region := "Kesim"
		if reg == 1 {
			region = "İleri İletim"
		} else if reg == 2 {
			region = "Zener Regülasyon"
		}
		st.Conducting = d.conducting
		st.HasSemi = true
		st.Semi = &solver.SemiTelemetry{
			Region: region, V1: vd, I1: cur, Power: pwr, Overload: d.PMax > 0 && pwr > d.PMax,
		}
	case "led":
		d.conducting = cur > 1e-6
		st.Conducting = d.conducting
		if d.conducting {
			st.LedBrightness = math.Min(1.0, math.Pow(cur/math.Max(1e-4, d.NomCur), 0.65))
		}
	default:
		d.conducting = cur > 1e-6
		region := "Kesim"
		if d.conducting {
			region = "İleri İletim"
		}
		st.Conducting = d.conducting
		st.HasSemi = true
		st.Semi = &solver.SemiTelemetry{
			Region: region, V1: vd, I1: cur, Power: pwr, Overload: d.PMax > 0 && pwr > d.PMax,
		}
	}
	return st
}

func (d *Diode) Reset()          { d.ResetNonLinear() }
func (d *Diode) ResetNonLinear() { d.vOp = 0; d.conducting = false; d.semiRegion = 0 }
func (d *Diode) SaveMemory() any {
	return diodeMem{vOp: d.vOp, conducting: d.conducting, semiRegion: d.semiRegion}
}
func (d *Diode) RestoreMemory(m any) {
	if dm, ok := m.(diodeMem); ok {
		d.vOp, d.conducting, d.semiRegion = dm.vOp, dm.conducting, dm.semiRegion
	}
}
func (d *Diode) TopologySignature() string {
	return fmt.Sprintf("D:%s:%d:%d:%s:%.6g:%.6g:%.6g:%.6g",
		d.CompType, d.ExtNodes[0], d.ExtNodes[1], d.Model, d.Vf, d.SatCur, d.Vz, d.Zz)
}
func (d *Diode) StateSignature(map[string]bool) string {
	if d.CompType == "zener_diode" {
		return fmt.Sprintf("Z%d", d.semiRegion)
	}
	if d.conducting {
		return "D"
	}
	return "d"
}
