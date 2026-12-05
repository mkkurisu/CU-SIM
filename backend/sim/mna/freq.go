package mna

import (
	"math"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// EstimateFrequency detects signal frequency (Hz) from non-uniform time samples using
// a Schmitt-trigger hysteresis band around the signal midpoint and linear interpolation.
// Returns 0 when the waveform is flat/DC or fewer than two rising crossings occur.
func EstimateFrequency(samples []models.ScopeSample) float64 {
	if len(samples) < 6 {
		return 0
	}
	vMin, vMax, vAbs := samples[0].V, samples[0].V, math.Abs(samples[0].V)
	iMin, iMax, iAbs := samples[0].I, samples[0].I, math.Abs(samples[0].I)
	for _, s := range samples[1:] {
		if s.V < vMin {
			vMin = s.V
		}
		if s.V > vMax {
			vMax = s.V
		}
		if a := math.Abs(s.V); a > vAbs {
			vAbs = a
		}
		if s.I < iMin {
			iMin = s.I
		}
		if s.I > iMax {
			iMax = s.I
		}
		if a := math.Abs(s.I); a > iAbs {
			iAbs = a
		}
	}

	vPp := vMax - vMin
	iPp := iMax - iMin
	useVoltage := vPp >= 1e-4 && (vAbs <= 1e-3 || vPp >= vAbs*1e-3)
	useCurrent := !useVoltage && iPp >= 1e-6 && (iAbs <= 1e-5 || iPp >= iAbs*1e-3)
	if !useVoltage && !useCurrent {
		return 0
	}

	minY, maxY, pp := iMin, iMax, iPp
	if useVoltage {
		minY, maxY, pp = vMin, vMax, vPp
	}
	mid := 0.5 * (minY + maxY)
	hyst := 0.08 * pp

	getY := func(s models.ScopeSample) float64 {
		if useVoltage {
			return s.V
		}
		return s.I
	}

	armed := getY(samples[0]) < mid-hyst
	var crossings []float64
	for k := 1; k < len(samples); k++ {
		y0 := getY(samples[k-1])
		y1 := getY(samples[k])
		if y1 < mid-hyst {
			armed = true
		}
		if armed && y0 < mid && y1 >= mid {
			denom := y1 - y0
			frac := 0.5
			if denom > 1e-12 {
				frac = (mid - y0) / denom
			}
			crossings = append(crossings, samples[k-1].T+frac*(samples[k].T-samples[k-1].T))
			armed = false
		}
	}

	if len(crossings) < 2 {
		return 0
	}
	span := crossings[len(crossings)-1] - crossings[0]
	if span <= 1e-6 {
		return 0
	}
	freq := float64(len(crossings)-1) / span
	if freq <= 0.05 || freq >= 1e6 {
		return 0
	}
	return freq
}
