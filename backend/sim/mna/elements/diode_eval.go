// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

func (d *Diode) effectiveRs(opts solver.SolverOptions) float64 {
	if opts.Assumption != solver.AssumptionRealistic {
		return 0
	}
	if d.Rs > 0 {
		return d.Rs
	}
	if opts.Parasitics.EnableFiniteROn {
		return math.Max(0, opts.Parasitics.DefaultDiodeRs)
	}
	return 0
}

func evalShockleyWithRs(v, is, eta, rs float64) (float64, float64) {
	if rs <= 0 {
		return EvalShockley(v, is, eta, DiodeRevG, DiodeSubG)
	}
	vj := v
	if v > 0.7 {
		vj = 0.7
	}
	for k := 0; k < 5; k++ {
		iJ, gJ := EvalShockley(vj, is, eta, DiodeRevG, DiodeSubG)
		f := vj + rs*iJ - v
		if math.Abs(f) < 1e-11 {
			break
		}
		df := 1.0 + rs*gJ
		step := -f / df
		if step > 0.1 {
			step = 0.1
		} else if step < -0.1 {
			step = -0.1
		}
		vj += step
	}
	iJ, gJ := EvalShockley(vj, is, eta, DiodeRevG, DiodeSubG)
	return iJ, gJ / (1.0 + rs*gJ)
}

func (d *Diode) zenerOffset() float64 {
	vz := math.Max(0.1, d.Vz)
	return vz - math.Log(0.005/math.Max(1e-20, d.SatCur)+1.0)*VtThermal
}

func (d *Diode) evalZener(v float64, opts solver.SolverOptions) (float64, float64, int8) {
	if d.IsOpenPin || d.IsIsol {
		return DiodeOpenG * v, DiodeOpenG, 0
	}
	if opts.Assumption == solver.AssumptionRealistic && d.Zz <= 0.1 {
		iFwd, gFwd := EvalShockley(v, d.SatCur, d.Eta, DiodeRevG, DiodeSubG)
		zOff := d.zenerOffset()
		iRev, gRev := EvalShockley(-v-zOff, d.SatCur, 1.0, 0, 0)
		iTot := iFwd - iRev
		gTot := gFwd + gRev
		reg := int8(0)
		if v <= -d.Vz+0.1 && iTot < -1e-5 {
			reg = 2
		} else if iTot > 1e-6 {
			reg = 1
		}
		return iTot, gTot, reg
	}
	if v <= -d.Vz {
		gZ := 1.0 / math.Max(1e-3, d.Zz)
		return -DiodeRevG*d.Vz + gZ*(v+d.Vz), gZ, 2
	}
	if v < 0 {
		return DiodeRevG * v, DiodeRevG, 0
	}
	if v < d.Vf {
		return DiodeSubG * v, DiodeSubG, 0
	}
	return DiodeSubG*d.Vf + DiodePracticalOnG*(v-d.Vf), DiodePracticalOnG, 1
}

func (d *Diode) evalIV(v float64, opts solver.SolverOptions) (float64, float64, int8) {
	if d.IsOpenPin || d.IsIsol {
		return DiodeOpenG * v, DiodeOpenG, 0
	}
	if d.CompType == "zener_diode" {
		return d.evalZener(v, opts)
	}
	if d.CompType == "led" {
		if v < 0 {
			return DiodeRevG * v, DiodeRevG, -1
		}
		if v < d.Vf {
			return DiodeSubG * v, DiodeSubG, 0
		}
		return DiodeSubG*d.Vf + LedOnG*(v-d.Vf), LedOnG, 1
	}
	switch d.Model {
	case "practical":
		if v < 0 {
			return DiodeRevG * v, DiodeRevG, -1
		}
		if v < d.Vf {
			return DiodeSubG * v, DiodeSubG, 0
		}
		return DiodeSubG*d.Vf + DiodePracticalOnG*(v-d.Vf), DiodePracticalOnG, 1
	case "ideal":
		if v < 0 {
			return DiodeRevG * v, DiodeRevG, -1
		}
		return DiodeIdealOnG * v, DiodeIdealOnG, 1
	case "complete":
		gOn := 1.0 / math.Max(1e-3, d.Rd)
		if v < 0 {
			return DiodeRevG * v, DiodeRevG, -1
		}
		if v < d.Vf {
			return DiodeSubG * v, DiodeSubG, 0
		}
		return DiodeSubG*d.Vf + gOn*(v-d.Vf), gOn, 1
	default: // shockley
		i, g := evalShockleyWithRs(v, math.Max(1e-20, d.SatCur), d.Eta, d.effectiveRs(opts))
		reg := int8(0)
		if i > 1e-6 {
			reg = 1
		} else if v < -0.05 {
			reg = -1
		}
		return i, g, reg
	}
}
