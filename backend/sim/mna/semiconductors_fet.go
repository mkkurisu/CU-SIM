package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const fetChannelG0 = 1e-12

func isFETType(t string) bool {
	return t == "jfet_n" || t == "jfet_p" || t == "mosfet_n" || t == "mosfet_p"
}

func isBJTType(t string) bool {
	return t == "bjt_npn" || t == "bjt_pnp"
}

func parseFETParams(c models.Component, el *Elem) {
	el.pol = 1.0
	if c.Type == "jfet_p" || c.Type == "mosfet_p" {
		el.pol = -1.0
	}
	if c.Type == "jfet_n" || c.Type == "jfet_p" {
		el.idss = propFloatPos(c, "idss", 0.008)
		el.vp = propFloatAny(c, "vp", -4.0*el.pol)
		vpAbs := math.Max(0.1, math.Abs(el.vp))
		el.k = el.idss / (vpAbs * vpAbs)
		el.vtEff = -vpAbs
		el.gGate = fetGateG
		return
	}
	el.mosfetMode = propString(c, "mosfetMode", "enhancement")
	el.bodyDiode = propBool(c, "bodyDiode", false)
	el.gGate = fetGateG
	if el.mosfetMode == "depletion" {
		el.idss = propFloatPos(c, "idss", 0.008)
		el.vp = propFloatAny(c, "vp", -4.0*el.pol)
		vpAbs := math.Max(0.1, math.Abs(el.vp))
		el.k = el.idss / (vpAbs * vpAbs)
		el.vtEff = -vpAbs
	} else {
		el.vt = propFloatAny(c, "vt", 2.0*el.pol)
		el.vtEff = el.pol * el.vt
		el.k = propFloatPos(c, "k", 0.0005)
	}
}

type fetEval struct {
	iD       float64
	gm       float64
	gds      float64
	gdsTotal float64
	iBody    float64
	gBody    float64
	iGS      float64
	gGS      float64
	iGD      float64
	gGD      float64
	reversed bool
	vgsEff   float64
	vdsEff   float64
	region   string
}

func evalFET(el Elem, vgs, vds float64) fetEval {
	res := fetEval{region: "Kesim"}
	vgsEff, vdsEff := vgs, vds
	if vds < 0 {
		res.reversed = true
		vgsEff = vgs - vds
		vdsEff = -vds
	}
	res.vgsEff = vgsEff
	res.vdsEff = vdsEff

	vgsCh := vgsEff
	clampedVgs := false
	if isJFETType(el.compType) && vgsCh > jfetMaxVgs {
		vgsCh = jfetMaxVgs
		clampedVgs = true
	}

	vov := math.Min(100.0, vgsCh-el.vtEff)
	if vov > 0 {
		if vdsEff < vov {
			res.region = "Ohmik"
			res.iD = el.k * (2.0*vov*vdsEff - vdsEff*vdsEff)
			if !clampedVgs {
				res.gm = 2.0 * el.k * vdsEff
			}
			res.gds = 2.0 * el.k * (vov - vdsEff)
		} else {
			res.region = "Doyum"
			res.iD = el.k * vov * vov
			if !clampedVgs {
				res.gm = 2.0 * el.k * vov
			}
			res.gds = 0
		}
	}
	res.gdsTotal = res.gds + fetChannelG0
	if el.bodyDiode {
		res.iBody, res.gBody = evalShockleyJunction(-vds, defaultIsSi, 1.0)
	}
	if isJFETType(el.compType) {
		res.iGS, res.gGS = evalJFETGateDiode(vgs)
		res.iGD, res.gGD = evalJFETGateDiode(vgs - vds)
	}
	return res
}

func stampFETMatrix(a []float64, dim int, el Elem) {
	if el.isolated {
		return
	}
	nG, nD, nS := el.n0, el.n1, el.n2
	stampConductance(a, dim, nG, nS, el.gGate)
	ev := evalFET(el, el.v1Op, el.v2Op)

	nTop, nBot := nD, nS
	if ev.reversed {
		nTop, nBot = nS, nD
	}
	stampConductance(a, dim, nTop, nBot, ev.gdsTotal)
	addMatEntry(a, dim, nTop, nG, ev.gm)
	addMatEntry(a, dim, nTop, nBot, -ev.gm)
	addMatEntry(a, dim, nBot, nG, -ev.gm)
	addMatEntry(a, dim, nBot, nBot, ev.gm)
	if el.bodyDiode {
		stampConductance(a, dim, nS, nD, ev.gBody)
	}
	if isJFETType(el.compType) {
		stampConductance(a, dim, nG, nS, ev.gGS)
		stampConductance(a, dim, nG, nD, ev.gGD)
	}
}

func stampFETRHS(z []float64, el Elem) {
	if el.isolated {
		return
	}
	vgs, vds := el.v1Op, el.v2Op
	ev := evalFET(el, vgs, vds)
	iChLin := ev.iD + fetChannelG0*ev.vdsEff
	iEqCh := el.pol * (ev.gm*ev.vgsEff + ev.gdsTotal*ev.vdsEff - iChLin)
	if ev.reversed {
		addCurrentSource(z, el.n2, el.n1, iEqCh)
	} else {
		addCurrentSource(z, el.n1, el.n2, iEqCh)
	}
	if el.bodyDiode {
		vBody := -vds
		iEqBody := el.pol * (ev.gBody*vBody - ev.iBody)
		addCurrentSource(z, el.n2, el.n1, iEqBody)
	}
	if isJFETType(el.compType) {
		vgd := vgs - vds
		addCurrentSource(z, el.n0, el.n2, el.pol*(ev.gGS*vgs-ev.iGS))
		addCurrentSource(z, el.n0, el.n1, el.pol*(ev.gGD*vgd-ev.iGD))
	}
}

func clampDelta(vNew, vOld, maxStep float64) float64 {
	if math.IsNaN(vNew) || math.IsInf(vNew, 0) {
		return vOld
	}
	d := vNew - vOld
	if d > maxStep {
		return vOld + maxStep
	}
	if d < -maxStep {
		return vOld - maxStep
	}
	return vNew
}

func updateFETNR(x []float64, el *Elem, iter int) bool {
	if el.isolated {
		el.v1Op, el.v2Op = 0, 0
		return false
	}
	vgsRaw := el.pol * (nodeVolt(x, el.n0) - nodeVolt(x, el.n2))
	vdsRaw := el.pol * (nodeVolt(x, el.n1) - nodeVolt(x, el.n2))
	vgsLim := clampDelta(vgsRaw, el.v1Op, 2.0)
	vdsLim := clampDelta(vdsRaw, el.v2Op, 5.0)
	if isJFETType(el.compType) {
		vCrit := vtThermal * math.Log(vtThermal/(math.Sqrt2*defaultIsSi))
		if vgsRaw > 0.5 {
			vgsLim = pnjlim(vgsRaw, el.v1Op, vtThermal, vCrit)
		}
		vgdRaw := vgsRaw - vdsRaw
		vgdOld := el.v1Op - el.v2Op
		if vgdRaw > 0.5 {
			vgdNew := pnjlim(vgdRaw, vgdOld, vtThermal, vCrit)
			vdsLim = clampDelta(vgsLim-vgdNew, el.v2Op, 5.0)
		}
	}
	if el.bodyDiode && -vdsRaw > 0.5 {
		vCrit := vtThermal * math.Log(vtThermal/(math.Sqrt2*defaultIsSi))
		vBodyNew := pnjlim(-vdsRaw, -el.v2Op, vtThermal, vCrit)
		vdsLim = -vBodyNew
	}
	alpha := 1.0
	if iter >= 50 {
		alpha = 0.25
	} else if iter >= 20 {
		alpha = 0.5
	}
	vgsNew := el.v1Op + alpha*(vgsLim-el.v1Op)
	vdsNew := el.v2Op + alpha*(vdsLim-el.v2Op)
	changed := math.Abs(vgsNew-el.v1Op) > 1e-6 || math.Abs(vdsNew-el.v2Op) > 1e-6 ||
		math.Abs(vgsRaw-vgsNew) > 1e-6 || math.Abs(vdsRaw-vdsNew) > 1e-6
	el.v1Op = vgsNew
	el.v2Op = vdsNew
	return changed
}

func commitFET(x []float64, el *Elem) {
	vG, vD, vS := nodeVolt(x, el.n0), nodeVolt(x, el.n1), nodeVolt(x, el.n2)
	vgsPol := el.pol * (vG - vS)
	vdsPol := el.pol * (vD - vS)
	el.v1Op = vgsPol
	el.v2Op = vdsPol

	ev := evalFET(*el, vgsPol, vdsPol)
	iGSPhys, iGDPhys := 0.0, 0.0
	if isJFETType(el.compType) {
		iGSPhys = el.pol * ev.iGS
		iGDPhys = el.pol * ev.iGD
	}
	iG := el.gGate*(vG-vS) + iGSPhys + iGDPhys
	iChannel := ev.iD + fetChannelG0*ev.vdsEff
	if ev.reversed {
		iChannel = -iChannel
	}
	iBodySigned := 0.0
	if el.bodyDiode {
		iBodySigned = -el.pol * ev.iBody
	}
	iD := el.pol*iChannel + iBodySigned - iGDPhys
	iS := -(iG + iD)

	vgsRep := vG - vS
	vdsRep := vD - vS
	iDRep := iD
	iSRep := -iS
	if ev.reversed && ev.region != "Kesim" {
		vgsRep = vG - vD
		vdsRep = vS - vD
		iDRep = el.pol * (ev.iD + fetChannelG0*ev.vdsEff)
		iSRep = iDRep
	}
	el.voltInst = vdsRep
	el.curInst = iDRep
	el.powerInst = vdsRep * iDRep
	el.pinCur = [3]float64{iG, iD, iS}
	el.conducting = ev.region != "Kesim"
	el.semiState = models.SemiState{
		Region: ev.region,
		V1:     vgsRep,
		V2:     vdsRep,
		I1:     iG,
		I2:     iDRep,
		I3:     iSRep,
		Gm:     ev.gm,
		Power:  math.Abs(vdsRep * iDRep),
	}
}
