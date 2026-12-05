package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func compLocalToWorld(c models.Component, lx, ly float64) (float64, float64) {
	rot := math.Mod(math.Mod(c.Rotation, 360.0)+360.0, 360.0)
	rad := rot * math.Pi / 180.0
	cos, sin := math.Cos(rad), math.Sin(rad)
	if math.Abs(math.Mod(rot, 90.0)) < 1e-6 {
		cos, sin = math.Round(cos), math.Round(sin)
	}
	return c.X + lx*cos - ly*sin, c.Y + lx*sin + ly*cos
}

func pinWorldPos(c models.Component, p models.Pin) (float64, float64) {
	return compLocalToWorld(c, p.RelX, p.RelY)
}

func wiresConnect(a, b models.Wire) bool {
	return pointOnSegment(a.X1, a.Y1, b.X1, b.Y1, b.X2, b.Y2) ||
		pointOnSegment(a.X2, a.Y2, b.X1, b.Y1, b.X2, b.Y2) ||
		pointOnSegment(b.X1, b.Y1, a.X1, a.Y1, a.X2, a.Y2) ||
		pointOnSegment(b.X2, b.Y2, a.X1, a.Y1, a.X2, a.Y2)
}

func pointOnSegment(px, py, x1, y1, x2, y2 float64) bool {
	minX, maxX := math.Min(x1, x2)-geomEps, math.Max(x1, x2)+geomEps
	minY, maxY := math.Min(y1, y2)-geomEps, math.Max(y1, y2)+geomEps
	if px < minX || px > maxX || py < minY || py > maxY {
		return false
	}
	dx, dy := x2-x1, y2-y1
	length := math.Hypot(dx, dy)
	if length <= geomEps {
		return math.Hypot(px-x1, py-y1) <= geomEps
	}
	return (math.Abs((px-x1)*dy-(py-y1)*dx) / length) <= geomEps
}

func computeLeadSeg(c models.Component, pinIdx int) leadSeg {
	axis, sign, edge := leadExitSpec(c.Type, len(c.Pins), pinIdx)
	if axis == 0 {
		return leadSeg{}
	}
	pin := c.Pins[pinIdx]
	if axis == 'x' && pin.RelX*sign <= edge+2 {
		return leadSeg{}
	}
	if axis == 'y' && pin.RelY*sign <= edge+2 {
		return leadSeg{}
	}
	tx, ty := compLocalToWorld(c, pin.RelX, pin.RelY)
	lx, ly := pin.RelX, pin.RelY
	if axis == 'x' {
		lx = sign * edge
	} else {
		ly = sign * edge
	}
	ix, iy := compLocalToWorld(c, lx, ly)
	return leadSeg{tipX: tx, tipY: ty, innerX: ix, innerY: iy, valid: true}
}

func leadExitSpec(compType string, pinCount, pinIdx int) (byte, float64, float64) {
	if pinIdx < 0 || pinIdx >= pinCount {
		return 0, 0, 0
	}
	if compType == "gnd" || compType == "ground_pe" {
		return 'y', -1, 2
	}
	if pinCount != 2 {
		return 0, 0, 0
	}
	edge := 12.0
	switch compType {
	case "dc_source", "ac_source":
		edge = 18
	case "resistor", "inductor", "ammeter", "voltmeter":
		edge = 20
	case "capacitor":
		edge = 5
	case "switch_spst":
		edge = 14
	}
	sign := 1.0
	if pinIdx == 0 {
		sign = -1
	}
	return 'x', sign, edge
}
