package mna

import (
	"math"
	"sort"

	"github.com/mkkurisu/cu-sim/backend/models"
)

type netEdge struct {
	u, v   int
	wireID string
	dir    float64 // +1 if u->v matches wire (x1,y1)->(x2,y2), -1 if reversed, 0 if virtual
}

type netSpanTree struct {
	numVerts   int
	pinVerts   map[string][]int // compID -> vertex index per pin on this copper group
	parent     []int
	parentEdge []int
	edges      []netEdge
	order      []int // BFS order (root first)
}

type flowSolver struct {
	trees map[int]*netSpanTree // keyed by MNA electrical node index (0 = GND)
}

func newFlowSolver(p models.Project, nl *Netlist) *flowSolver {
	fs := &flowSolver{trees: make(map[int]*netSpanTree)}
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
		fs.trees[nIdx] = buildNetSpanTree(nIdx, wires, pinsByNode[nIdx], nl.LeadSegs, gndPins)
	}
	return fs
}

func buildNetSpanTree(
	nodeIdx int,
	wires []models.Wire,
	pins []pinEntry,
	leadSegs map[string][]leadSeg,
	gndPins map[string]bool,
) *netSpanTree {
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
			if pointOnSegment(q.x, q.y, w.X1, w.Y1, w.X2, w.Y2) {
				t := ((q.x-w.X1)*dx + (q.y-w.Y1)*dy) / (wLen * wLen)
				onWire = append(onWire, proj{idx: i, t: t})
			}
		}
		sort.Slice(onWire, func(a, b int) bool { return onWire[a].t < onWire[b].t })
		for k := 0; k+1 < len(onWire); k++ {
			u, v := onWire[k].idx, onWire[k+1].idx
			if u != v {
				edges = append(edges, netEdge{u: u, v: v, wireID: w.ID, dir: 1})
			}
		}
	}

	// Virtual zero-resistance edges linking component pins to any T-junction on their lead segment.
	for _, pe := range pins {
		segs := leadSegs[pe.compID]
		if pe.pinIdx >= len(segs) || !segs[pe.pinIdx].valid {
			continue
		}
		s := segs[pe.pinIdx]
		u := pinVerts[pe.compID][pe.pinIdx]
		for v, q := range pts {
			if v != u && pointOnSegment(q.x, q.y, s.tipX, s.tipY, s.innerX, s.innerY) {
				edges = append(edges, netEdge{u: u, v: v, dir: 0})
			}
		}
	}

	// Connect separate GND symbols on node 0 via virtual ground-plane edges so return currents sum to 0.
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
			if gVerts[0] != gVerts[i] {
				edges = append(edges, netEdge{u: gVerts[0], v: gVerts[i], dir: 0})
			}
		}
	}

	n := len(pts)
	adj := make([][]int, n)
	for ei, e := range edges {
		adj[e.u] = append(adj[e.u], ei)
		adj[e.v] = append(adj[e.v], ei)
	}

	parent := make([]int, n)
	parentEdge := make([]int, n)
	for i := range parent {
		parent[i] = -1
		parentEdge[i] = -1
	}
	var order []int
	seen := make([]bool, n)
	for root := 0; root < n; root++ {
		if seen[root] {
			continue
		}
		seen[root] = true
		queue := []int{root}
		for head := 0; head < len(queue); head++ {
			u := queue[head]
			order = append(order, u)
			for _, ei := range adj[u] {
				e := edges[ei]
				v := e.v
				if v == u {
					v = e.u
				}
				if !seen[v] {
					seen[v] = true
					parent[v] = u
					parentEdge[v] = ei
					queue = append(queue, v)
				}
			}
		}
	}

	return &netSpanTree{
		numVerts:   n,
		pinVerts:   pinVerts,
		parent:     parent,
		parentEdge: parentEdge,
		edges:      edges,
		order:      order,
	}
}

// computeWireCurrents solves signed KCL currents on every wire given per-element current I(0->1).
func (fs *flowSolver) computeWireCurrents(elems []Elem, out map[string]float64) {
	for k := range out {
		delete(out, k)
	}
	for _, tree := range fs.trees {
		if tree.numVerts == 0 {
			continue
		}
		inj := make([]float64, tree.numVerts)
		for _, el := range elems {
			if math.Abs(el.curInst) < 1e-12 {
				continue
			}
			pv := tree.pinVerts[el.compID]
			if len(pv) > 0 && pv[0] >= 0 {
				inj[pv[0]] -= el.curInst
			}
			if len(pv) > 1 && pv[1] >= 0 {
				inj[pv[1]] += el.curInst
			}
		}
		for i := len(tree.order) - 1; i >= 0; i-- {
			v := tree.order[i]
			p := tree.parent[v]
			if p < 0 {
				continue
			}
			ei := tree.parentEdge[v]
			e := tree.edges[ei]
			// Current flowing from p -> v equals -inj[v] (since net flow leaving v into p is inj[v]).
			flowPV := -inj[v]
			inj[p] += inj[v]
			if e.wireID != "" {
				signed := flowPV
				if e.u != p {
					signed = -flowPV
				}
				if math.Abs(signed) > math.Abs(out[e.wireID]) {
					out[e.wireID] = signed
				}
			}
		}
	}
}
