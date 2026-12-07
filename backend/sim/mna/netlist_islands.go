package mna

import "github.com/mkkurisu/cu-sim/backend/models"

func assignIslandGrounds(
	p models.Project,
	compPinIdx map[string][]int,
	uf *dsu,
	gndRoots []int,
) map[int]int {
	for i := 1; i < len(gndRoots); i++ {
		uf.union(gndRoots[0], gndRoots[i])
	}

	elecUF := newDSU(len(uf.parent))
	for _, c := range p.Components {
		if c.Type == "text_note" || c.Type == "voltmeter" {
			continue
		}
		idxs := compPinIdx[c.ID]
		if len(idxs) < 2 {
			continue
		}
		base := uf.find(idxs[0])
		for k := 1; k < len(idxs); k++ {
			elecUF.union(base, uf.find(idxs[k]))
		}
	}
	for i := 1; i < len(gndRoots); i++ {
		elecUF.union(uf.find(gndRoots[0]), uf.find(gndRoots[i]))
	}

	islandExplicitGnd := make(map[int]bool, len(gndRoots))
	for _, g := range gndRoots {
		islandExplicitGnd[elecUF.find(uf.find(g))] = true
	}

	rootToNode := make(map[int]int)
	if len(gndRoots) > 0 {
		rootToNode[uf.find(gndRoots[0])] = 0
	}

	var islandOrder []int
	islandComps := make(map[int][]models.Component)
	for _, c := range p.Components {
		if c.Type == "text_note" || c.Type == "voltmeter" || c.Type == "gnd" || c.Type == "ground_pe" {
			continue
		}
		idxs := compPinIdx[c.ID]
		if len(idxs) == 0 {
			continue
		}
		islID := elecUF.find(uf.find(idxs[0]))
		if _, exists := islandComps[islID]; !exists {
			islandOrder = append(islandOrder, islID)
		}
		islandComps[islID] = append(islandComps[islID], c)
	}

	for _, islID := range islandOrder {
		if islandExplicitGnd[islID] {
			continue
		}
		fbRoot := pickFallbackGroundRootForIsland(islandComps[islID], compPinIdx, uf)
		if fbRoot >= 0 {
			rootToNode[fbRoot] = 0
		}
	}
	return rootToNode
}

func pickFallbackGroundRootForIsland(
	comps []models.Component,
	compPinIdx map[string][]int,
	uf *dsu,
) int {
	posRoots := make(map[int]bool)
	for _, c := range comps {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 1 {
			posRoots[uf.find(compPinIdx[c.ID][0])] = true
		}
	}
	for _, c := range comps {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 2 {
			neg := uf.find(compPinIdx[c.ID][1])
			if !posRoots[neg] {
				return neg
			}
		}
	}
	for _, c := range comps {
		if isSourceCompType(c.Type) && len(compPinIdx[c.ID]) >= 2 {
			return uf.find(compPinIdx[c.ID][1])
		}
	}
	for _, c := range comps {
		if idxs := compPinIdx[c.ID]; len(idxs) > 0 {
			return uf.find(idxs[len(idxs)-1])
		}
	}
	return -1
}
