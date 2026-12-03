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
