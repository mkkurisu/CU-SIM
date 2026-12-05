package sim

import (
	"testing"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func TestPrefixedIDMatchingAndCopyIncrement(t *testing.T) {
	p := models.NewEmptyProject("electromechanical")
	p.Components = []models.Component{
		makeComp("src_l1", "src_l1", 0, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		{ID: "coil_k1", Type: "contactor_coil", Label: "K1", X: 60, Y: 0, Pins: twoPin("A1", "A2")},
		makeComp("src_n", "src_n", 120, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
		{ID: "cont_k1_1", Type: "contact_no", Label: "K1", X: 200, Y: 0, Pins: twoPin("13", "14")},
		{ID: "tmr_t1", Type: "timer_coil", Label: "T1", X: 60, Y: 60, Props: map[string]any{"delaySec": 0.1}, Pins: twoPin("A1", "A2")},
		{ID: "cont_t1_1", Type: "contact_no", Label: "T1", X: 200, Y: 60, Pins: twoPin("13", "14")},
		{ID: "cont_k2_1", Type: "contact_no", Label: "K2", X: 260, Y: 0, Pins: twoPin("13", "14")},
		{ID: "cont_k3_1", Type: "contact_no", Label: "K3", X: 320, Y: 0, Pins: twoPin("13", "14")},
	}
	p.Wires = []models.Wire{
		{ID: "w_t1", X1: 20, Y1: 0, X2: 20, Y2: 60},
		{ID: "w_t2", X1: 100, Y1: 0, X2: 100, Y2: 60},
	}

	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)
	var snap models.TickSnapshot
	for i := 0; i < 6; i++ {
		snap = c.Step()
	}
	if !snap.ComponentStates["coil_k1"] || !snap.ComponentStates["cont_k1_1"] {
		t.Fatalf("expected coil_k1 to match cont_k1_1, states=%+v", snap.ComponentStates)
	}
	if !snap.ComponentStates["tmr_t1"] || !snap.ComponentStates["cont_t1_1"] {
		t.Fatalf("expected tmr_t1 to match cont_t1_1 after delay, states=%+v", snap.ComponentStates)
	}

	nextCoil := NextCopyLabelForPrefix("K1", "contactor_coil", p.Components)
	if nextCoil != "K2" {
		t.Fatalf("expected copying coil_k1 with cont_k2_1 & cont_k3_1 present to yield K2, got %q", nextCoil)
	}
}

func TestLiveEditingWhileRunningPreservesMotorAndHeat(t *testing.T) {
	p := buildCalibMotorCircuit(25.0, "C", 2.0, 4.8, 2.2, false)
	c := NewController(nil)
	c.SetProject(p)
	c.SetSpeed(5.0)

	// Start in running mode and advance briefly so motor builds speed and thermal relay builds heat.
	c.mu.Lock()
	c.status = models.SimRunning
	c.mu.Unlock()
	for i := 0; i < 20; i++ {
		c.mu.Lock()
		c.advanceTickLocked(0.05)
		c.mu.Unlock()
	}

	before := c.Snapshot()
	if before.MotorSpeeds["mo1"] <= 0.1 || before.ThermalHeat["fr1"] <= 0.0 {
		t.Fatalf("expected active motor speed & thermal heat before live edit, got speed=%.3f heat=%.3f",
			before.MotorSpeeds["mo1"], before.ThermalHeat["fr1"])
	}

	// Live edit while running: add L1, H1 lamp, and N directly onto the running project.
	p.Components = append(p.Components,
		makeComp("src_l1_live", "src_l1", 200, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		models.Component{ID: "act_h1", Type: "signal_lamp", Label: "H1", X: 260, Y: 0, Pins: twoPin("X1", "X2")},
		makeComp("src_n_live", "src_n", 320, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	)
	snap := c.SetProject(p)
	if snap.Status != models.SimRunning {
		t.Fatalf("expected controller to remain SimRunning on live edit, got %s", snap.Status)
	}
	if !snap.ComponentStates["act_h1"] {
		t.Fatalf("expected newly added lamp act_h1 to energize immediately during live edit")
	}
	if snap.MotorSpeeds["mo1"] != before.MotorSpeeds["mo1"] || snap.ThermalHeat["fr1"] != before.ThermalHeat["fr1"] {
		t.Fatalf("expected live edit to preserve motor speed & thermal heat: before=(%.3f,%.3f) after=(%.3f,%.3f)",
			before.MotorSpeeds["mo1"], before.ThermalHeat["fr1"], snap.MotorSpeeds["mo1"], snap.ThermalHeat["fr1"])
	}
	if len(snap.ActiveCompPaths["act_h1"]) < 2 {
		t.Fatalf("expected ActiveCompPaths populated for energized wireless component act_h1, got %+v", snap.ActiveCompPaths)
	}
}

func TestElevatorAndGateMechanicalJamOverloadRamp(t *testing.T) {
	// 1. Unprotected elevator jam: saved loadRatio stays 0.5, current climbs, halts at 300%.
	p := buildMotorAndLimitProject(true, "momentary")
	c := NewController(nil)
	c.SetProject(p)
	c.ConfigureScenario(models.ScenarioConfig{Type: "elevator", Enabled: true})
	c.SetSpeed(5.0)

	var snap models.TickSnapshot
	sawJamRamp := false
	for i := 0; i < 300 && snap.Status != models.SimError; i++ {
		snap = c.Step()
		if snap.Scenario.JamLoadRatio > 1.2 && snap.Scenario.JamLoadRatio < 3.0 {
			sawJamRamp = true
		}
	}
	if !sawJamRamp {
		t.Fatalf("expected gradual mechanical jam overload ramp before 300%% fault")
	}
	if snap.Status != models.SimError || snap.Scenario.FaultMessage != "HATA: Mekanik sıkışma — Aşırı yük (%300) nedeniyle motor hasar gördü!" {
		t.Fatalf("expected 300%% jam SimError on elevator, got status=%s msg=%q", snap.Status, snap.Scenario.FaultMessage)
	}
	if p.Components[2].Props["loadRatio"] != 0.5 {
		t.Fatalf("expected user saved loadRatio to remain untouched (0.5), got %v", p.Components[2].Props["loadRatio"])
	}

	// 2. Protected elevator: 4.8A Class 10A thermal relay trips via FR1 NC contact before 300% motor destruction.
	pProt := buildCalibMotorCircuit(25.0, "C", 4.8, 4.8, 2.2, false)
	pProt.Components[3].Label = "MO1"
	pProt.Components = append(pProt.Components,
		makeComp("ctrl_l1", "src_l1", 200, 0, []models.Pin{{ID: "p1", Name: "L1", RelX: 20, RelY: 0}}),
		models.Component{ID: "cont_fr1_1", Type: "contact_nc", Label: "FR1", X: 260, Y: 0, Pins: twoPin("95", "96")},
		models.Component{ID: "coil_k1", Type: "contactor_coil", Label: "K1", X: 340, Y: 0, Pins: twoPin("A1", "A2")},
		makeComp("ctrl_n", "src_n", 400, 0, []models.Pin{{ID: "p1", Name: "N", RelX: -20, RelY: 0}}),
	)
	cProt := NewController(nil)
	cProt.SetProject(pProt)
	cProt.ConfigureScenario(models.ScenarioConfig{Type: "elevator", Enabled: true})
	cProt.scenario.position = 0.99
	cProt.SetSpeed(5.0)
	var snapProt models.TickSnapshot
	for i := 0; i < 120; i++ {
		snapProt = cProt.Step()
		if snapProt.TrippedDevices["fr1"] {
			break
		}
	}
	if !snapProt.TrippedDevices["fr1"] {
		t.Fatalf("expected 4.8A thermal relay to trip during mechanical jam, heat=%.2f jam=%.2f",
			snapProt.ThermalHeat["fr1"], snapProt.Scenario.JamLoadRatio)
	}
	if snapProt.Status == models.SimError {
		t.Fatalf("expected thermal relay trip to protect motor without SimError, got %q", snapProt.Scenario.FaultMessage)
	}

	// 3. Reversing gate mid-jam clears overload immediately.
	pGate := buildMotorAndLimitProject(true, "momentary")
	cGate := NewController(nil)
	cGate.SetProject(pGate)
	cGate.ConfigureScenario(models.ScenarioConfig{Type: "gate", Enabled: true})
	cGate.scenario.position = 0.99
	cGate.SetSpeed(5.0)
	for i := 0; i < 20; i++ {
		snap = cGate.Step()
	}
	if snap.Scenario.JamLoadRatio <= 1.0 {
		t.Fatalf("expected gate at 100%% limit to build jam overload > 1.0, got %.3f", snap.Scenario.JamLoadRatio)
	}
	// Reverse motor by swapping V1/W1 target wires.
	pGate.Wires[1].Y2 = 140
	pGate.Wires[2].Y2 = 100
	cGate.SetProject(pGate)
	for i := 0; i < 10; i++ {
		snap = cGate.Step()
	}
	if snap.Scenario.JamLoadRatio != 0 {
		t.Fatalf("expected reversing gate motor to clear jamLoadRatio immediately, got %.3f", snap.Scenario.JamLoadRatio)
	}
}
