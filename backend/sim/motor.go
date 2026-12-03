package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// MotorState stores dynamic rotor speed ratio (0..1), spin direction, and live current.
type MotorState struct {
	SpeedRatio float64
	Direction  int
	Current    float64
}

// MotorEngine simulates 3-phase induction motor inrush, acceleration, and voltage drop.
type MotorEngine struct {
	Motors map[string]*MotorState
}

// NewMotorEngine initializes a motor state tracker.
func NewMotorEngine() *MotorEngine {
	m := &MotorEngine{}
	m.Reset()
	return m
}

// Reset stops all motors and clears speeds and currents.
func (m *MotorEngine) Reset() {
	m.Motors = make(map[string]*MotorState)
}

// Step advances motor speed ratios and computes inrush/steady-state currents.
func (m *MotorEngine) Step(
	p models.Project,
	topo TopologyResult,
	dt float64,
	activeSim bool,
) (map[string]int, map[string]float64, map[string]float64) {
	dirs := make(map[string]int)
	speeds := make(map[string]float64)
	currents := make(map[string]float64)
	if !activeSim {
		return dirs, speeds, currents
	}

	sourceVoltage := estimateSourceVoltage(p)
	seriesResByRoot := computeSeriesResistorToMotor(p, topo)

	for _, c := range p.Components {
		if c.Type != "motor_3ph" {
			continue
		}
		st := m.Motors[c.ID]
		if st == nil {
			st = &MotorState{}
			m.Motors[c.ID] = st
		}

		pinTags := topo.PinNetTags[c.ID]
		pinRoots := topo.PinRoots[c.ID]
		if len(pinTags) < 3 || len(pinRoots) < 3 {
			continue
		}

		phases := map[string]bool{}
		for i := 0; i < 3; i++ {
			t := singleTag(pinTags[i])
			if isPhaseTag(t) {
				phases[t] = true
			}
		}

		baseIn := propFloat(c, "nominalCurrent", 4.5)
		cosPhi := propFloat(c, "cosPhi", 0.85)
		powerKw := propFloat(c, "powerKw", 2.2)
		scaledIn := baseIn * (0.85 / cosPhi)
		inrushMult := motorInrushMultiplier(powerKw)

		// Compute effective line voltage factor (source RMS + any series starting resistor).
		vFactor := sourceVoltage / 220.0
		maxR := 0.0
		for _, r := range pinRoots {
			if sr := seriesResByRoot[r]; sr > maxR {
				maxR = sr
			}
		}
		if maxR > 0 {
			zMotor := 220.0 / math.Max(1.0, scaledIn*inrushMult)
			vFactor *= zMotor / (zMotor + maxR)
		}

		rampSec := motorRampDuration(powerKw)

		if len(phases) == 3 {
			dir := phaseSequenceDir(singleTag(pinTags[0]), singleTag(pinTags[1]), singleTag(pinTags[2]))
			st.Direction = dir
			// Evaluate current at current SpeedRatio first so step 1 exposes peak inrush to fuses.
			slip := 1.0 - st.SpeedRatio
			st.Current = scaledIn * (1.0 + (inrushMult-1.0)*slip*slip) * vFactor
			if dt > 0 {
				st.SpeedRatio += (dt / rampSec) * math.Max(0.25, vFactor)
				if st.SpeedRatio > 1.0 {
					st.SpeedRatio = 1.0
				}
			}
		} else if len(phases) == 2 {
			// Phase loss: stalls / slows and draws heavy locked-rotor overcurrent.
			st.Direction = 0
			if dt > 0 {
				st.SpeedRatio = math.Max(0, st.SpeedRatio-0.8*dt)
			}
			st.Current = scaledIn * 2.2 * vFactor
		} else {
			st.Direction = 0
			if dt > 0 {
				st.SpeedRatio = math.Max(0, st.SpeedRatio-1.5*dt)
			}
			st.Current = 0
		}

		dirs[c.ID] = st.Direction
		speeds[c.ID] = st.SpeedRatio
		currents[c.ID] = st.Current
	}
	return dirs, speeds, currents
}

func motorInrushMultiplier(powerKw float64) float64 {
	// Scales linearly with kW from 5.0x (small motors) to 8.0x (heavy motors).
	m := 5.0 + math.Max(0, powerKw-0.37)*0.205
	return math.Min(8.0, math.Max(5.0, m))
}

func motorRampDuration(powerKw float64) float64 {
	// Scales acceleration ramp time linearly with kW (0.55s .. 6.5s).
	t := 0.52 + powerKw*0.35
	return math.Min(6.5, math.Max(0.55, t))
}

func phaseSequenceDir(t0, t1, t2 string) int {
	switch t0 + "-" + t1 + "-" + t2 {
	case "L1-L2-L3", "L2-L3-L1", "L3-L1-L2":
		return 1
	case "L1-L3-L2", "L3-L2-L1", "L2-L1-L3":
		return -1
	default:
		return 0
	}
}

func estimateSourceVoltage(p models.Project) float64 {
	for _, c := range p.Components {
		if c.Type == "src_3ph" || c.Type == "src_l1" || c.Type == "src_l2" || c.Type == "src_l3" {
			return propFloat(c, "voltageRms", 220.0)
		}
	}
	return 220.0
}

func computeSeriesResistorToMotor(p models.Project, topo TopologyResult) map[int]float64 {
	res := make(map[int]float64)
	for _, c := range p.Components {
		if c.Type != "resistor" {
			continue
		}
		tags := topo.PinNetTags[c.ID]
		roots := topo.PinRoots[c.ID]
		if len(tags) < 2 || len(roots) < 2 {
			continue
		}
		ohms := propFloat(c, "ohms", 1000.0)
		// If one pin touches a phase and the other touches an un-tagged motor-side net, record series R.
		if isPhaseTag(singleTag(tags[0])) && len(tags[1]) == 0 {
			res[roots[1]] += ohms
		} else if isPhaseTag(singleTag(tags[1])) && len(tags[0]) == 0 {
			res[roots[0]] += ohms
		}
	}
	return res
}
