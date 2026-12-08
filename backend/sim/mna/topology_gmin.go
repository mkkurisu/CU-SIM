package mna

const (
	gminFloat = 1e-9
	gminLoop  = 1e-15
)

// computeNodeGMin separates closed-loop nodes from open-circuit/floating stubs.
// Closed-loop nodes receive gminLoop (1e-15 S << diodeRevG) so reverse-biased series diodes
// share reverse voltage symmetrically without leaking through node gmin.
func computeNodeGMin(numNodes int, elems []Elem, inputs map[string]bool) ([]float64, []bool) {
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
		if el.isolated || el.compType == "voltmeter" {
			continue
		}
		switch el.compType {
		case "switch_spst":
			if isSwitchClosed(el, inputs) {
				addEdge(el.n0, el.n1)
			}
		case "dc_current_source":
			if !el.openCircuit {
				addEdge(el.n0, el.n1)
			}
		case "potentiometer":
			addEdge(el.n0, el.n1)
			addEdge(el.n1, el.n2)
		case "bjt_npn", "bjt_pnp":
			addEdge(el.n0, el.n1)
			addEdge(el.n0, el.n2)
			addEdge(el.n1, el.n2)
		case "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			addEdge(el.n1, el.n2)
			addEdge(el.n0, el.n2)
		default:
			addEdge(el.n0, el.n1)
		}
	}

	reachable := make([]bool, numNodes+1)
	reachable[0] = true
	queue := []int{0}
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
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
	for len(peelQ) > 0 {
		u := peelQ[0]
		peelQ = peelQ[1:]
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
			nodeGMin[i] = gminLoop
		} else {
			nodeGMin[i] = gminFloat
		}
	}
	// FET gates are anchored to their source via gGate (1e-8 S); keep gate nodes at gminLoop
	// so gminFloat (1e-9 S) never drags a floating gate toward 0 V.
	for _, el := range elems {
		if el.isolated || !isFETType(el.compType) {
			continue
		}
		if el.n0 > 0 && el.n0 <= numNodes && el.n2 >= 0 && el.n2 <= numNodes && reachable[el.n2] {
			nodeGMin[el.n0] = gminLoop
		}
	}
	return nodeGMin, inLoop
}

func updateOpenSemiconductors(elems []Elem, inLoop []bool) {
	for i := range elems {
		el := &elems[i]
		switch el.compType {
		case "diode", "led", "zener_diode":
			open := el.n0 < 0 || el.n1 < 0 || el.n0 >= len(inLoop) || el.n1 >= len(inLoop) || !inLoop[el.n0] || !inLoop[el.n1]
			el.openPin = open
			if open || el.isolated {
				el.conducting = false
				el.v1Op = 0
				el.semiRegion = 0
			}
		case "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			if el.isolated {
				el.v1Op = 0
				el.v2Op = 0
				el.semiRegion = 0
			}
		}
	}
}
