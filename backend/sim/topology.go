package sim

import (
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/mkkurisu/cu-sim/backend/models"
)

const eps = 1.0

// TopologyResult holds per-wire net colors, pin net tags, net roots, and short status.
type TopologyResult struct {
	WireTypes    map[string]string
	WireRoots    map[string]int
	PinNetTags   map[string][]map[string]bool
	PinRoots     map[string][]int
	ShortRoots   map[int]bool
	ShortCircuit *models.ShortCircuitInfo
}

type dsu struct{ parent []int }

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
	closed := make(map[string][][2]int, len(p.Components))
	for _, c := range p.Components {
		pressed := inputs[c.ID]
		if (c.Type == "push_button" && pressed) || (c.Type == "push_button_nc" && !pressed) {
			closed[c.ID] = [][2]int{{0, 1}}
		}
	}
	return AnalyzeTopologyWithContacts(p, closed)
}

// AnalyzeTopologyWithContacts computes nets given bridged pin pairs per component ID.
func AnalyzeTopologyWithContacts(p models.Project, closedPairs map[string][][2]int) TopologyResult {
	res := TopologyResult{
		WireTypes:  make(map[string]string, len(p.Wires)),
		WireRoots:  make(map[string]int, len(p.Wires)),
		PinNetTags: make(map[string][]map[string]bool, len(p.Components)),
		PinRoots:   make(map[string][]int, len(p.Components)),
		ShortRoots: make(map[int]bool),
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
			pins = append(pins, pinEntry{idx: idx, x: wx, y: wy, tag: sourceTagForPin(c.Type, pin)})
			indices[j] = idx
			if c.Type == "ground_pe" {
				groundIndices = append(groundIndices, idx)
			}
		}
		compPinIdx[c.ID] = indices
	}

	uf := newDSU(numWires + len(pins))

	// Union two wires ONLY when an endpoint of one lies on the other (never X-crossing).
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

	// Union closed pin pairs for switches, buttons, JOG, contacts, fuses, and relays.
	for _, c := range p.Components {
		idxs := compPinIdx[c.ID]
		for _, pair := range closedPairs[c.ID] {
			if pair[0] < len(idxs) && pair[1] < len(idxs) {
				uf.union(idxs[pair[0]], idxs[pair[1]])
			}
		}
	}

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
		pinRootList := make([]int, len(idxs))
		for j, pIdx := range idxs {
			r := uf.find(pIdx)
			pinRootList[j] = r
			pinTagList[j] = netTags[r]
		}
		res.PinNetTags[c.ID] = pinTagList
		res.PinRoots[c.ID] = pinRootList
	}

	var firstMsg string
	for root, tags := range netTags {
		if len(tags) >= 2 && (hasPhaseTag(tags) || (tags["DC+"] && tags["DC-"])) {
			res.ShortRoots[root] = true
			if firstMsg == "" {
				firstMsg = formatShortMessage(tags)
			}
		}
	}

	var shortedWireIDs []string
	for i, w := range p.Wires {
		root := uf.find(i)
		res.WireRoots[w.ID] = root
		if res.ShortRoots[root] {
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

	if len(res.ShortRoots) > 0 {
		res.ShortCircuit = &models.ShortCircuitInfo{
			Active:  true,
			Message: firstMsg,
			WireIDs: shortedWireIDs,
		}
	}
	return res
}

func pinWorldPos(c models.Component, p models.Pin) (float64, float64) {
	rot := math.Mod(math.Mod(c.Rotation, 360.0)+360.0, 360.0)
	rad := rot * math.Pi / 180.0
	cos, sin := math.Cos(rad), math.Sin(rad)
	if math.Abs(math.Mod(rot, 90.0)) < 1e-6 {
		cos, sin = math.Round(cos), math.Round(sin)
	}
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
	return (math.Abs((px-x1)*dy-(py-y1)*dx) / length) <= eps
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
		if pin.Name == "L1" || pin.Name == "L2" || pin.Name == "L3" || pin.Name == "N" || pin.Name == "PE" {
			return pin.Name
		}
	case "power_source":
		if pin.ID == "p1" {
			return "L1"
		}
		if pin.ID == "p2" {
			return "N"
		}
	case "dc_source", "src_dc", "battery":
		if pin.ID == "p1" || pin.Name == "+" || pin.Name == "VCC" {
			return "DC+"
		}
		if pin.ID == "p2" || pin.Name == "-" || pin.Name == "GND" {
			return "DC-"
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
