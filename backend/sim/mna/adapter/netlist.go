// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package adapter

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

type pinEntry struct {
	idx    int
	compID string
	pinIdx int
	x, y   float64
}

// Netlist holds mapped MNA node indices (0 = GND, 1..NumNodes = floating/active nets) and copper IDs.
type Netlist struct {
	NumNodes          int
	Warning           string
	WireNodeIdx       map[string]int
	PinNodeIdx        map[string][]int
	WireNodeIDs       map[string]string
	PinNodeIDs        map[string][]string
	ExplicitGndNetIDs map[string]bool
	PinWorldPos       map[string][][2]float64
	LeadSegs          map[string][]leadSeg
}

// BuildNetlist extracts electrical copper connectivity, T-junctions, and multi-island grounds.
func BuildNetlist(p Project) *Netlist {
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

	uf := solver.NewDSU(numWires + len(pins))
	for i := 0; i < numWires; i++ {
		for j := i + 1; j < numWires; j++ {
			if wiresConnect(p.Wires[i], p.Wires[j]) {
				uf.Union(i, j)
			}
		}
	}
	for _, pe := range pins {
		for i, w := range p.Wires {
			if pointOnSegment(pe.x, pe.y, w.X1, w.Y1, w.X2, w.Y2) {
				uf.Union(pe.idx, i)
			}
		}
	}
	for i := 0; i < len(pins); i++ {
		for j := i + 1; j < len(pins); j++ {
			if math.Abs(pins[i].x-pins[j].x) <= geomEps && math.Abs(pins[i].y-pins[j].y) <= geomEps {
				uf.Union(pins[i].idx, pins[j].idx)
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
					uf.Union(pIdx, i)
				}
			}
			for _, other := range pins {
				if other.compID != c.ID && pointOnSegment(other.x, other.y, seg.tipX, seg.tipY, seg.innerX, seg.innerY) {
					uf.Union(pIdx, other.idx)
				}
			}
		}
	}

	wireNodeIDs := make(map[string]string, numWires)
	for i, w := range p.Wires {
		wireNodeIDs[w.ID] = fmt.Sprintf("n_%d", uf.Find(i))
	}
	pinNodeIDs := make(map[string][]string, len(p.Components))
	explicitGndNetIDs := make(map[string]bool, len(gndRoots))
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		list := make([]string, len(idxs))
		for j, idx := range idxs {
			netID := fmt.Sprintf("n_%d", uf.Find(idx))
			list[j] = netID
			if c.Type == "gnd" || c.Type == "ground_pe" {
				explicitGndNetIDs[netID] = true
			}
		}
		pinNodeIDs[c.ID] = list
	}

	for i := 1; i < len(gndRoots); i++ {
		uf.Union(gndRoots[0], gndRoots[i])
	}
	compRoots := make([][]int, len(p.Components))
	compTypes := make([]string, len(p.Components))
	for i, c := range p.Components {
		compTypes[i] = c.Type
		idxs := compPinIdx[c.ID]
		roots := make([]int, len(idxs))
		for j, idx := range idxs {
			roots[j] = uf.Find(idx)
		}
		compRoots[i] = roots
	}
	gndRootReps := make([]int, len(gndRoots))
	for i, gr := range gndRoots {
		gndRootReps[i] = uf.Find(gr)
	}
	rootToNode := solver.AssignIslandGrounds(numWires+len(pins), compRoots, compTypes, gndRootReps)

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
		wireNodeIdx[w.ID] = mapRoot(uf.Find(i))
	}
	pinNodeIdx := make(map[string][]int, len(p.Components))
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		list := make([]int, len(idxs))
		for j, idx := range idxs {
			list[j] = mapRoot(uf.Find(idx))
		}
		pinNodeIdx[c.ID] = list
	}

	return &Netlist{
		NumNodes:          nextNode - 1,
		WireNodeIdx:       wireNodeIdx,
		PinNodeIdx:        pinNodeIdx,
		WireNodeIDs:       wireNodeIDs,
		PinNodeIDs:        pinNodeIDs,
		ExplicitGndNetIDs: explicitGndNetIDs,
		PinWorldPos:       pinWorld,
		LeadSegs:          leadMap,
	}
}
