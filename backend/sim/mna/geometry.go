package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func compLocalToWorld(c models.Component, lx, ly float64) (float64, float64) {
	if c.Props != nil {
		if fx, ok := c.Props["flipX"].(bool); ok && fx {
			lx = -lx
		}
		if fy, ok := c.Props["flipY"].(bool); ok && fy {
			ly = -ly
		}
	}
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
	return pointOnSegmentEps(px, py, x1, y1, x2, y2, geomEps)
}

func pointOnSegmentEps(px, py, x1, y1, x2, y2, eps float64) bool {
	dx, dy := x2-x1, y2-y1
	lenSq := dx*dx + dy*dy
	if lenSq <= eps*eps {
		return math.Hypot(px-x1, py-y1) <= eps
	}
	t := ((px-x1)*dx + (py-y1)*dy) / lenSq
	if t < 0 {
		t = 0
	} else if t > 1 {
		t = 1
	}
	return math.Hypot(px-(x1+t*dx), py-(y1+t*dy)) <= eps
}

func computeLeadSeg(c models.Component, pinIdx int) leadSeg {
	axis, sign, edge := leadExitSpec(c, pinIdx)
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

func leadExitSpec(c models.Component, pinIdx int) (byte, float64, float64) {
	compType := c.Type
	pinCount := len(c.Pins)
	if pinIdx < 0 || pinIdx >= pinCount {
		return 0, 0, 0
	}
	if compType == "gnd" || compType == "ground_pe" {
		return 'y', -1, 2
	}
	if compType == "potentiometer" && pinCount >= 3 {
		switch pinIdx {
		case 0:
			return 'x', -1, 20
		case 1:
			return 'y', -1, 14
		case 2:
			return 'x', 1, 20
		}
		return 0, 0, 0
	}
	if (compType == "bjt_npn" || compType == "bjt_pnp" || compType == "jfet_n" || compType == "jfet_p" || compType == "mosfet_n" || compType == "mosfet_p") && pinCount >= 3 {
		switch pinIdx {
		case 0:
			return 'x', -1, 16
		case 1, 2:
			relY := c.Pins[pinIdx].RelY
			sign := 1.0
			if relY < 0 {
				sign = -1.0
			} else if relY == 0 {
				isP := compType == "bjt_pnp" || compType == "mosfet_p"
				if (pinIdx == 1 && !isP) || (pinIdx == 2 && isP) {
					sign = -1.0
				}
			}
			return 'y', sign, 20
		}
		return 0, 0, 0
	}
	if pinCount != 2 {
		return 0, 0, 0
	}
	edge := 12.0
	switch compType {
	case "dc_source", "ac_source", "dc_current_source", "pwm_source":
		edge = 18
	case "resistor", "inductor", "ammeter", "voltmeter":
		edge = 20
	case "capacitor":
		edge = 5
	case "switch_spst":
		edge = 14
	case "zener_diode":
		edge = 12
	}
	sign := 1.0
	if pinIdx == 0 {
		sign = -1
	}
	return 'x', sign, edge
}

func segmentsIntersectInterior(a, b models.Wire) (float64, float64, bool) {
	dax, day := a.X2-a.X1, a.Y2-a.Y1
	dbx, dby := b.X2-b.X1, b.Y2-b.Y1
	det := dax*dby - day*dbx
	if math.Abs(det) <= 1e-6 {
		return 0, 0, false
	}
	dx, dy := b.X1-a.X1, b.Y1-a.Y1
	t := (dx*dby - dy*dbx) / det
	u := (dx*day - dy*dax) / det
	if t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99 {
		return a.X1 + t*dax, a.Y1 + t*day, true
	}
	return 0, 0, false
}
