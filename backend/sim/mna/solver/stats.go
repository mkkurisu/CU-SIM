// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import "math"

type signalBucket struct {
	dt    float64
	sumV  float64
	sumV2 float64
	sumI  float64
	sumI2 float64
	sumP  float64
}

type signalStat struct {
	avgV float64
	rmsV float64
	avgI float64
	rmsI float64
	avgP float64
}

type rollingStats struct {
	windowSec float64
	compHist  map[string][]signalBucket
	wireHist  map[string][]signalBucket
}

func newRollingStats(windowSec float64) *rollingStats {
	return &rollingStats{
		windowSec: windowSec,
		compHist:  make(map[string][]signalBucket),
		wireHist:  make(map[string][]signalBucket),
	}
}

func (rs *rollingStats) clear() {
	rs.compHist = make(map[string][]signalBucket)
	rs.wireHist = make(map[string][]signalBucket)
}

func (rs *rollingStats) deleteComp(id string) {
	delete(rs.compHist, id)
}

func (rs *rollingStats) prune(compPresent, wirePresent map[string]bool) {
	for id := range rs.compHist {
		if !compPresent[id] {
			delete(rs.compHist, id)
		}
	}
	for id := range rs.wireHist {
		if !wirePresent[id] {
			delete(rs.wireHist, id)
		}
	}
}

func (rs *rollingStats) pushComp(id string, b signalBucket) signalStat {
	q := appendBucket(rs.compHist[id], b, rs.windowSec)
	rs.compHist[id] = q
	return summarizeBuckets(q)
}

func (rs *rollingStats) pushWire(id string, b signalBucket) signalStat {
	q := appendBucket(rs.wireHist[id], b, rs.windowSec)
	rs.wireHist[id] = q
	return summarizeBuckets(q)
}

func appendBucket(q []signalBucket, b signalBucket, maxWin float64) []signalBucket {
	if b.dt <= 0 {
		return q
	}
	q = append(q, b)
	total := 0.0
	for _, x := range q {
		total += x.dt
	}
	for len(q) > 1 && total-q[0].dt >= maxWin {
		total -= q[0].dt
		q = q[1:]
	}
	return q
}

func summarizeBuckets(q []signalBucket) signalStat {
	var totalDt, sV, sV2, sI, sI2, sP float64
	for _, b := range q {
		totalDt += b.dt
		sV += b.sumV
		sV2 += b.sumV2
		sI += b.sumI
		sI2 += b.sumI2
		sP += b.sumP
	}
	if totalDt <= 0 {
		return signalStat{}
	}
	return signalStat{
		avgV: sV / totalDt,
		rmsV: math.Sqrt(math.Max(0, sV2/totalDt)),
		avgI: sI / totalDt,
		rmsI: math.Sqrt(math.Max(0, sI2/totalDt)),
		avgP: sP / totalDt,
	}
}
