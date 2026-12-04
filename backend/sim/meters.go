package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

func camSwitchClosedPairs(c models.Component, pos int) [][2]int {
	mode := propStr(c, "mode", "0-1")
	if pos == 1 {
		return [][2]int{{0, 1}, {2, 3}, {4, 5}}
	}
	if pos == 2 && mode == "1-0-2" {
		// Reverse phase sequence by swapping poles 2 (pins 2-3) and 3 (pins 4-5) internally.
		return [][2]int{{0, 1}, {2, 5}, {4, 3}}
	}
	return nil
}

func computeMeterReadings(
	p models.Project,
	topo TopologyResult,
	branchCur BranchCurrentResult,
) map[string]float64 {
	readings := make(map[string]float64)
	vPh := estimateSourceVoltage(p)
	vDc := estimateDcVoltage(p)

	for _, c := range p.Components {
		switch c.Type {
		case "ammeter":
			poles := branchCur.PoleCurrents[c.ID]
			if len(poles) > 0 {
				readings[c.ID] = poles[0]
			} else {
				readings[c.ID] = 0
			}
		case "voltmeter":
			tags := topo.PinNetTags[c.ID]
			if len(tags) >= 2 {
				readings[c.ID] = potentialDiff(singleTag(tags[0]), singleTag(tags[1]), vPh, vDc)
			} else {
				readings[c.ID] = 0
			}
		}
	}
	return readings
}

func computeWireVoltages(p models.Project, topo TopologyResult) map[string]float64 {
	voltages := make(map[string]float64, len(p.Wires))
	vPh := estimateSourceVoltage(p)
	vDc := estimateDcVoltage(p)

	for _, w := range p.Wires {
		switch topo.WireTypes[w.ID] {
		case "L1", "L2", "L3":
			voltages[w.ID] = vPh
		case "DC+":
			voltages[w.ID] = vDc
		default:
			voltages[w.ID] = 0
		}
	}
	return voltages
}

func estimateDcVoltage(p models.Project) float64 {
	for _, c := range p.Components {
		if c.Type == "dc_source" || c.Type == "src_dc" || c.Type == "battery" {
			return propFloat(c, "voltage", 24.0)
		}
	}
	return 24.0
}

func potentialDiff(t0, t1 string, vPh, vDc float64) float64 {
	if t0 == "" || t1 == "" || t0 == t1 {
		return 0
	}
	if isPhaseTag(t0) && isPhaseTag(t1) {
		if math.Abs(vPh-220.0) < 0.5 {
			return 380.0
		}
		return math.Round(vPh*math.Sqrt(3)*10) / 10
	}
	if (isPhaseTag(t0) && (t1 == "N" || t1 == "PE")) || (isPhaseTag(t1) && (t0 == "N" || t0 == "PE")) {
		return vPh
	}
	if (t0 == "DC+" && t1 == "DC-") || (t0 == "DC-" && t1 == "DC+") {
		return vDc
	}
	return 0
}
