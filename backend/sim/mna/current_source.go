package mna

const (
	currentSourceComplianceV = 100.0
	currentSourceClampG      = 1e3
	currentSourceG           = 1e-12
)

func updateCurrentSourceOpenState(elems []Elem, inputs map[string]bool) {
	for i := range elems {
		el := &elems[i]
		if el.compType != "dc_current_source" {
			continue
		}
		if el.n0 == el.n1 {
			el.openCircuit = false
			continue
		}
		el.openCircuit = !hasConductivePath(elems, i, el.n0, el.n1, inputs)
		if el.openCircuit {
			el.clampState = 0
		}
	}
}

func hasConductivePath(elems []Elem, skipIdx, start, target int, inputs map[string]bool) bool {
	if start < 0 || target < 0 {
		return false
	}
	if start == target {
		return true
	}
	adj := make(map[int][]int)
	addEdge := func(u, v int) {
		if u >= 0 && v >= 0 && u != v {
			adj[u] = append(adj[u], v)
			adj[v] = append(adj[v], u)
		}
	}
	for i, el := range elems {
		if i == skipIdx || el.isolated {
			continue
		}
		switch el.compType {
		case "voltmeter":
			continue
		case "switch_spst":
			if isSwitchClosed(el, inputs) {
				addEdge(el.n0, el.n1)
			}
		case "potentiometer":
			addEdge(el.n0, el.n1)
			addEdge(el.n1, el.n2)
		case "bjt_npn", "bjt_pnp", "jfet_n", "jfet_p", "mosfet_n", "mosfet_p":
			addEdge(el.n0, el.n2)
			addEdge(el.n1, el.n2)
		default:
			addEdge(el.n0, el.n1)
		}
	}
	visited := map[int]bool{start: true}
	queue := []int{start}
	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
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

func stampCurrentSourceMatrix(a []float64, dim int, el Elem) {
	if el.clampState != 0 {
		stampConductance(a, dim, el.n0, el.n1, currentSourceClampG)
		return
	}
	stampConductance(a, dim, el.n0, el.n1, currentSourceG)
}

func stampCurrentSourceRHS(z []float64, el Elem, srcScale float64) {
	if el.openCircuit {
		return
	}
	if el.clampState > 0 {
		addCurrentSource(z, el.n0, el.n1, currentSourceClampG*currentSourceComplianceV)
		return
	}
	if el.clampState < 0 {
		addCurrentSource(z, el.n0, el.n1, -currentSourceClampG*currentSourceComplianceV)
		return
	}
	addCurrentSource(z, el.n0, el.n1, el.current*srcScale)
}

func checkCurrentSourceCompliance(x []float64, elems []Elem) bool {
	changed := false
	for i := range elems {
		el := &elems[i]
		if el.compType != "dc_current_source" || el.openCircuit {
			continue
		}
		v := nodeVolt(x, el.n0) - nodeVolt(x, el.n1)
		if el.clampState == 0 {
			if el.current > 0 && v > currentSourceComplianceV {
				el.clampState = 1
				changed = true
			} else if el.current < 0 && v < -currentSourceComplianceV {
				el.clampState = -1
				changed = true
			}
		} else if el.clampState > 0 {
			iOut := currentSourceClampG * (currentSourceComplianceV - v)
			if iOut > el.current*1.001 {
				el.clampState = 0
				changed = true
			}
		} else if el.clampState < 0 {
			iOut := currentSourceClampG * (-currentSourceComplianceV - v)
			if iOut < el.current*1.001 {
				el.clampState = 0
				changed = true
			}
		}
	}
	return changed
}

func evalCurrentSource(el *Elem, v float64) {
	if el.openCircuit {
		el.voltInst = 0
		el.curInst = 0
		return
	}
	if el.clampState > 0 {
		el.curInst = currentSourceClampG * (v - currentSourceComplianceV)
		return
	}
	if el.clampState < 0 {
		el.curInst = currentSourceClampG * (v + currentSourceComplianceV)
		return
	}
	el.curInst = -el.current + v*currentSourceG
}
