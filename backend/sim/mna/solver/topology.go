// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

const (
	// GminFloat anchors open/floating stubs to 0 V without perturbing closed loops.
	GminFloat = 1e-9
	// GminLoop is far smaller than diodeRevG (1e-12 S) so series reverse diodes share voltage 50/50.
	GminLoop = 1e-15
)

// ComputeNodeGMin separates closed-loop nodes (GminLoop) from open stubs (GminFloat).
func ComputeNodeGMin(numNodes int, elems []Element, inputs map[string]bool) ([]float64, []bool) {
	nodeGMin := make([]float64, numNodes+1)
	inLoop := make([]bool, numNodes+1)
	inLoop[0] = true
	if numNodes == 0 {
		return nodeGMin, inLoop
	}

	adj := make([][]int, numNodes+1)
	deg := make([]int, numNodes+1)
	addEdge := func(u, v int) {
		if u < 0 || v < 0 || u > numNodes || v > numNodes || u == v {
			return
		}
		adj[u] = append(adj[u], v)
		adj[v] = append(adj[v], u)
		deg[u]++
		deg[v]++
	}

	for _, el := range elems {
		if el.Isolated() {
			continue
		}
		for _, edge := range el.ConductiveEdges(inputs) {
			addEdge(edge[0], edge[1])
		}
	}

	reachable := make([]bool, numNodes+1)
	reachable[0] = true
	queue := []int{0}
	for head := 0; head < len(queue); head++ {
		u := queue[head]
		for _, v := range adj[u] {
			if !reachable[v] {
				reachable[v] = true
				queue = append(queue, v)
			}
		}
	}

	for i := 1; i <= numNodes; i++ {
		inLoop[i] = reachable[i]
	}
	peelQ := make([]int, 0, numNodes)
	for i := 1; i <= numNodes; i++ {
		if !reachable[i] || deg[i] < 2 {
			inLoop[i] = false
			peelQ = append(peelQ, i)
		}
	}
	for head := 0; head < len(peelQ); head++ {
		u := peelQ[head]
		for _, v := range adj[u] {
			if v == 0 || !inLoop[v] {
				continue
			}
			deg[v]--
			if deg[v] < 2 {
				inLoop[v] = false
				peelQ = append(peelQ, v)
			}
		}
	}

	for i := 1; i <= numNodes; i++ {
		if inLoop[i] {
			nodeGMin[i] = GminLoop
		} else {
			nodeGMin[i] = GminFloat
		}
	}

	for _, el := range elems {
		if el.Isolated() {
			continue
		}
		if gNode, sNode, ok := el.IsFETGateAnchor(); ok {
			if gNode > 0 && gNode <= numNodes && sNode >= 0 && sNode <= numNodes && reachable[sNode] {
				nodeGMin[gNode] = GminLoop
			}
		}
	}
	return nodeGMin, inLoop
}

// UpdateOpenStates marks open-pin diodes and open-circuit DC current sources.
func UpdateOpenStates(elems []Element, inLoop []bool, inputs map[string]bool) {
	for i, el := range elems {
		if el.IsOpenableDiode() {
			ns := el.Nodes()
			open := len(ns) < 2 || ns[0] < 0 || ns[1] < 0 ||
				ns[0] >= len(inLoop) || ns[1] >= len(inLoop) ||
				!inLoop[ns[0]] || !inLoop[ns[1]]
			el.SetOpenPin(open)
			if open || el.Isolated() {
				el.ResetNonLinear()
			}
			continue
		}
		if el.Type() == "dc_current_source" {
			ns := el.Nodes()
			if len(ns) < 2 || ns[0] == ns[1] {
				el.SetOpenCircuit(false)
			} else {
				el.SetOpenCircuit(!hasConductivePath(elems, i, ns[0], ns[1], inputs))
			}
			continue
		}
		if el.IsNonLinear() && el.Isolated() {
			el.ResetNonLinear()
		}
	}
}

func hasConductivePath(elems []Element, skipIdx, start, target int, inputs map[string]bool) bool {
	if start < 0 || target < 0 {
		return false
	}
	if start == target {
		return true
	}
	adj := make(map[int][]int)
	for i, el := range elems {
		if i == skipIdx || el.Isolated() {
			continue
		}
		for _, edge := range el.ConductiveEdges(inputs) {
			u, v := edge[0], edge[1]
			if u >= 0 && v >= 0 && u != v {
				adj[u] = append(adj[u], v)
				adj[v] = append(adj[v], u)
			}
		}
	}
	visited := map[int]bool{start: true}
	queue := []int{start}
	for head := 0; head < len(queue); head++ {
		cur := queue[head]
		for _, nxt := range adj[cur] {
			if nxt == target {
				return true
			}
			if !visited[nxt] {
				visited[nxt] = true
				queue = append(queue, nxt)
			}
		}
	}
	return false
}

// DetectDirectSourceShort checks if any ideal voltage source has both terminals on the same node.
func DetectDirectSourceShort(elems []Element) *ShortCircuitInfo {
	for _, el := range elems {
		if !el.IsIdealVoltageSource() {
			continue
		}
		ns := el.Nodes()
		if len(ns) >= 2 && ns[0] == ns[1] {
			return &ShortCircuitInfo{
				Active:  true,
				Message: "Kısa Devre: Gerilim kaynağı uçları doğrudan birleşti!",
			}
		}
	}
	return nil
}

// DetectTopologicalShortCircuit detects true ideal voltage-source / ammeter loops only.
func DetectTopologicalShortCircuit(numNodes int, elems []Element) *ShortCircuitInfo {
	uf := NewDSU(numNodes + 1)
	for _, el := range elems {
		if el.Isolated() {
			continue
		}
		isIdealVS := el.IsIdealVoltageSource()
		isAmmeter := el.Type() == "ammeter"
		if !isIdealVS && !isAmmeter {
			continue
		}
		ns := el.Nodes()
		if len(ns) < 2 || ns[0] < 0 || ns[1] < 0 || ns[0] > numNodes || ns[1] > numNodes {
			continue
		}
		if ns[0] == ns[1] {
			msg := "Kısa Devre / Tekil Döngü: Ampermetre uçları doğrudan birleşti!"
			if isIdealVS {
				msg = "Kısa Devre: Gerilim kaynağı uçları doğrudan birleşti!"
			}
			return &ShortCircuitInfo{Active: true, Message: msg}
		}
		if uf.Find(ns[0]) == uf.Find(ns[1]) {
			return &ShortCircuitInfo{
				Active:  true,
				Message: "Kısa Devre / Tekil Döngü: Paralel ideal gerilim kaynakları veya kısa devre ampermetresi!",
			}
		}
		uf.Union(ns[0], ns[1])
	}
	return nil
}

func snapshotElemsState(elems []Element, x []float64) ([]any, []float64) {
	mem := make([]any, len(elems))
	for i, el := range elems {
		mem[i] = el.SaveMemory()
	}
	xCopy := make([]float64, len(x))
	copy(xCopy, x)
	return mem, xCopy
}

func restoreElemsState(elems []Element, x, xCopy []float64, mem []any) {
	for i, el := range elems {
		el.RestoreMemory(mem[i])
	}
	copy(x, xCopy)
}
