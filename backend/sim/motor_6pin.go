package sim

import (
	"fmt"
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// Pin order: 0=U1, 1=V1, 2=W1 (top row); 3=W2, 4=U2, 5=V2 (bottom row).
// Windings: U=(0,4), V=(1,5), W=(2,3).
var windingPairs6Pin = [3][2]int{{0, 4}, {1, 5}, {2, 3}}

// detectMotor6PinFaults flags short circuits when a winding sees the same phase at both ends
// or when a star bridge is simultaneously energized by a phase (simultaneous Star+Delta).
func detectMotor6PinFaults(p models.Project, topo *TopologyResult) {
	for _, c := range p.Components {
		if c.Type != "motor_3ph_6pin" {
			continue
		}
		tags := topo.PinNetTags[c.ID]
		roots := topo.PinRoots[c.ID]
		if len(tags) < 6 || len(roots) < 6 {
			continue
		}

		// Check each winding U(U1-U2), V(V1-V2), W(W1-W2) for same-phase short across winding
		for _, pair := range windingPairs6Pin {
			tA := singleTag(tags[pair[0]])
			tB := singleTag(tags[pair[1]])
			if isPhaseTag(tA) && tA == tB {
				markShortRoots(topo, roots, fmt.Sprintf("Faz–Faz / Sargı Kısa Devresi (%s): Sargının iki ucuna aynı faz (%s) uygulandı!", c.Label, tA))
				return
			}
		}

		// Check if bottom terminals (W2=3, U2=4, V2=5) form a star point while also touching any phase
		if roots[3] == roots[4] && roots[4] == roots[5] && hasPhaseTag(tags[3]) {
			markShortRoots(topo, roots, fmt.Sprintf("Yıldız–Üçgen Kısa Devresi (%s): Yıldız ve Üçgen bağlantıları aynı anda aktif!", c.Label))
			return
		}
	}
}

func markShortRoots(topo *TopologyResult, roots []int, msg string) {
	for _, r := range roots {
		topo.ShortRoots[r] = true
	}
	if topo.ShortCircuit == nil || !topo.ShortCircuit.Active {
		topo.ShortCircuit = &models.ShortCircuitInfo{Active: true, Message: msg}
	}
}

func energizedWindings6Pin(pinTags []map[string]bool) [][2]int {
	if len(pinTags) < 6 {
		return nil
	}
	var pairs [][2]int
	for _, pair := range windingPairs6Pin {
		if isTwoPinPowered([]map[string]bool{pinTags[pair[0]], pinTags[pair[1]]}) {
			pairs = append(pairs, pair)
		}
	}
	return pairs
}

func evalMotor6Pin(
	st *MotorState,
	pinTags []map[string]bool,
	pinRoots []int,
	scaledIn, kKalkis, cHedef, tKalkis, tCoast, vFactor, targetV float64,
	hasBrake bool,
	dt float64,
) {
	if len(pinTags) < 6 || len(pinRoots) < 6 {
		st.Mode = ""
		st.Direction = 0
		st.LastDir = 0
		st.Current = 0
		return
	}

	topPhases := map[string]bool{}
	for i := 0; i < 3; i++ {
		if t := singleTag(pinTags[i]); isPhaseTag(t) {
			topPhases[t] = true
		}
	}

	starConnected := pinRoots[3] == pinRoots[4] && pinRoots[4] == pinRoots[5] && !hasPhaseTag(pinTags[3])
	botPhases := map[string]bool{}
	for i := 3; i < 6; i++ {
		if t := singleTag(pinTags[i]); isPhaseTag(t) {
			botPhases[t] = true
		}
	}

	deltaConnected := len(topPhases) == 3 && len(botPhases) == 3 &&
		singleTag(pinTags[0]) != singleTag(pinTags[4]) &&
		singleTag(pinTags[1]) != singleTag(pinTags[5]) &&
		singleTag(pinTags[2]) != singleTag(pinTags[3])

	if starConnected && len(topPhases) == 3 {
		st.Mode = "Y"
		driveDir := phaseSequenceDir(singleTag(pinTags[0]), singleTag(pinTags[1]), singleTag(pinTags[2]))
		r := math.Min(1.0, st.Speed/math.Max(1.0, targetV))
		mult := math.Max(cHedef, cHedef+(kKalkis-cHedef)*(1.0-r*r*r))
		st.Current = (scaledIn * mult * vFactor) / 3.0
		accelRate := (100.0 / tKalkis) * (1.0 / 3.0) * math.Max(0.25, vFactor)
		applyMotorDrive(st, driveDir, targetV, accelRate, tCoast, hasBrake, dt)
		return
	}

	if deltaConnected {
		st.Mode = "D"
		driveDir := phaseSequenceDir(singleTag(pinTags[0]), singleTag(pinTags[1]), singleTag(pinTags[2]))
		r := math.Min(1.0, st.Speed/math.Max(1.0, targetV))
		mult := math.Max(cHedef, cHedef+(kKalkis-cHedef)*(1.0-r*r*r))
		st.Current = scaledIn * mult * vFactor
		accelRate := (100.0 / tKalkis) * math.Max(0.25, vFactor)
		applyMotorDrive(st, driveDir, targetV, accelRate, tCoast, hasBrake, dt)
		return
	}

	if starConnected && len(topPhases) == 2 {
		st.Mode = "STALL"
		applyMotorCoast(st, tCoast*0.5, hasBrake, dt)
		st.Current = (scaledIn * 2.2 * vFactor) / 3.0
		return
	}

	if len(topPhases) == 2 && len(botPhases) >= 2 {
		st.Mode = "STALL"
		applyMotorCoast(st, tCoast*0.5, hasBrake, dt)
		st.Current = scaledIn * 2.2 * vFactor
		return
	}

	if len(energizedWindings6Pin(pinTags)) > 0 {
		st.Mode = "STALL"
		st.Direction = 0
		st.LastDir = 0
		st.Speed = 0
		st.Current = scaledIn * 3.5 * vFactor
		return
	}

	st.Mode = ""
	applyMotorCoast(st, tCoast, hasBrake, dt)
	st.Current = 0
}
