package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const (
	bjtBetaR = 1.0
	bjtLeakG = 1e-12
	bjtCE0G  = 1e-12
)

func parseBJTParams(c models.Component, el *Elem) {
	el.pol = 1.0
	if c.Type == "bjt_pnp" {
		el.pol = -1.0
	}
	el.beta = math.Max(1.0, propFloatPos(c, "beta", 100.0))
	el.vf = math.Max(0.1, propFloatPos(c, "vbeOn", 0.7))
	el.vceSat = math.Max(0.02, propFloatPos(c, "vceSat", 0.3))
	el.pMax = propFloatPos(c, "pcMax", 0.5)
}

func bjtTransportIs(el Elem) (float64, float64) {
	iSF := 1.5e-3 * math.Exp(-el.vf/vtThermal)
	vbcOn := math.Max(0.05, el.vf-el.vceSat)
	iSR := 0.4e-3 * math.Exp(-vbcOn/vtThermal)
	return math.Max(1e-20, iSF), math.Max(1e-20, iSR)
}

func evalExpCore(v, is, vt float64) (float64, float64) {
	vLin := vt * math.Log(math.Max(10.0, 50.0/math.Max(1e-20, is)))
	if v <= vLin {
		arg := v / vt
		if arg < -80 {
			return -is, 0
		}
		ex := math.Exp(arg)
		return is * (ex - 1.0), (is / vt) * ex
	}
	exMax := math.Exp(vLin / vt)
	gMax := (is / vt) * exMax
	iMax := is * (exMax - 1.0)
	return iMax + gMax*(v-vLin), gMax
}

func evalBJT(el Elem, vbe, vbc float64) (iB, iC, iE, gPi, gMu, gF, gR float64) {
	iSF, iSR := bjtTransportIs(el)
	iF, gFVal := evalExpCore(vbe, iSF, vtThermal)
	iR, gRVal := evalExpCore(vbc, iSR, vtThermal)
	gF = gFVal
	gR = gRVal
	gPi = gF/el.beta + bjtLeakG
	gMu = gR/bjtBetaR + bjtLeakG
	vce := vbe - vbc
	iB = el.pol * (iF/el.beta + iR/bjtBetaR + bjtLeakG*(vbe+vbc))
	iC = el.pol * (iF - (1.0+1.0/bjtBetaR)*iR - bjtLeakG*vbc + bjtCE0G*vce)
	iE = -(iB + iC)
	return iB, iC, iE, gPi, gMu, gF, gR
}

func addMatEntry(a []float64, dim, rNode, cNode int, val float64) {
	if rNode > 0 && cNode > 0 {
		a[(rNode-1)*dim+(cNode-1)] += val
	}
}

func addNodeRHS(z []float64, node int, val float64) {
	if node > 0 {
		z[node-1] += val
	}
}

func stampBJTMatrix(a []float64, dim int, el Elem) {
	if el.isolated {
		return
	}
	_, _, _, gPi, gMu, gF, gR := evalBJT(el, el.v1Op, el.v2Op)
	nB, nC, nE := el.n0, el.n1, el.n2
	addMatEntry(a, dim, nB, nB, gPi+gMu)
	addMatEntry(a, dim, nB, nC, -gMu)
	addMatEntry(a, dim, nB, nE, -gPi)

	addMatEntry(a, dim, nC, nB, gF-gR-gMu)
	addMatEntry(a, dim, nC, nC, gR+gMu+bjtCE0G)
	addMatEntry(a, dim, nC, nE, -gF-bjtCE0G)

	addMatEntry(a, dim, nE, nB, gR-gF-gPi)
	addMatEntry(a, dim, nE, nC, -gR-bjtCE0G)
	addMatEntry(a, dim, nE, nE, gF+gPi+bjtCE0G)
}

func stampBJTRHS(z []float64, el Elem) {
	if el.isolated {
		return
	}
	vbe, vbc := el.v1Op, el.v2Op
	vce := vbe - vbc
	iB, iC, _, gPi, gMu, gF, gR := evalBJT(el, vbe, vbc)
	iEqB := el.pol*(gPi*vbe+gMu*vbc) - iB
	iEqC := el.pol*(gF*vbe-(gR+gMu)*vbc+bjtCE0G*vce) - iC
	iEqE := -(iEqB + iEqC)
	addNodeRHS(z, el.n0, iEqB)
	addNodeRHS(z, el.n1, iEqC)
	addNodeRHS(z, el.n2, iEqE)
}

func limitBJTJunction(vRaw, vOld, vt, vCrit float64) float64 {
	if math.IsNaN(vRaw) || math.IsInf(vRaw, 0) {
		return vOld
	}
	vLim := pnjlim(vRaw, vOld, vt, vCrit)
	if vOld < vCrit-4.0*vt && vLim > vCrit+2.0*vt {
		vLim = vCrit + 2.0*vt
	}
	if vOld > 0.15 && vLim < vOld-0.15 {
		return vOld - 0.15
	}
	return clampDelta(vLim, vOld, 5.0)
}

func updateBJTNR(x []float64, el *Elem, iter int) bool {
	if el.isolated {
		el.v1Op, el.v2Op = 0, 0
		return false
	}
	vbeRaw := el.pol * (nodeVolt(x, el.n0) - nodeVolt(x, el.n2))
	vbcRaw := el.pol * (nodeVolt(x, el.n0) - nodeVolt(x, el.n1))
	iSF, iSR := bjtTransportIs(*el)
	vCritF := vtThermal * math.Log(vtThermal/(math.Sqrt2*iSF))
	vCritR := vtThermal * math.Log(vtThermal/(math.Sqrt2*iSR))
	vbeLim := limitBJTJunction(vbeRaw, el.v1Op, vtThermal, vCritF)
	vbcLim := limitBJTJunction(vbcRaw, el.v2Op, vtThermal, vCritR)

	alpha := 1.0
	if iter >= 40 {
		alpha = 0.25
	} else if iter >= 12 {
		alpha = 0.5
	}
	vbeNew := el.v1Op + alpha*(vbeLim-el.v1Op)
	vbcNew := el.v2Op + alpha*(vbcLim-el.v2Op)

	changed := math.Abs(vbeNew-el.v1Op) > 1e-7 || math.Abs(vbcNew-el.v2Op) > 1e-7 ||
		math.Abs(vbeRaw-vbeNew) > 1e-6 || math.Abs(vbcRaw-vbcNew) > 1e-6
	el.v1Op = vbeNew
	el.v2Op = vbcNew
	return changed
}

func commitBJT(x []float64, el *Elem) {
	vB, vC, vE := nodeVolt(x, el.n0), nodeVolt(x, el.n1), nodeVolt(x, el.n2)
	vbePol := el.pol * (vB - vE)
	vbcPol := el.pol * (vB - vC)
	vcePol := el.pol * (vC - vE)
	if !math.IsNaN(vbePol) && !math.IsInf(vbePol, 0) {
		if math.Abs(vbePol-el.v1Op) <= 0.05 {
			el.v1Op = vbePol
		} else {
			iSF, _ := bjtTransportIs(*el)
			vCritF := vtThermal * math.Log(vtThermal/(math.Sqrt2*iSF))
			el.v1Op = limitBJTJunction(vbePol, el.v1Op, vtThermal, vCritF)
		}
	}
	if !math.IsNaN(vbcPol) && !math.IsInf(vbcPol, 0) {
		if math.Abs(vbcPol-el.v2Op) <= 0.05 {
			el.v2Op = vbcPol
		} else {
			_, iSR := bjtTransportIs(*el)
			vCritR := vtThermal * math.Log(vtThermal/(math.Sqrt2*iSR))
			el.v2Op = limitBJTJunction(vbcPol, el.v2Op, vtThermal, vCritR)
		}
	}

	iB, iC, iE, _, _, _, _ := evalBJT(*el, vbePol, vbcPol)
	vbe := vB - vE
	vce := vC - vE
	el.voltInst = vce
	el.curInst = iC
	el.powerInst = vce * iC
	el.pinCur = [3]float64{iB, iC, iE}

	region := "Kesim"
	if el.pol*iC > 1e-6 || el.pol*iB > 1e-7 {
		if math.Abs(vce) <= el.vceSat+0.05 || (vcePol <= el.vceSat+0.15 && vbcPol >= el.vf-el.vceSat-0.04) {
			region = "Doyum"
		} else {
			region = "Aktif"
		}
	}
	el.conducting = region != "Kesim"
	pwr := math.Abs(vce * iC)
	el.semiState = models.SemiState{
		Region:   region,
		V1:       vbe,
		V2:       vce,
		I1:       iB,
		I2:       iC,
		I3:       -iE,
		Power:    pwr,
		Overload: el.pMax > 0 && pwr > el.pMax,
	}
}
