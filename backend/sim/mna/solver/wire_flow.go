// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

// WireSeg describes a geometric copper wire segment bound to an MNA node index.
type WireSeg struct {
	ID      string
	X1, Y1  float64
	X2, Y2  float64
	NodeIdx int
}

// PinGeom describes the world coordinates of an element pin bound to an MNA node index.
type PinGeom struct {
	CompID  string
	PinIdx  int
	X, Y    float64
	NodeIdx int
	IsGnd   bool
}

// LeadGeom describes an element's physical lead segment [tip, inner] for T-junction KCL splitting.
type LeadGeom struct {
	CompID         string
	PinIdx         int
	TipX, TipY     float64
	InnerX, InnerY float64
	Valid          bool
}

type netEdge struct {
	u, v   int
	wireID string
	g      float64
}

type netFlowGraph struct {
	numVerts int
	pinVerts map[string][]int
	islands  []*copperIsland
}

// FlowSolver computes signed KCL wire currents across trees and cyclic copper meshes.
type FlowSolver struct {
	nets map[int]*netFlowGraph
}

// NewFlowSolver builds per-net copper flow graphs from wires, pins, and lead segments.
func NewFlowSolver(wires []WireSeg, pins []PinGeom, leads []LeadGeom) *FlowSolver {
	fs := &FlowSolver{nets: make(map[int]*netFlowGraph)}
	wiresByNode := make(map[int][]WireSeg)
	for _, w := range wires {
		wiresByNode[w.NodeIdx] = append(wiresByNode[w.NodeIdx], w)
	}
	pinsByNode := make(map[int][]PinGeom)
	gndPins := make(map[string]bool)
	for _, p := range pins {
		pinsByNode[p.NodeIdx] = append(pinsByNode[p.NodeIdx], p)
		if p.IsGnd {
			gndPins[p.CompID] = true
		}
	}
	leadMap := make(map[string][]LeadGeom)
	for _, l := range leads {
		list := leadMap[l.CompID]
		for len(list) <= l.PinIdx {
			list = append(list, LeadGeom{})
		}
		list[l.PinIdx] = l
		leadMap[l.CompID] = list
	}
	for nIdx, ws := range wiresByNode {
		fs.nets[nIdx] = buildNetFlowGraph(nIdx, ws, pinsByNode[nIdx], leadMap, gndPins)
	}
	return fs
}

// BuildFlowSig computes a geometric signature to cache FlowSolver across steady topologies.
func BuildFlowSig(wires []WireSeg, pins []PinGeom, leads []LeadGeom) string {
	var b strings.Builder
	fmt.Fprintf(&b, "W%d;P%d;L%d;", len(wires), len(pins), len(leads))
	for _, w := range wires {
		fmt.Fprintf(&b, "%s:%.2f,%.2f,%.2f,%.2f:%d;", w.ID, w.X1, w.Y1, w.X2, w.Y2, w.NodeIdx)
	}
	for _, p := range pins {
		fmt.Fprintf(&b, "%s#%d:%.2f,%.2f:%d;", p.CompID, p.PinIdx, p.X, p.Y, p.NodeIdx)
	}
	for _, l := range leads {
		if l.Valid {
			fmt.Fprintf(&b, "L%s#%d:%.2f,%.2f,%.2f,%.2f;", l.CompID, l.PinIdx, l.TipX, l.TipY, l.InnerX, l.InnerY)
		}
	}
	return b.String()
}

// ComputeWireCurrents populates out[wireID] with signed conventional wire currents.
func (fs *FlowSolver) ComputeWireCurrents(states []ElementState, out map[string]float64) {
	for k := range out {
		delete(out, k)
	}
	if fs == nil {
		return
	}
	for _, net := range fs.nets {
		if net.numVerts == 0 || len(net.islands) == 0 {
			continue
		}
		inj := make([]float64, net.numVerts)
		for _, st := range states {
			pv := net.pinVerts[st.ID]
			for k := 0; k < st.NumPins && k < len(pv); k++ {
				cur := st.PinCurrents[k]
				if pv[k] >= 0 && math.Abs(cur) >= 1e-12 {
					inj[pv[k]] -= cur
				}
			}
		}
		for _, isl := range net.islands {
			isl.solve(inj, out)
		}
	}
}

func buildNetFlowGraph(
	nodeIdx int,
	wires []WireSeg,
	pins []PinGeom,
	leadSegs map[string][]LeadGeom,
	gndPins map[string]bool,
) *netFlowGraph {
	type pt struct{ x, y float64 }
	var pts []pt
	const exactEps = 1e-3
	addPtExact := func(x, y float64) int {
		for i, q := range pts {
			if math.Abs(q.x-x) <= exactEps && math.Abs(q.y-y) <= exactEps {
				return i
			}
		}
		pts = append(pts, pt{x, y})
		return len(pts) - 1
	}

	wireEnds := make([][2]int, len(wires))
	for i, w := range wires {
		wireEnds[i] = [2]int{addPtExact(w.X1, w.Y1), addPtExact(w.X2, w.Y2)}
	}
	for i := 0; i < len(wires); i++ {
		for j := i + 1; j < len(wires); j++ {
			if ix, iy, ok := wireSegmentsIntersect(wires[i], wires[j]); ok {
				addPtExact(ix, iy)
			}
		}
	}
	pinVerts := make(map[string][]int)
	for _, pe := range pins {
		v := addPtExact(pe.X, pe.Y)
		list := pinVerts[pe.CompID]
		for len(list) <= pe.PinIdx {
			list = append(list, -1)
		}
		list[pe.PinIdx] = v
		pinVerts[pe.CompID] = list
	}

	islandUF := NewDSU(len(pts))
	var edges []netEdge
	seenJumper := make(map[uint64]bool)
	addJumper := func(u, v int) {
		if u == v || u < 0 || v < 0 {
			return
		}
		a, b := u, v
		if a > b {
			a, b = b, a
		}
		key := uint64(a)<<32 | uint64(b)
		if seenJumper[key] {
			return
		}
		seenJumper[key] = true
		edges = append(edges, netEdge{u: u, v: v, g: 1e4})
		islandUF.Union(u, v)
	}

	for wi, w := range wires {
		dx, dy := w.X2-w.X1, w.Y2-w.Y1
		wLen := math.Hypot(dx, dy)
		if wLen < 0.5 {
			continue
		}
		vStart, vEnd := wireEnds[wi][0], wireEnds[wi][1]
		type proj struct {
			idx int
			t   float64
		}
		onWire := []proj{{idx: vStart, t: 0}, {idx: vEnd, t: 1}}
		for i, q := range pts {
			if i == vStart || i == vEnd {
				continue
			}
			if PointsMatch(q.x, q.y, w.X1, w.Y1) {
				addJumper(i, vStart)
			} else if PointsMatch(q.x, q.y, w.X2, w.Y2) {
				addJumper(i, vEnd)
			} else if PointOnSegment(q.x, q.y, w.X1, w.Y1, w.X2, w.Y2) {
				t := ((q.x-w.X1)*dx + (q.y-w.Y1)*dy) / (wLen * wLen)
				onWire = append(onWire, proj{idx: i, t: t})
			}
		}
		sort.Slice(onWire, func(a, b int) bool { return onWire[a].t < onWire[b].t })
		for k := 0; k+1 < len(onWire); k++ {
			u, v := onWire[k].idx, onWire[k+1].idx
			if u != v {
				segLen := math.Hypot(pts[v].x-pts[u].x, pts[v].y-pts[u].y)
				g := 100.0 / math.Max(1.0, segLen)
				edges = append(edges, netEdge{u: u, v: v, wireID: w.ID, g: g})
				islandUF.Union(u, v)
			}
		}
	}

	for _, pe := range pins {
		segs := leadSegs[pe.CompID]
		if pe.PinIdx >= len(segs) || !segs[pe.PinIdx].Valid {
			continue
		}
		s := segs[pe.PinIdx]
		u := pinVerts[pe.CompID][pe.PinIdx]
		ldx, ldy := s.InnerX-s.TipX, s.InnerY-s.TipY
		lLenSq := ldx*ldx + ldy*ldy
		if lLenSq < 1e-6 {
			continue
		}
		type lproj struct {
			idx int
			t   float64
		}
		onLead := []lproj{{idx: u, t: 0}}
		for v, q := range pts {
			if v != u && PointOnSegment(q.x, q.y, s.TipX, s.TipY, s.InnerX, s.InnerY) {
				t := ((q.x-s.TipX)*ldx + (q.y-s.TipY)*ldy) / lLenSq
				onLead = append(onLead, lproj{idx: v, t: t})
			}
		}
		if len(onLead) > 1 {
			sort.Slice(onLead, func(a, b int) bool { return onLead[a].t < onLead[b].t })
			for k := 0; k+1 < len(onLead); k++ {
				addJumper(onLead[k].idx, onLead[k+1].idx)
			}
		}
	}

	for i := 0; i < len(pins); i++ {
		v1 := pinVerts[pins[i].CompID][pins[i].PinIdx]
		for j := i + 1; j < len(pins); j++ {
			v2 := pinVerts[pins[j].CompID][pins[j].PinIdx]
			if v1 != v2 && PointsMatch(pins[i].X, pins[i].Y, pins[j].X, pins[j].Y) {
				addJumper(v1, v2)
			}
		}
	}

	if nodeIdx == 0 {
		var gVerts []int
		for _, pe := range pins {
			if gndPins[pe.CompID] {
				if v := pinVerts[pe.CompID][pe.PinIdx]; v >= 0 {
					gVerts = append(gVerts, v)
				}
			}
		}
		for i := 1; i < len(gVerts); i++ {
			if islandUF.Find(gVerts[0]) != islandUF.Find(gVerts[i]) {
				addJumper(gVerts[0], gVerts[i])
			}
		}
	}

	return &netFlowGraph{
		numVerts: len(pts),
		pinVerts: pinVerts,
		islands:  buildCopperIslands(len(pts), edges),
	}
}
