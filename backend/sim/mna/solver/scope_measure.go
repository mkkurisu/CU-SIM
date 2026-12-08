// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

func selectScopeChannel(samples []ScopeSample) (useV bool, minY, maxY, pp float64, ok bool) {
	if len(samples) < 6 {
		return false, 0, 0, 0, false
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
	vPp, iPp := vMax-vMin, iMax-iMin
	useV = vPp >= 1e-4 && (vAbs <= 1e-3 || vPp >= vAbs*1e-3)
	useI := !useV && iPp >= 1e-6 && (iAbs <= 1e-5 || iPp >= iAbs*1e-3)
	if !useV && !useI {
		return false, 0, 0, 0, false
	}
	if useV {
		return true, vMin, vMax, vPp, true
	}
	return false, iMin, iMax, iPp, true
}

func interpCrossT(t0, y0, t1, y1, level float64) float64 {
	denom := y1 - y0
	if math.Abs(denom) <= 1e-12 {
		return 0.5 * (t0 + t1)
	}
	frac := (level - y0) / denom
	if frac < 0 {
		frac = 0
	} else if frac > 1 {
		frac = 1
	}
	return t0 + frac*(t1-t0)
}

// EstimateFrequency detects signal frequency (Hz) using a Schmitt-trigger hysteresis band.
func EstimateFrequency(samples []ScopeSample) float64 {
	useV, minY, maxY, pp, ok := selectScopeChannel(samples)
	if !ok {
		return 0
	}
	mid := 0.5 * (minY + maxY)
	hyst := 0.08 * pp
	getY := func(s ScopeSample) float64 {
		if useV {
			return s.V
		}
		return s.I
	}

	armed := getY(samples[0]) < mid-hyst
	var crossings []float64
	for k := 1; k < len(samples); k++ {
		y0, y1 := getY(samples[k-1]), getY(samples[k])
		if y1 < mid-hyst {
			armed = true
		}
		if armed && y0 < mid && y1 >= mid {
			crossings = append(crossings, interpCrossT(samples[k-1].T, y0, samples[k].T, y1, mid))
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

// EstimateDutyCycle computes PWM duty cycle (%) over complete rising-to-rising periods
// using linearly interpolated mid-threshold crossings.
func EstimateDutyCycle(samples []ScopeSample) float64 {
	useV, minY, maxY, pp, ok := selectScopeChannel(samples)
	if !ok {
		return 0
	}
	mid := 0.5 * (minY + maxY)
	hyst := 0.08 * pp
	getY := func(s ScopeSample) float64 {
		if useV {
			return s.V
		}
		return s.I
	}

	armedRise := getY(samples[0]) < mid-hyst
	armedFall := false
	hasRise := false
	hasFallInCycle := false
	tRisePrev, tFall := 0.0, 0.0
	highTime, totalTime := 0.0, 0.0

	for k := 1; k < len(samples); k++ {
		t0, t1 := samples[k-1].T, samples[k].T
		y0, y1 := getY(samples[k-1]), getY(samples[k])
		if y1 < mid-hyst {
			armedRise = true
		}
		if y1 > mid+hyst {
			armedFall = true
		}
		if armedRise && y0 < mid && y1 >= mid {
			tRiseCurr := interpCrossT(t0, y0, t1, y1, mid)
			if hasRise && hasFallInCycle && tFall >= tRisePrev && tRiseCurr > tRisePrev {
				highTime += tFall - tRisePrev
				totalTime += tRiseCurr - tRisePrev
			}
			tRisePrev = tRiseCurr
			hasRise = true
			hasFallInCycle = false
			armedRise = false
		}
		if hasRise && armedFall && y0 > mid && y1 <= mid {
			tFall = interpCrossT(t0, y0, t1, y1, mid)
			hasFallInCycle = true
			armedFall = false
		}
	}
	if totalTime <= 1e-9 {
		return 0
	}
	return 100.0 * highTime / totalTime
}
