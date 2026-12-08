package mna

import "math"

type copperIsland struct {
	verts     []int     // global vertex indices in this connected island
	edges     []netEdge // edges belonging to this island (referencing global u, v)
	meshEdges []netEdge // localized u, v edges for Laplacian solve
	isTree    bool
	parent    []int // local parent index (-1 for root 0)
	parEdge   []int // index into island.edges (-1 for root 0)
	order     []int // local BFS order
	lu        LUFactor
	aBuf      []float64
	rhsBuf    []float64
	phiBuf    []float64
}

func buildCopperIslands(numVerts int, edges []netEdge) []*copperIsland {
	if numVerts == 0 {
		return nil
	}
	adj := make([][]int, numVerts)
	for ei, e := range edges {
		adj[e.u] = append(adj[e.u], ei)
		adj[e.v] = append(adj[e.v], ei)
	}

	seen := make([]bool, numVerts)
	var islands []*copperIsland
	for root := 0; root < numVerts; root++ {
		if seen[root] {
			continue
		}
		seen[root] = true
		verts := []int{root}
		for head := 0; head < len(verts); head++ {
			u := verts[head]
			for _, ei := range adj[u] {
				e := edges[ei]
				v := e.v
				if v == u {
					v = e.u
				}
				if !seen[v] {
					seen[v] = true
					verts = append(verts, v)
				}
			}
		}
		if len(verts) <= 1 {
			continue
		}

		localMap := make(map[int]int, len(verts))
		for li, gv := range verts {
			localMap[gv] = li
		}
		edgeSeen := make(map[int]bool)
		var islEdges []netEdge
		for _, gv := range verts {
			for _, ei := range adj[gv] {
				if !edgeSeen[ei] {
					edgeSeen[ei] = true
					islEdges = append(islEdges, edges[ei])
				}
			}
		}
		if len(islEdges) == 0 {
			continue
		}

		isl := &copperIsland{
			verts:  verts,
			edges:  islEdges,
			isTree: len(islEdges) == len(verts)-1,
		}
		isl.initTree(localMap)
		if !isl.isTree {
			isl.initMesh(localMap)
		}
		islands = append(islands, isl)
	}
	return islands
}

func (isl *copperIsland) initTree(localMap map[int]int) {
	nv := len(isl.verts)
	localAdj := make([][]int, nv)
	for ei, e := range isl.edges {
		lu := localMap[e.u]
		lv := localMap[e.v]
		localAdj[lu] = append(localAdj[lu], ei)
		localAdj[lv] = append(localAdj[lv], ei)
	}
	isl.parent = make([]int, nv)
	isl.parEdge = make([]int, nv)
	for i := range isl.parent {
		isl.parent[i] = -1
		isl.parEdge[i] = -1
	}
	seen := make([]bool, nv)
	seen[0] = true
	isl.order = append(isl.order, 0)
	for head := 0; head < len(isl.order); head++ {
		lu := isl.order[head]
		for _, ei := range localAdj[lu] {
			e := isl.edges[ei]
			lv := localMap[e.v]
			if lv == lu {
				lv = localMap[e.u]
			}
			if !seen[lv] {
				seen[lv] = true
				isl.parent[lv] = lu
				isl.parEdge[lv] = ei
				isl.order = append(isl.order, lv)
			}
		}
	}
}

func (isl *copperIsland) initMesh(localMap map[int]int) {
	nv := len(isl.verts)
	dim := nv - 1
	a := make([]float64, dim*dim)
	for i := 0; i < dim; i++ {
		a[i*dim+i] = 1e-12
	}
	for _, e := range isl.edges {
		lu := localMap[e.u]
		lv := localMap[e.v]
		g := e.g
		if g <= 0 {
			g = 1.0
		}
		if lu > 0 {
			i := lu - 1
			a[i*dim+i] += g
			if lv > 0 {
				j := lv - 1
				a[i*dim+j] -= g
				a[j*dim+i] -= g
			}
		}
		if lv > 0 {
			j := lv - 1
			a[j*dim+j] += g
		}
	}
	// Build localized meshEdges for fast solve(), preserving global u/v in isl.edges for tree fallback.
	isl.meshEdges = make([]netEdge, len(isl.edges))
	for ei, e := range isl.edges {
		e.u = localMap[e.u]
		e.v = localMap[e.v]
		isl.meshEdges[ei] = e
	}
	isl.aBuf = a
	isl.rhsBuf = make([]float64, dim)
	isl.phiBuf = make([]float64, dim)
	_ = isl.lu.Factorize(a, dim)
}

func (isl *copperIsland) solve(inj []float64, out map[string]float64) {
	if isl.isTree || !isl.lu.valid {
		localInj := make([]float64, len(isl.verts))
		for li, gv := range isl.verts {
			localInj[li] = inj[gv]
		}
		for i := len(isl.order) - 1; i >= 0; i-- {
			v := isl.order[i]
			p := isl.parent[v]
			if p < 0 {
				continue
			}
			e := isl.edges[isl.parEdge[v]]
			flowPV := -localInj[v]
			localInj[p] += localInj[v]
			if e.wireID != "" {
				signed := flowPV
				if isl.verts[p] != e.u {
					signed = -flowPV
				}
				if math.Abs(signed) > math.Abs(out[e.wireID]) {
					out[e.wireID] = signed
				}
			}
		}
		return
	}

	dim := len(isl.verts) - 1
	if dim <= 0 || !isl.lu.valid {
		return
	}
	for i := 0; i < dim; i++ {
		isl.rhsBuf[i] = inj[isl.verts[i+1]]
	}
	isl.lu.Solve(isl.rhsBuf, isl.phiBuf)
	for _, e := range isl.meshEdges {
		if e.wireID == "" {
			continue
		}
		phiU := 0.0
		if e.u > 0 {
			phiU = isl.phiBuf[e.u-1]
		}
		phiV := 0.0
		if e.v > 0 {
			phiV = isl.phiBuf[e.v-1]
		}
		g := e.g
		if g <= 0 {
			g = 1.0
		}
		signed := g * (phiU - phiV)
		if math.Abs(signed) > math.Abs(out[e.wireID]) {
			out[e.wireID] = signed
		}
	}
}
