package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// BranchCurrentResult holds computed per-pin, per-pole, and per-wire currents.
type BranchCurrentResult struct {
	PinCurrents  map[string][]float64
	PoleCurrents map[string][]float64
	WireCurrents map[string]float64
}

type closedEdge struct {
	to      int
	compIdx int
	poleIdx int
	pair    [2]int
}

// ComputeBranchCurrents propagates load currents via KCL backward along closed poles toward sources.
func ComputeBranchCurrents(
	p models.Project,
	topo TopologyResult,
	closedPairs map[string][][2]int,
	motorCurrents map[string]float64,
	motorModes map[string]string,
) BranchCurrentResult {
	res := BranchCurrentResult{
		PinCurrents:  make(map[string][]float64, len(p.Components)),
		PoleCurrents: make(map[string][]float64, len(p.Components)),
		WireCurrents: make(map[string]float64, len(p.Wires)),
	}

	numWires := len(p.Wires)
	type pinPt struct {
		idx int
		x   float64
		y   float64
		tag string
	}
	var pins []pinPt
	compPinIdx := make([][]int, len(p.Components))
	var groundIndices []int

	for ci, c := range p.Components {
		idxs := make([]int, len(c.Pins))
		res.PinCurrents[c.ID] = make([]float64, len(c.Pins))
		res.PoleCurrents[c.ID] = make([]float64, len(closedPairs[c.ID]))
		for j, pin := range c.Pins {
			idx := numWires + len(pins)
			wx, wy := pinWorldPos(c, pin)
			pins = append(pins, pinPt{idx: idx, x: wx, y: wy, tag: sourceTagForPin(c.Type, pin)})
			idxs[j] = idx
			if c.Type == "ground_pe" {
				groundIndices = append(groundIndices, idx)
			}
		}
		compPinIdx[ci] = idxs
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
			if math.Abs(pins[i].x-pins[j].x) <= eps && math.Abs(pins[i].y-pins[j].y) <= eps {
				uf.union(pins[i].idx, pins[j].idx)
			}
		}
	}
	for i := 1; i < len(groundIndices); i++ {
		uf.union(groundIndices[0], groundIndices[i])
	}

	adj := make(map[int][]closedEdge)
	for ci, c := range p.Components {
		idxs := compPinIdx[ci]
		for pi, pair := range closedPairs[c.ID] {
			if pair[0] < len(idxs) && pair[1] < len(idxs) {
				r0, r1 := uf.find(idxs[pair[0]]), uf.find(idxs[pair[1]])
				adj[r0] = append(adj[r0], closedEdge{to: r1, compIdx: ci, poleIdx: pi, pair: pair})
				adj[r1] = append(adj[r1], closedEdge{to: r0, compIdx: ci, poleIdx: pi, pair: pair})
			}
		}
	}

	phaseSeeds := make(map[int]bool)
	neutralSeeds := make(map[int]bool)
	for _, pe := range pins {
		if isPhaseTag(pe.tag) {
			phaseSeeds[uf.find(pe.idx)] = true
		} else if pe.tag == "N" || pe.tag == "PE" {
			neutralSeeds[uf.find(pe.idx)] = true
		}
	}

	phaseLoads := make(map[int]float64)
	neutralLoads := make(map[int]float64)
	vSrc := estimateSourceVoltage(p)

	for ci, c := range p.Components {
		idxs := compPinIdx[ci]
		tags := topo.PinNetTags[c.ID]
		switch c.Type {
		case "motor_3ph":
			if cur := motorCurrents[c.ID]; cur > 0 {
				for i, pIdx := range idxs {
					if i < len(tags) && isPhaseTag(singleTag(tags[i])) {
						phaseLoads[uf.find(pIdx)] += cur
					}
				}
			}
		case "motor_3ph_6pin":
			if cur := motorCurrents[c.ID]; cur > 0 {
				mode := motorModes[c.ID]
				if mode == "D" {
					// In Delta, two winding ends connect per phase; split line current evenly across top/bottom.
					for i, pIdx := range idxs {
						if i < len(tags) && isPhaseTag(singleTag(tags[i])) {
							phaseLoads[uf.find(pIdx)] += cur * 0.5
						}
					}
				} else if mode == "STALL" {
					windings := energizedWindings6Pin(tags)
					if len(windings) > 0 {
						for _, pair := range windings {
							for _, idxPos := range pair {
								t := singleTag(tags[idxPos])
								r := uf.find(idxs[idxPos])
								if isPhaseTag(t) {
									phaseLoads[r] += cur
								} else if t == "N" || t == "PE" {
									neutralLoads[r] += cur
								}
							}
						}
					} else {
						for i := 0; i < 3 && i < len(idxs); i++ {
							if i < len(tags) && isPhaseTag(singleTag(tags[i])) {
								phaseLoads[uf.find(idxs[i])] += cur
							}
						}
					}
				} else {
					for i := 0; i < 3 && i < len(idxs); i++ {
						if i < len(tags) && isPhaseTag(singleTag(tags[i])) {
							phaseLoads[uf.find(idxs[i])] += cur
						}
					}
				}
			}
		case "resistor", "contactor_coil", "timer_coil", "timer_tof_coil", "signal_lamp", "buzzer":
			if len(idxs) < 2 || len(tags) < 2 || !isTwoPinPowered(tags) {
				continue
			}
			cur := 0.15
			if c.Type == "signal_lamp" {
				cur = 0.10
			} else if c.Type == "buzzer" {
				cur = 0.08
			} else if c.Type == "resistor" {
				cur = vSrc / propFloat(c, "ohms", 1000.0)
			}
			for i := 0; i < 2; i++ {
				t := singleTag(tags[i])
				r := uf.find(idxs[i])
				if isPhaseTag(t) {
					phaseLoads[r] += cur
				} else if t == "N" || t == "PE" {
					neutralLoads[r] += cur
				}
			}
		}
	}

	propagatePass := func(seeds map[int]bool, loads map[int]float64) {
		dist := make(map[int]int)
		var order []int
		for s := range seeds {
			dist[s] = 0
			order = append(order, s)
		}
		for head := 0; head < len(order); head++ {
			u := order[head]
			for _, e := range adj[u] {
				if _, seen := dist[e.to]; !seen {
					dist[e.to] = dist[u] + 1
					order = append(order, e.to)
				}
			}
		}

		nodeCur := make(map[int]float64, len(loads))
		for k, v := range loads {
			nodeCur[k] = v
		}

		for idx := len(order) - 1; idx >= 0; idx-- {
			u := order[idx]
			cur := nodeCur[u]
			if cur <= 0 || dist[u] == 0 {
				continue
			}
			var up []closedEdge
			for _, e := range adj[u] {
				if d, ok := dist[e.to]; ok && d == dist[u]-1 {
					up = append(up, e)
				}
			}
			if len(up) == 0 {
				continue
			}
			share := cur / float64(len(up))
			for _, e := range up {
				nodeCur[e.to] += share
				cid := p.Components[e.compIdx].ID
				if share > res.PoleCurrents[cid][e.poleIdx] {
					res.PoleCurrents[cid][e.poleIdx] = share
				}
				if share > res.PinCurrents[cid][e.pair[0]] {
					res.PinCurrents[cid][e.pair[0]] = share
				}
				if share > res.PinCurrents[cid][e.pair[1]] {
					res.PinCurrents[cid][e.pair[1]] = share
				}
			}
		}

		for i, w := range p.Wires {
			r := uf.find(i)
			if nodeCur[r] > res.WireCurrents[w.ID] {
				res.WireCurrents[w.ID] = nodeCur[r]
			}
		}
	}

	propagatePass(phaseSeeds, phaseLoads)
	propagatePass(neutralSeeds, neutralLoads)
	return res
}
