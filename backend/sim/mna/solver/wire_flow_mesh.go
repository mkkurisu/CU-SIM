// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

type copperIsland struct {
	verts     []int
	edges     []netEdge
	meshEdges []netEdge
	isTree    bool
	parent    []int
	parEdge   []int
	order     []int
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
	if isl.isTree || !isl.lu.Valid() {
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
	if dim <= 0 || !isl.lu.Valid() {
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

func pointOnSegEps(px, py, x1, y1, x2, y2, eps float64) bool {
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

func wireSegmentsIntersect(a, b WireSeg) (float64, float64, bool) {
	dax, day := a.X2-a.X1, a.Y2-a.Y1
	dbx, dby := b.X2-b.X1, b.Y2-b.Y1
	det := dax*dby - day*dbx
	if math.Abs(det) <= 1e-6 {
		return 0, 0, false
	}
	dx, dy := b.X1-a.X1, b.Y1-a.Y1
	t := (dx*dby - dy*dbx) / det
	u := (dx*day - dy*dax) / det
	if t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99 {
		return a.X1 + t*dax, a.Y1 + t*day, true
	}
	return 0, 0, false
}
