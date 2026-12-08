// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

// GeomEps is the shared 2 px Euclidean snap tolerance between netlist construction and wire flow.
const GeomEps = 2.0

// PointsMatch reports whether (x1, y1) and (x2, y2) are within GeomEps Euclidean distance.
func PointsMatch(x1, y1, x2, y2 float64) bool {
	return math.Hypot(x1-x2, y1-y2) <= GeomEps
}

// PointOnSegmentEps reports whether (px, py) lies within Euclidean distance eps of segment [(x1,y1),(x2,y2)].
func PointOnSegmentEps(px, py, x1, y1, x2, y2, eps float64) bool {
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

// PointOnSegment reports whether (px, py) lies within GeomEps of segment [(x1,y1),(x2,y2)].
func PointOnSegment(px, py, x1, y1, x2, y2 float64) bool {
	return PointOnSegmentEps(px, py, x1, y1, x2, y2, GeomEps)
}
