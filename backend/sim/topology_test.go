package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func makeComp(id, typ string, x, y float64, pins []models.Pin) models.Component {
	return models.Component{ID: id, Type: typ, X: x, Y: y, Pins: pins}
}

func TestCrossingWiresDoNotConnect(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("c1", "src_l1", 0, 100, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("c2", "src_n", 100, 0, []models.Pin{{ID: "p1", Name: "N", RelX: 0, RelY: 20}}),
	}
	// Horizontal L1 wire (20,100)->(200,100), vertical N wire (100,20)->(100,200)
	p.Wires = []models.Wire{
		{ID: "w1", X1: 20, Y1: 100, X2: 200, Y2: 100},
		{ID: "w2", X1: 100, Y1: 20, X2: 100, Y2: 200},
	}

	res := AnalyzeTopology(p, nil)
	if res.ShortCircuit != nil && res.ShortCircuit.Active {
		t.Fatalf("expected no short circuit on crossing wires, got: %+v", res.ShortCircuit)
	}
	if res.WireTypes["w1"] != "L1" || res.WireTypes["w2"] != "N" {
		t.Fatalf("expected w1=L1, w2=N, got %+v", res.WireTypes)
	}
}

func TestTJunctionConnectsAndDetectsShortCircuit(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("c1", "src_l1", 0, 100, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("c2", "src_n", 100, 0, []models.Pin{{ID: "p1", Name: "N", RelX: 0, RelY: 20}}),
	}
	// w2 terminates at (100, 100) right on w1 -> T-junction!
	p.Wires = []models.Wire{
		{ID: "w1", X1: 20, Y1: 100, X2: 200, Y2: 100},
		{ID: "w2", X1: 100, Y1: 20, X2: 100, Y2: 100},
	}

	res := AnalyzeTopology(p, nil)
	if res.ShortCircuit == nil || !res.ShortCircuit.Active {
		t.Fatalf("expected short circuit on T-junction between L1 and N")
	}
	if res.WireTypes["w1"] != "SHORT" || res.WireTypes["w2"] != "SHORT" {
		t.Fatalf("expected both wires marked SHORT, got %+v", res.WireTypes)
	}
}

func TestLoadPreventsShortCircuit(t *testing.T) {
	p := models.NewEmptyProject("electronics")
	p.Components = []models.Component{
		makeComp("c1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("r1", "resistor", 100, 0, []models.Pin{
			{ID: "p1", Name: "1", RelX: -40, RelY: 0},
			{ID: "p2", Name: "2", RelX: 40, RelY: 0},
		}),
		makeComp("c2", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 20, Y1: 0, X2: 60, Y2: 0},
		{ID: "w2", X1: 140, Y1: 0, X2: 180, Y2: 0},
	}

	res := AnalyzeTopology(p, nil)
	if res.ShortCircuit != nil && res.ShortCircuit.Active {
		t.Fatalf("expected no short circuit across resistor, got %+v", res.ShortCircuit)
	}
	if res.WireTypes["w1"] != "L1" || res.WireTypes["w2"] != "N" {
		t.Fatalf("expected w1=L1, w2=N, got %+v", res.WireTypes)
	}
}

func TestButtonPressBridgesContacts(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("c1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("s1", "push_button", 100, 0, []models.Pin{
			{ID: "p1", Name: "3", RelX: -40, RelY: 0},
			{ID: "p2", Name: "4", RelX: 40, RelY: 0},
		}),
		makeComp("c2", "src_n", 200, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w1", X1: 20, Y1: 0, X2: 60, Y2: 0},
		{ID: "w2", X1: 140, Y1: 0, X2: 180, Y2: 0},
	}

	resOpen := AnalyzeTopology(p, map[string]bool{"s1": false})
	if resOpen.ShortCircuit != nil && resOpen.ShortCircuit.Active {
		t.Fatalf("expected no short circuit when NO button is open")
	}

	resClosed := AnalyzeTopology(p, map[string]bool{"s1": true})
	if resClosed.ShortCircuit == nil || !resClosed.ShortCircuit.Active {
		t.Fatalf("expected short circuit when NO button shorts L1 to N")
	}
}

func TestThreePhaseSourceAndPinOnWireInterior(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("q1", "src_3ph", 0, 0, []models.Pin{
			{ID: "p1", Name: "L1", RelX: 40, RelY: -20},
			{ID: "p2", Name: "L2", RelX: 40, RelY: 0},
			{ID: "p3", Name: "L3", RelX: 40, RelY: 20},
		}),
		makeComp("pe1", "ground_pe", 120, 40, []models.Pin{
			{ID: "p1", Name: "PE", RelX: 0, RelY: -20},
		}),
	}
	// w1 runs along L1 (y=-20), w2 connects L2 pin to L1 wire -> L1-L2 short circuit;
	// w3 runs along L3 (y=20) and passes right through PE pin at (120, 20) -> L3-PE short!
	p.Wires = []models.Wire{
		{ID: "w1", X1: 40, Y1: -20, X2: 140, Y2: -20},
		{ID: "w3", X1: 40, Y1: 20, X2: 200, Y2: 20},
	}

	res := AnalyzeTopology(p, nil)
	if res.WireTypes["w1"] != "L1" {
		t.Fatalf("expected w1=L1, got %q", res.WireTypes["w1"])
	}
	if res.ShortCircuit == nil || !res.ShortCircuit.Active || res.WireTypes["w3"] != "SHORT" {
		t.Fatalf("expected L3-PE short when PE pin touches interior of w3, got %+v (%+v)", res.ShortCircuit, res.WireTypes)
	}
}

func TestWireEndpointOnComponentLeadConnects(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	// Lamp H1 has extended left pin lead from x=40 (pin tip) to x=84 (bodyEdge=16 at X=100 -> x=84).
	p.Components = []models.Component{
		makeComp("src_l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("act_h1", "signal_lamp", 100, 0, []models.Pin{
			{ID: "p1", Name: "X1", RelX: -60, RelY: 0},
			{ID: "p2", Name: "X2", RelX: 40, RelY: 0},
		}),
		makeComp("src_n", "src_n", 180, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	// Wire w1 ends at (60, 0), strictly on act_h1's left lead segment [(40,0)..(84,0)], NOT at pin tip (40,0).
	p.Wires = []models.Wire{
		{ID: "w1", X1: 20, Y1: 0, X2: 60, Y2: 0},
		{ID: "w2", X1: 140, Y1: 0, X2: 160, Y2: 0},
	}

	res := AnalyzeTopology(p, nil)
	if res.WireTypes["w1"] != "L1" {
		t.Fatalf("expected w1=L1 via lead T-junction, got %q", res.WireTypes["w1"])
	}
	if res.PinNodeIDs["act_h1"][0] != res.WireNodeIDs["w1"] {
		t.Fatalf("expected H1 pin 0 and w1 to share copper nodeId, got %q vs %q", res.PinNodeIDs["act_h1"][0], res.WireNodeIDs["w1"])
	}
	if !res.PinNetTags["act_h1"][0]["L1"] || !res.PinNetTags["act_h1"][1]["N"] {
		t.Fatalf("expected H1 energized via lead T-junction, got tags=%+v", res.PinNetTags["act_h1"])
	}
}

func TestComponentPinOnComponentLeadConnects(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	// Lamp H1 left lead spans [(40, 0)..(84, 0)]; L1 source rotated 90deg has pin at (60, 0) touching H1's lead.
	p.Components = []models.Component{
		{ID: "src_l1", Type: "src_l1", X: 60, Y: -20, Rotation: 90, Pins: []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}},
		makeComp("act_h1", "signal_lamp", 100, 0, []models.Pin{
			{ID: "p1", Name: "X1", RelX: -60, RelY: 0},
			{ID: "p2", Name: "X2", RelX: 40, RelY: 0},
		}),
	}

	res := AnalyzeTopology(p, nil)
	if res.PinNodeIDs["act_h1"][0] != res.PinNodeIDs["src_l1"][0] {
		t.Fatalf("expected pin touching component lead to share copper nodeId, got %q vs %q",
			res.PinNodeIDs["act_h1"][0], res.PinNodeIDs["src_l1"][0])
	}
	if !res.PinNetTags["act_h1"][0]["L1"] {
		t.Fatalf("expected H1 pin 0 to receive L1 from pin-on-lead T-junction, got %+v", res.PinNetTags["act_h1"])
	}
}

func TestWireCrossingComponentLeadDoesNotConnect(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	// Resistor R1 horizontal lead spans [(40, 100)..(80, 100)]. Vertical N wire crosses at (60, 100) without ending there.
	p.Components = []models.Component{
		makeComp("src_l1", "src_l1", 0, 100, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("pas_r1", "resistor", 100, 100, []models.Pin{
			{ID: "p1", Name: "1", RelX: -60, RelY: 0},
			{ID: "p2", Name: "2", RelX: 40, RelY: 0},
		}),
		{ID: "src_n", Type: "src_n", X: 60, Y: 0, Rotation: 90, Pins: []models.Pin{{ID: "p1", Name: "N", RelX: 20, RelY: 0}}},
	}
	p.Wires = []models.Wire{
		{ID: "w_l1", X1: 20, Y1: 100, X2: 40, Y2: 100},
		{ID: "w_cross", X1: 60, Y1: 20, X2: 60, Y2: 200},
	}

	res := AnalyzeTopology(p, nil)
	if res.ShortCircuit != nil && res.ShortCircuit.Active {
		t.Fatalf("expected wire crossing straight over lead NOT to connect or short, got %+v", res.ShortCircuit)
	}
	if res.WireNodeIDs["w_cross"] == res.PinNodeIDs["pas_r1"][0] {
		t.Fatalf("expected crossing wire and crossed lead to keep distinct nodeIds, got %q", res.WireNodeIDs["w_cross"])
	}
}

func TestPreClosedPairsWireNodeIDsDistinguishFuseSides(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("src_l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		makeComp("prot_f1", "fuse", 100, 0, []models.Pin{
			{ID: "p1", Name: "1", RelX: -40, RelY: 0},
			{ID: "p2", Name: "2", RelX: 40, RelY: 0},
		}),
		makeComp("act_h1", "signal_lamp", 220, 0, []models.Pin{
			{ID: "p1", Name: "X1", RelX: -40, RelY: 0},
			{ID: "p2", Name: "X2", RelX: 40, RelY: 0},
		}),
		makeComp("src_n", "src_n", 280, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	}
	p.Wires = []models.Wire{
		{ID: "w_in_a", X1: 20, Y1: 0, X2: 40, Y2: 0},
		{ID: "w_in_b", X1: 40, Y1: 0, X2: 60, Y2: 0},
		{ID: "w_out", X1: 140, Y1: 0, X2: 180, Y2: 0},
	}

	closed := map[string][][2]int{"prot_f1": {{0, 1}}}
	res := AnalyzeTopologyWithContacts(p, closed)
	if res.WireTypes["w_in_a"] != "L1" || res.WireTypes["w_out"] != "L1" {
		t.Fatalf("expected both fuse sides colored L1, got %+v", res.WireTypes)
	}
	if res.WireNodeIDs["w_in_a"] != res.WireNodeIDs["w_in_b"] {
		t.Fatalf("expected directly connected copper wires w_in_a & w_in_b to share WireNodeIDs, got %q vs %q",
			res.WireNodeIDs["w_in_a"], res.WireNodeIDs["w_in_b"])
	}
	if res.WireNodeIDs["w_in_a"] == res.WireNodeIDs["w_out"] {
		t.Fatalf("expected fuse input wire and output wire to have DISTINCT copper WireNodeIDs, both got %q",
			res.WireNodeIDs["w_in_a"])
	}
}
