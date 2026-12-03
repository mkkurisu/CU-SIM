package sim

import (
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const eps = 1.0

// TopologyResult holds per-wire net colors, pin net tags, and short-circuit status.
type TopologyResult struct {
	WireTypes    map[string]string
	PinNetTags   map[string][]map[string]bool
	ShortCircuit *models.ShortCircuitInfo
}

type dsu struct {
	parent []int
}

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
	idx int
	x   float64
	y   float64
	tag string
}

// AnalyzeTopology computes electrical nets using interactive button inputs only.
func AnalyzeTopology(p models.Project, inputs map[string]bool) TopologyResult {
	closed := make(map[string]bool, len(p.Components))
	for _, c := range p.Components {
		pressed := inputs[c.ID]
		if (c.Type == "push_button" && pressed) || (c.Type == "push_button_nc" && !pressed) {
			closed[c.ID] = true
		}
	}
	return AnalyzeTopologyWithContacts(p, closed)
}

// AnalyzeTopologyWithContacts computes nets given a map of closed 2-pin switches/contacts.
func AnalyzeTopologyWithContacts(p models.Project, closedComps map[string]bool) TopologyResult {
	res := TopologyResult{
		WireTypes:  make(map[string]string, len(p.Wires)),
		PinNetTags: make(map[string][]map[string]bool, len(p.Components)),
	}
	numWires := len(p.Wires)
	var pins []pinEntry
	compPinIdx := make(map[string][]int, len(p.Components))
	var groundIndices []int

	for _, c := range p.Components {
		indices := make([]int, len(c.Pins))
		for j, pin := range c.Pins {
			idx := numWires + len(pins)
			wx, wy := pinWorldPos(c, pin)
			tag := sourceTagForPin(c.Type, pin)
			pins = append(pins, pinEntry{idx: idx, x: wx, y: wy, tag: tag})
			indices[j] = idx
			if c.Type == "ground_pe" {
				groundIndices = append(groundIndices, idx)
			}
		}
		compPinIdx[c.ID] = indices
	}

	uf := newDSU(numWires + len(pins))

	// Union two wires ONLY when an endpoint of one lies on the other (never on X-crossing).
	for i := 0; i < numWires; i++ {
		wi := p.Wires[i]
		for j := i + 1; j < numWires; j++ {
			wj := p.Wires[j]
			if wiresConnect(wi, wj) {
				uf.union(i, j)
			}
		}
	}

	// Union pins with wires they touch and other pins at the exact same point.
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

	// Union all Ground/PE symbols into one common node.
	for i := 1; i < len(groundIndices); i++ {
		uf.union(groundIndices[0], groundIndices[i])
	}

	// Union closed switches, buttons, and 1-pole / 3-pole contacts.
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		if !closedComps[c.ID] {
			continue
		}
		if len(idxs) == 2 {
			uf.union(idxs[0], idxs[1])
		} else if len(idxs) == 6 {
			uf.union(idxs[0], idxs[1])
			uf.union(idxs[2], idxs[3])
			uf.union(idxs[4], idxs[5])
		}
	}

	// Gather source tags per net root.
	netTags := make(map[int]map[string]bool)
	for _, pe := range pins {
		if pe.tag == "" {
			continue
		}
		root := uf.find(pe.idx)
		if netTags[root] == nil {
			netTags[root] = make(map[string]bool)
		}
		netTags[root][pe.tag] = true
	}

	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		pinTagList := make([]map[string]bool, len(idxs))
		for j, pIdx := range idxs {
			pinTagList[j] = netTags[uf.find(pIdx)]
		}
		res.PinNetTags[c.ID] = pinTagList
	}

	shortRoots := make(map[int]bool)
	var firstMsg string
	for root, tags := range netTags {
		if len(tags) >= 2 && hasPhaseTag(tags) {
			shortRoots[root] = true
			if firstMsg == "" {
				firstMsg = formatShortMessage(tags)
			}
		}
	}

	var shortedWireIDs []string
	for i, w := range p.Wires {
		root := uf.find(i)
		if shortRoots[root] {
			res.WireTypes[w.ID] = "SHORT"
			shortedWireIDs = append(shortedWireIDs, w.ID)
			continue
		}
		tags := netTags[root]
		if len(tags) == 1 {
			for tag := range tags {
				res.WireTypes[w.ID] = tag
			}
		} else {
			res.WireTypes[w.ID] = "NONE"
		}
	}

	if len(shortRoots) > 0 {
		res.ShortCircuit = &models.ShortCircuitInfo{
			Active:  true,
			Message: firstMsg,
			WireIDs: shortedWireIDs,
		}
	}
	return res
}

func pinWorldPos(c models.Component, p models.Pin) (float64, float64) {
	rad := float64(c.Rotation) * math.Pi / 180.0
	cos := math.Round(math.Cos(rad))
	sin := math.Round(math.Sin(rad))
	return c.X + p.RelX*cos - p.RelY*sin, c.Y + p.RelX*sin + p.RelY*cos
}

func wiresConnect(a, b models.Wire) bool {
	return pointOnSegment(a.X1, a.Y1, b.X1, b.Y1, b.X2, b.Y2) ||
		pointOnSegment(a.X2, a.Y2, b.X1, b.Y1, b.X2, b.Y2) ||
		pointOnSegment(b.X1, b.Y1, a.X1, a.Y1, a.X2, a.Y2) ||
		pointOnSegment(b.X2, b.Y2, a.X1, a.Y1, a.X2, a.Y2)
}

func pointOnSegment(px, py, x1, y1, x2, y2 float64) bool {
	minX, maxX := math.Min(x1, x2)-eps, math.Max(x1, x2)+eps
	minY, maxY := math.Min(y1, y2)-eps, math.Max(y1, y2)+eps
	if px < minX || px > maxX || py < minY || py > maxY {
		return false
	}
	dx, dy := x2-x1, y2-y1
	length := math.Hypot(dx, dy)
	if length <= eps {
		return math.Hypot(px-x1, py-y1) <= eps
	}
	cross := math.Abs((px-x1)*dy - (py-y1)*dx)
	return (cross / length) <= eps
}

func sourceTagForPin(compType string, pin models.Pin) string {
	switch compType {
	case "src_l1":
		return "L1"
	case "src_l2":
		return "L2"
	case "src_l3":
		return "L3"
	case "src_n":
		return "N"
	case "ground_pe":
		return "PE"
	case "src_3ph":
		switch pin.Name {
		case "L1", "L2", "L3", "N", "PE":
			return pin.Name
		}
	case "power_source":
		if pin.ID == "p1" {
			return "L1"
		}
		if pin.ID == "p2" {
			return "N"
		}
	}
	return ""
}

func hasPhaseTag(tags map[string]bool) bool {
	return tags["L1"] || tags["L2"] || tags["L3"]
}

func formatShortMessage(tags map[string]bool) string {
	list := make([]string, 0, len(tags))
	for k := range tags {
		list = append(list, k)
	}
	sort.Strings(list)
	return fmt.Sprintf("Kısa Devre Tespit Edildi: %s doğrudan birleşti!", strings.Join(list, " ve "))
}
