package mna

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const geomEps = 1.0

type dsu struct{ parent []int }

func newDSU(n int) *dsu {
	p := make([]int, n)
	for i := range p {
		p[i] = i
	}
	return &dsu{parent: p}
}

func (d *dsu) find(x int) int {
	for d.parent[x] != x {
		d.parent[x] = d.parent[d.parent[x]]
		x = d.parent[x]
	}
	return x
}

func (d *dsu) union(a, b int) {
	ra, rb := d.find(a), d.find(b)
	if ra != rb {
		d.parent[rb] = ra
	}
}

type pinEntry struct {
	idx    int
	compID string
	pinIdx int
	x      float64
	y      float64
}

// Netlist holds mapped MNA node indices (0 = ground, 1..NumNodes = ungrounded nets) and copper IDs.
type Netlist struct {
	NumNodes    int
	Warning     string
	WireNodeIdx map[string]int
	PinNodeIdx  map[string][]int
	WireNodeIDs map[string]string
	PinNodeIDs  map[string][]string
	PinWorldPos map[string][][2]float64
	LeadSegs    map[string][]leadSeg
}

type leadSeg struct {
	tipX, tipY     float64
	innerX, innerY float64
	valid          bool
}

func buildNetlist(p models.Project) *Netlist {
	numWires := len(p.Wires)
	var pins []pinEntry
	compPinIdx := make(map[string][]int, len(p.Components))
	pinWorld := make(map[string][][2]float64, len(p.Components))
	leadMap := make(map[string][]leadSeg, len(p.Components))
	var gndRoots []int

	for _, c := range p.Components {
		idxs := make([]int, len(c.Pins))
		worldPts := make([][2]float64, len(c.Pins))
		leads := make([]leadSeg, len(c.Pins))
		for j, pin := range c.Pins {
			idx := numWires + len(pins)
			wx, wy := pinWorldPos(c, pin)
			pins = append(pins, pinEntry{idx: idx, compID: c.ID, pinIdx: j, x: wx, y: wy})
			idxs[j] = idx
			worldPts[j] = [2]float64{wx, wy}
			leads[j] = computeLeadSeg(c, j)
			if c.Type == "gnd" || c.Type == "ground_pe" {
				gndRoots = append(gndRoots, idx)
			}
		}
		compPinIdx[c.ID] = idxs
		pinWorld[c.ID] = worldPts
		leadMap[c.ID] = leads
	}

	uf := newDSU(numWires + len(pins))
	for i := 0; i < numWires; i++ {
		for j := i + 1; j < numWires; j++ {
			if wiresConnect(p.Wires[i], p.Wires[j]) {
				uf.union(i, j)
			}
		}
	}
	for _, pe := range pins {
		for i, w := range p.Wires {
			if pointOnSegment(pe.x, pe.y, w.X1, w.Y1, w.X2, w.Y2) {
				uf.union(pe.idx, i)
			}
		}
	}
	for i := 0; i < len(pins); i++ {
		for j := i + 1; j < len(pins); j++ {
			if math.Abs(pins[i].x-pins[j].x) <= geomEps && math.Abs(pins[i].y-pins[j].y) <= geomEps {
				uf.union(pins[i].idx, pins[j].idx)
			}
		}
	}
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		leads := leadMap[c.ID]
		for j, seg := range leads {
			if !seg.valid {
				continue
			}
			pIdx := idxs[j]
			for i, w := range p.Wires {
				if pointOnSegment(w.X1, w.Y1, seg.tipX, seg.tipY, seg.innerX, seg.innerY) ||
					pointOnSegment(w.X2, w.Y2, seg.tipX, seg.tipY, seg.innerX, seg.innerY) {
					uf.union(pIdx, i)
				}
			}
			for _, other := range pins {
				if other.compID != c.ID && pointOnSegment(other.x, other.y, seg.tipX, seg.tipY, seg.innerX, seg.innerY) {
					uf.union(pIdx, other.idx)
				}
			}
		}
	}

	wireNodeIDs := make(map[string]string, numWires)
	for i, w := range p.Wires {
		wireNodeIDs[w.ID] = fmt.Sprintf("n_%d", uf.find(i))
	}
	pinNodeIDs := make(map[string][]string, len(p.Components))
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		list := make([]string, len(idxs))
		for j, idx := range idxs {
			list[j] = fmt.Sprintf("n_%d", uf.find(idx))
		}
		pinNodeIDs[c.ID] = list
	}

	for i := 1; i < len(gndRoots); i++ {
		uf.union(gndRoots[0], gndRoots[i])
	}
	gndRoot := -1
	if len(gndRoots) > 0 {
		gndRoot = uf.find(gndRoots[0])
	} else if len(pins) > 0 {
		gndRoot = pickFallbackGroundRoot(p, compPinIdx, uf)
	}

	rootToNode := make(map[int]int)
	if gndRoot >= 0 {
		rootToNode[gndRoot] = 0
	}
	nextNode := 1
	mapRoot := func(r int) int {
		if idx, ok := rootToNode[r]; ok {
			return idx
		}
		idx := nextNode
		nextNode++
		rootToNode[r] = idx
		return idx
	}

	wireNodeIdx := make(map[string]int, numWires)
	for i, w := range p.Wires {
		wireNodeIdx[w.ID] = mapRoot(uf.find(i))
	}
	pinNodeIdx := make(map[string][]int, len(p.Components))
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		list := make([]int, len(idxs))
		for j, idx := range idxs {
			list[j] = mapRoot(uf.find(idx))
		}
		pinNodeIdx[c.ID] = list
	}

	return &Netlist{
		NumNodes:    nextNode - 1,
		WireNodeIdx: wireNodeIdx,
		PinNodeIdx:  pinNodeIdx,
		WireNodeIDs: wireNodeIDs,
		PinNodeIDs:  pinNodeIDs,
		PinWorldPos: pinWorld,
		LeadSegs:    leadMap,
	}
}

func isSourceCompType(t string) bool {
	return t == "dc_source" || t == "ac_source" || t == "pwm_source" || t == "dc_current_source"
}

func pickFallbackGroundRoot(p models.Project, compPinIdx map[string][]int, uf *dsu) int {
	posRoots := make(map[int]bool)
	for _, c := range p.Components {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 1 {
			posRoots[uf.find(compPinIdx[c.ID][0])] = true
		}
	}
	for _, c := range p.Components {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 2 {
			neg := uf.find(compPinIdx[c.ID][1])
			if !posRoots[neg] {
				return neg
			}
		}
	}
	for _, c := range p.Components {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 2 {
			return uf.find(compPinIdx[c.ID][1])
		}
	}
	for _, c := range p.Components {
		if idxs := compPinIdx[c.ID]; len(idxs) > 0 {
			return uf.find(idxs[len(idxs)-1])
		}
	}
	return -1
}
