package sim

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// MotorState stores dynamic virtual speed (0..100), spin direction, last direction, live current, and Y/D mode.
type MotorState struct {
	Speed     float64
	Direction int
	LastDir   int
	Current   float64
	Mode      string
}

// MotorEngine simulates 3-phase induction motor inrush, load-dependent acceleration, and inertia.
type MotorEngine struct {
	Motors map[string]*MotorState
}

// NewMotorEngine initializes a motor state tracker.
func NewMotorEngine() *MotorEngine {
	m := &MotorEngine{}
	m.Reset()
	return m
}

// Reset stops all motors and clears speeds, currents, and modes.
func (m *MotorEngine) Reset() {
	m.Motors = make(map[string]*MotorState)
}

// Step advances motor virtual speeds (0..100) and computes inrush/steady-state currents.
func (m *MotorEngine) Step(
	p models.Project,
	topo TopologyResult,
	dt float64,
	activeSim bool,
) (map[string]int, map[string]int, map[string]float64, map[string]float64, map[string]string) {
	dirs := make(map[string]int)
	lastDirs := make(map[string]int)
	speeds := make(map[string]float64)
	currents := make(map[string]float64)
	modes := make(map[string]string)
	if !activeSim {
		return dirs, lastDirs, speeds, currents, modes
	}

	sourceVoltage := estimateSourceVoltage(p)
	seriesResByRoot := computeSeriesResistorToMotor(p, topo)

	for _, c := range p.Components {
		if c.Type != "motor_3ph" && c.Type != "motor_3ph_6pin" {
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

		baseIn := propFloat(c, "nominalCurrent", 4.5)
		cosPhi := propFloat(c, "cosPhi", 0.85)
		powerKw := propFloat(c, "powerKw", 2.2)
		loadRatio := propFloatClamp(c, "loadRatio", 1.0, 0.0, 1.0)
		scaledIn := baseIn * (0.85 / cosPhi)

		kKalkis := math.Min(8.2, 5.0+0.7*math.Log(powerKw+1.0))
		tKalkis := (0.8 + 0.6*math.Sqrt(powerKw)) * (1.0 + 0.5*loadRatio)
		tCoast := (1.2 + 1.1*math.Sqrt(powerKw)) / (0.6 + 0.8*loadRatio)
		cHedef := 0.35 + 0.65*loadRatio

		vFactor := sourceVoltage / 220.0
		maxR := 0.0
		for _, r := range pinRoots {
			if sr := seriesResByRoot[r]; sr > maxR {
				maxR = sr
			}
		}
		if maxR > 0 {
			zMotor := 220.0 / math.Max(1.0, scaledIn*kKalkis)
			vFactor *= zMotor / (zMotor + maxR)
		}

		if c.Type == "motor_3ph_6pin" {
			evalMotor6Pin(st, pinTags, pinRoots, scaledIn, kKalkis, cHedef, tKalkis, tCoast, vFactor, dt)
		} else {
			evalMotor3Pin(st, pinTags, scaledIn, kKalkis, cHedef, tKalkis, tCoast, vFactor, dt)
		}

		dirs[c.ID] = st.Direction
		lastDirs[c.ID] = st.LastDir
		speeds[c.ID] = round3(st.Speed / 100.0)
		currents[c.ID] = round3(st.Current)
		if st.Mode != "" {
			modes[c.ID] = st.Mode
		}
	}
	return dirs, lastDirs, speeds, currents, modes
}

func applyMotorDrive(st *MotorState, driveDir int, accelRate, tCoast, dt float64) {
	st.Direction = driveDir
	if driveDir == 0 {
		applyMotorCoast(st, tCoast, dt)
		return
	}
	if dt <= 0 {
		if st.LastDir == 0 {
			st.LastDir = driveDir
		}
		return
	}
	if st.LastDir != 0 && st.LastDir != driveDir && st.Speed > 0 {
		// Plugging / counter-current braking slows rotor quickly before reversing.
		brakeRate := math.Max(accelRate*2.2, 100.0/math.Max(0.25, tCoast*0.35))
		st.Speed -= brakeRate * dt
		if st.Speed <= 0 {
			st.Speed = 0
			st.LastDir = driveDir
		}
		return
	}
	st.LastDir = driveDir
	st.Speed = math.Min(100.0, st.Speed+accelRate*dt)
}

func applyMotorCoast(st *MotorState, tCoast, dt float64) {
	st.Direction = 0
	if dt > 0 && st.Speed > 0 {
		st.Speed = math.Max(0.0, st.Speed-(100.0/math.Max(0.3, tCoast))*dt)
	}
	if st.Speed <= 0 {
		st.Speed = 0
		st.LastDir = 0
	}
}

func evalMotor3Pin(
	st *MotorState,
	pinTags []map[string]bool,
	scaledIn, kKalkis, cHedef, tKalkis, tCoast, vFactor, dt float64,
) {
	phases := map[string]bool{}
	for i := 0; i < 3; i++ {
		if t := singleTag(pinTags[i]); isPhaseTag(t) {
			phases[t] = true
		}
	}

	if len(phases) == 3 {
		driveDir := phaseSequenceDir(singleTag(pinTags[0]), singleTag(pinTags[1]), singleTag(pinTags[2]))
		r := st.Speed / 100.0
		st.Current = scaledIn * (cHedef + (kKalkis-cHedef)*(1.0-r*r*r)) * vFactor
		accelRate := (100.0 / tKalkis) * math.Max(0.25, vFactor)
		applyMotorDrive(st, driveDir, accelRate, tCoast, dt)
	} else if len(phases) == 2 {
		applyMotorCoast(st, tCoast*0.5, dt)
		st.Current = scaledIn * 2.2 * vFactor
	} else {
		applyMotorCoast(st, tCoast, dt)
		st.Current = 0
	}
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
		if isPhaseTag(singleTag(tags[0])) && len(tags[1]) == 0 {
			res[roots[1]] += ohms
		} else if isPhaseTag(singleTag(tags[1])) && len(tags[0]) == 0 {
			res[roots[0]] += ohms
		}
	}
	return res
}
