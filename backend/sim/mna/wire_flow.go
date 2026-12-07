package mna

import (
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

type netEdge struct {
	u, v   int
	wireID string
	g      float64
}

type netFlowGraph struct {
	numVerts int
	pinVerts map[string][]int // compID -> vertex index per pin on this copper group
	islands  []*copperIsland
}

type flowSolver struct {
	nets map[int]*netFlowGraph // keyed by MNA electrical node index (0 = GND)
}

func newFlowSolver(p models.Project, nl *Netlist) *flowSolver {
	fs := &flowSolver{nets: make(map[int]*netFlowGraph)}
	wiresByNode := make(map[int][]models.Wire)
	for _, w := range p.Wires {
		nIdx := nl.WireNodeIdx[w.ID]
		wiresByNode[nIdx] = append(wiresByNode[nIdx], w)
	}
	pinsByNode := make(map[int][]pinEntry)
	gndPins := make(map[string]bool)
	for _, c := range p.Components {
		idxs := nl.PinNodeIdx[c.ID]
		wpts := nl.PinWorldPos[c.ID]
		if c.Type == "gnd" || c.Type == "ground_pe" {
			gndPins[c.ID] = true
		}
		for j := range c.Pins {
			if j < len(idxs) && j < len(wpts) {
				pinsByNode[idxs[j]] = append(pinsByNode[idxs[j]], pinEntry{
					compID: c.ID, pinIdx: j, x: wpts[j][0], y: wpts[j][1],
				})
			}
		}
	}

	for nIdx, wires := range wiresByNode {
		fs.nets[nIdx] = buildNetFlowGraph(nIdx, wires, pinsByNode[nIdx], nl.LeadSegs, gndPins)
	}
	return fs
}

func buildNetFlowGraph(
	nodeIdx int,
	wires []models.Wire,
	pins []pinEntry,
	leadSegs map[string][]leadSeg,
	gndPins map[string]bool,
) *netFlowGraph {
	type pt struct{ x, y float64 }
	var pts []pt
	addPt := func(x, y float64) int {
		for i, q := range pts {
			if math.Abs(q.x-x) <= geomEps && math.Abs(q.y-y) <= geomEps {
				return i
			}
		}
		pts = append(pts, pt{x, y})
		return len(pts) - 1
	}

	for _, w := range wires {
		addPt(w.X1, w.Y1)
		addPt(w.X2, w.Y2)
	}
	for i := 0; i < len(wires); i++ {
		for j := i + 1; j < len(wires); j++ {
			if ix, iy, ok := segmentsIntersectInterior(wires[i], wires[j]); ok {
				addPt(ix, iy)
			}
		}
	}
	pinVerts := make(map[string][]int)
	for _, pe := range pins {
		v := addPt(pe.x, pe.y)
		list := pinVerts[pe.compID]
		for len(list) <= pe.pinIdx {
			list = append(list, -1)
		}
		list[pe.pinIdx] = v
		pinVerts[pe.compID] = list
	}

	islandUF := newDSU(len(pts))
	var edges []netEdge
	for _, w := range wires {
		dx, dy := w.X2-w.X1, w.Y2-w.Y1
		wLen := math.Hypot(dx, dy)
		if wLen < 0.5 {
			continue
		}
		type proj struct {
			idx int
			t   float64
		}
		var onWire []proj
		for i, q := range pts {
			if pointOnSegmentEps(q.x, q.y, w.X1, w.Y1, w.X2, w.Y2, geomEps+0.25) {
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
				islandUF.union(u, v)
			}
		}
	}

	// Subdivide component lead segments [tip, inner] so lead T-junctions always conduct full KCL current.
	for _, pe := range pins {
		segs := leadSegs[pe.compID]
		if pe.pinIdx >= len(segs) || !segs[pe.pinIdx].valid {
			continue
		}
		s := segs[pe.pinIdx]
		u := pinVerts[pe.compID][pe.pinIdx]
		ldx, ldy := s.innerX-s.tipX, s.innerY-s.tipY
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
			if v != u && pointOnSegmentEps(q.x, q.y, s.tipX, s.tipY, s.innerX, s.innerY, geomEps+0.25) {
				t := ((q.x-s.tipX)*ldx + (q.y-s.tipY)*ldy) / lLenSq
				onLead = append(onLead, lproj{idx: v, t: t})
			}
		}
		if len(onLead) > 1 {
			sort.Slice(onLead, func(a, b int) bool { return onLead[a].t < onLead[b].t })
			for k := 0; k+1 < len(onLead); k++ {
				a, b := onLead[k].idx, onLead[k+1].idx
				if a != b {
					edges = append(edges, netEdge{u: a, v: b, g: 1e4})
					islandUF.union(a, b)
				}
			}
		}
	}

	// Link coincident pin vertices that remained distinct due to insertion order.
	for i := 0; i < len(pins); i++ {
		v1 := pinVerts[pins[i].compID][pins[i].pinIdx]
		for j := i + 1; j < len(pins); j++ {
			v2 := pinVerts[pins[j].compID][pins[j].pinIdx]
			if v1 != v2 && math.Abs(pins[i].x-pins[j].x) <= geomEps && math.Abs(pins[i].y-pins[j].y) <= geomEps {
				edges = append(edges, netEdge{u: v1, v: v2, g: 1e4})
				islandUF.union(v1, v2)
			}
		}
	}

	// Connect physically separate GND islands on node 0 so return currents sum to 0 without bypassing wires.
	if nodeIdx == 0 {
		var gVerts []int
		for _, pe := range pins {
			if gndPins[pe.compID] {
				if v := pinVerts[pe.compID][pe.pinIdx]; v >= 0 {
					gVerts = append(gVerts, v)
				}
			}
		}
		for i := 1; i < len(gVerts); i++ {
			if islandUF.find(gVerts[0]) != islandUF.find(gVerts[i]) {
				edges = append(edges, netEdge{u: gVerts[0], v: gVerts[i], g: 1e4})
				islandUF.union(gVerts[0], gVerts[i])
			}
		}
	}

	return &netFlowGraph{
		numVerts: len(pts),
		pinVerts: pinVerts,
		islands:  buildCopperIslands(len(pts), edges),
	}
}

// computeWireCurrents solves signed KCL currents on every wire given per-element pin currents.
func (fs *flowSolver) computeWireCurrents(elems []Elem, out map[string]float64) {
	for k := range out {
		delete(out, k)
	}
	for _, net := range fs.nets {
		if net.numVerts == 0 || len(net.islands) == 0 {
			continue
		}
		inj := make([]float64, net.numVerts)
		for _, el := range elems {
			pv := net.pinVerts[el.compID]
			for k := 0; k < el.numPins && k < len(pv); k++ {
				cur := el.pinCur[k]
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

func buildFlowSig(p models.Project, nl *Netlist) string {
	var b strings.Builder
	fmt.Fprintf(&b, "W%d;C%d;", len(p.Wires), len(p.Components))
	for _, w := range p.Wires {
		fmt.Fprintf(&b, "%s:%.1f,%.1f,%.1f,%.1f:%d;", w.ID, w.X1, w.Y1, w.X2, w.Y2, nl.WireNodeIdx[w.ID])
	}
	for _, c := range p.Components {
		fmt.Fprintf(&b, "%s:", c.ID)
		for _, pt := range nl.PinWorldPos[c.ID] {
			fmt.Fprintf(&b, "%.1f,%.1f,", pt[0], pt[1])
		}
		for _, ni := range nl.PinNodeIdx[c.ID] {
			fmt.Fprintf(&b, "%d,", ni)
		}
		b.WriteByte(';')
	}
	return b.String()
}
