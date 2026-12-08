// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

// DSU implements a path-compressed disjoint-set union structure.
type DSU struct {
	parent []int
}

// NewDSU creates a DSU over [0, n).
func NewDSU(n int) *DSU {
	p := make([]int, n)
	for i := range p {
		p[i] = i
	}
	return &DSU{parent: p}
}

// Find returns the canonical representative of x.
func (d *DSU) Find(x int) int {
	for d.parent[x] != x {
		d.parent[x] = d.parent[d.parent[x]]
		x = d.parent[x]
	}
	return x
}

// Union merges the sets containing a and b.
func (d *DSU) Union(a, b int) {
	ra, rb := d.Find(a), d.Find(b)
	if ra != rb {
		d.parent[rb] = ra
	}
}

type islandRef struct {
	compIdx int
	pins    []int
}

func isolatedPinGroups(compType string, numPins int) [][]int {
	switch compType {
	case "transformer_1ph", "optocoupler":
		if numPins >= 4 {
			return [][]int{{0, 1}, {2, 3}}
		}
	case "transformer_ct":
		if numPins >= 5 {
			return [][]int{{0, 1}, {2, 3, 4}}
		}
	}
	all := make([]int, numPins)
	for i := range all {
		all[i] = i
	}
	return [][]int{all}
}

// AssignIslandGrounds assigns node 0 to explicit grounds and picks a silent 0 V fallback
// reference for every electrically isolated circuit island lacking an explicit GND.
// Galvanically isolated components (transformers, optocouplers) preserve separate islands.
func AssignIslandGrounds(
	numVerts int,
	compPinRoots [][]int,
	compTypes []string,
	explicitGndRoots []int,
) map[int]int {
	elecUF := NewDSU(numVerts)
	for i, roots := range compPinRoots {
		t := compTypes[i]
		if t == "text_note" || t == "voltmeter" || len(roots) < 2 {
			continue
		}
		for _, grp := range isolatedPinGroups(t, len(roots)) {
			if len(grp) < 2 {
				continue
			}
			base := roots[grp[0]]
			for _, pi := range grp[1:] {
				elecUF.Union(base, roots[pi])
			}
		}
	}
	for i := 1; i < len(explicitGndRoots); i++ {
		elecUF.Union(explicitGndRoots[0], explicitGndRoots[i])
	}

	islandHasGnd := make(map[int]bool, len(explicitGndRoots))
	for _, gr := range explicitGndRoots {
		islandHasGnd[elecUF.Find(gr)] = true
	}

	rootToNode := make(map[int]int)
	if len(explicitGndRoots) > 0 {
		rootToNode[explicitGndRoots[0]] = 0
	}

	var islandOrder []int
	islandComps := make(map[int][]islandRef)
	for i, roots := range compPinRoots {
		t := compTypes[i]
		if t == "text_note" || t == "voltmeter" || t == "gnd" || t == "ground_pe" || len(roots) == 0 {
			continue
		}
		for _, grp := range isolatedPinGroups(t, len(roots)) {
			if len(grp) == 0 {
				continue
			}
			islID := elecUF.Find(roots[grp[0]])
			if _, exists := islandComps[islID]; !exists {
				islandOrder = append(islandOrder, islID)
			}
			islandComps[islID] = append(islandComps[islID], islandRef{compIdx: i, pins: grp})
		}
	}

	for _, islID := range islandOrder {
		if islandHasGnd[islID] {
			continue
		}
		fb := pickIslandFallbackRoot(islandComps[islID], compPinRoots, compTypes)
		if fb >= 0 {
			rootToNode[fb] = 0
		}
	}
	return rootToNode
}

func isSourceTypeName(t string) bool {
	return t == "dc_source" || t == "ac_source" || t == "pwm_source" || t == "dc_current_source"
}

func pickIslandFallbackRoot(refs []islandRef, compPinRoots [][]int, compTypes []string) int {
	posRoots := make(map[int]bool)
	for _, ref := range refs {
		ci := ref.compIdx
		if isSourceTypeName(compTypes[ci]) && len(compPinRoots[ci]) >= 1 {
			posRoots[compPinRoots[ci][0]] = true
		}
	}
	for _, ref := range refs {
		ci := ref.compIdx
		if isSourceTypeName(compTypes[ci]) && len(compPinRoots[ci]) >= 2 {
			neg := compPinRoots[ci][1]
			if !posRoots[neg] {
				return neg
			}
		}
	}
	for _, ref := range refs {
		ci := ref.compIdx
		if isSourceTypeName(compTypes[ci]) && len(compPinRoots[ci]) >= 2 {
			return compPinRoots[ci][1]
		}
	}
	for _, ref := range refs {
		ci := ref.compIdx
		if compTypes[ci] == "transformer_ct" && len(ref.pins) == 3 && ref.pins[1] == 3 {
			return compPinRoots[ci][3]
		}
	}
	for _, ref := range refs {
		if len(ref.pins) > 0 {
			lastPin := ref.pins[len(ref.pins)-1]
			return compPinRoots[ref.compIdx][lastPin]
		}
	}
	return -1
}
