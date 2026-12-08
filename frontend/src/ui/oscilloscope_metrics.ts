import type { ScopeRingLike, ScopeSample } from '../types/scope';

export function cleanZero(v: number, eps = 1e-12): number {
  return !Number.isFinite(v) || Math.abs(v) < eps ? 0 : v;
}

export interface ScopeMetrics {
  vRms: number; vAvg: number; vMax: number; vMin: number; vPp: number;
  iRms: number; iAvg: number; iMax: number; iMin: number; pAvg: number;
  freqHz: number | null; isDc: boolean; dutyCyclePct: number | null; phaseDeg: number | null;
}

interface CrossingAnalysis {
  crossings: number[]; mid: number; useV: boolean;
  vPp: number; vAbs: number; iPp: number; iAbs: number;
}

function isFlatSignal(vMin: number, vMax: number, iMin: number, iMax: number): boolean {
  const vAbs = Math.max(Math.abs(vMax), Math.abs(vMin));
  const iAbs = Math.max(Math.abs(iMax), Math.abs(iMin));
  return vMax - vMin <= Math.max(1e-3, 0.01 * vAbs) && iMax - iMin <= Math.max(1e-6, 0.01 * iAbs);
}

export function computeRingMetrics(ring: ScopeRingLike, viewStart: number, viewEnd: number): ScopeMetrics {
  const len = ring.length;
  if (len === 0) {
    return computeScopeMetrics([]);
  }
  const i0 = ring.lowerBound(viewStart);
  const i1 = ring.upperBound(viewEnd);
  if (i1 < i0) {
    const t0 = Math.max(0, len - 2000);
    const tail = ring.extractSlice(t0, len - 1, 2000);
    return computeScopeMetrics(tail, tail);
  }
  const stats = ring.computeWindowStats(i0, i1);
  if (!stats) return computeScopeMetrics([]);
  const isDc = isFlatSignal(stats.vMin, stats.vMax, stats.iMin, stats.iMax);

  let analysis = isDc ? emptyCrossing() : analyzeRingCrossings(ring, i0, i1);
  let periodRingStart = i0;
  let periodRingEnd = i1;
  if (!isDc && analysis.crossings.length < 2 && len >= 6) {
    const t0 = Math.max(0, len - 2000);
    const fb = analyzeRingCrossings(ring, t0, len - 1);
    if (fb.crossings.length >= 2) {
      analysis = fb;
      periodRingStart = t0;
      periodRingEnd = len - 1;
    }
  }

  const freqHz = isDc ? null : computeFreqFromAnalysis(analysis);
  const slice = ring.extractSlice(periodRingStart, periodRingEnd, 4000);
  const useWholeCycles = analysis.crossings.length >= 2;
  const intStart = useWholeCycles ? analysis.crossings[0] : slice[0].t;
  const intEnd = useWholeCycles ? analysis.crossings[analysis.crossings.length - 1] : slice[slice.length - 1].t;
  const ints = integrateWindow(slice, intStart, intEnd);
  const pick = (s: ScopeSample) => (analysis.useV ? s.v : s.i);
  const dutyCyclePct = freqHz !== null ? computeDutyCyclePct(slice, analysis.crossings, analysis.mid, pick) : null;
  const phaseDeg = freqHz !== null ? computePhaseDeg(slice, analysis.crossings, analysis, ints.vAvg, ints.iAvg) : null;

  return {
    vRms: ints.vRms, vAvg: cleanZero(stats.vAvg), vMax: cleanZero(stats.vMax), vMin: cleanZero(stats.vMin),
    vPp: cleanZero(stats.vMax - stats.vMin),
    iRms: ints.iRms, iAvg: cleanZero(stats.iAvg), iMax: cleanZero(stats.iMax), iMin: cleanZero(stats.iMin),
    pAvg: cleanZero(stats.pAvg), freqHz, isDc, dutyCyclePct, phaseDeg,
  };
}

export function computeScopeMetrics(
  visibleSamples: ScopeSample[],
  freqFallbackSamples?: ScopeSample[]
): ScopeMetrics {
  if (visibleSamples.length === 0) {
    return {
      vRms: 0, vAvg: 0, vMax: 0, vMin: 0, vPp: 0,
      iRms: 0, iAvg: 0, iMax: 0, iMin: 0, pAvg: 0,
      freqHz: null, isDc: true, dutyCyclePct: null, phaseDeg: null,
    };
  }
  if (visibleSamples.length === 1) {
    const s = visibleSamples[0];
    return {
      vRms: Math.abs(s.v), vAvg: cleanZero(s.v), vMax: cleanZero(s.v), vMin: cleanZero(s.v), vPp: 0,
      iRms: Math.abs(s.i), iAvg: cleanZero(s.i), iMax: cleanZero(s.i), iMin: cleanZero(s.i),
      pAvg: cleanZero(s.v * s.i), freqHz: null, isDc: true, dutyCyclePct: null, phaseDeg: null,
    };
  }

  let vMin = visibleSamples[0].v, vMax = visibleSamples[0].v;
  let iMin = visibleSamples[0].i, iMax = visibleSamples[0].i;
  for (let k = 1; k < visibleSamples.length; k++) {
    const s = visibleSamples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (s.i < iMin) iMin = s.i;
    if (s.i > iMax) iMax = s.i;
  }
  const isDc = isFlatSignal(vMin, vMax, iMin, iMax);

  let analysis = isDc ? emptyCrossing() : analyzeCrossings(visibleSamples);
  let periodSource = visibleSamples;
  if (!isDc && analysis.crossings.length < 2 && freqFallbackSamples && freqFallbackSamples.length >= 6) {
    const fb = analyzeCrossings(freqFallbackSamples);
    if (fb.crossings.length >= 2) {
      analysis = fb;
      periodSource = freqFallbackSamples;
    }
  }

  const freqHz = isDc ? null : computeFreqFromAnalysis(analysis);
  const useWholeCycles = analysis.crossings.length >= 2;
  const intStart = useWholeCycles ? analysis.crossings[0] : periodSource[0].t;
  const intEnd = useWholeCycles
    ? analysis.crossings[analysis.crossings.length - 1]
    : periodSource[periodSource.length - 1].t;
  const ints = integrateWindow(periodSource, intStart, intEnd);

  const pick = (s: ScopeSample) => (analysis.useV ? s.v : s.i);
  const dutyCyclePct = freqHz !== null ? computeDutyCyclePct(periodSource, analysis.crossings, analysis.mid, pick) : null;
  const phaseDeg = freqHz !== null ? computePhaseDeg(periodSource, analysis.crossings, analysis, ints.vAvg, ints.iAvg) : null;

  return {
    vRms: ints.vRms, vAvg: ints.vAvg, vMax: cleanZero(vMax), vMin: cleanZero(vMin), vPp: cleanZero(vMax - vMin),
    iRms: ints.iRms, iAvg: ints.iAvg, iMax: cleanZero(iMax), iMin: cleanZero(iMin), pAvg: ints.pAvg,
    freqHz, isDc, dutyCyclePct, phaseDeg,
  };
}

export function estimateFreqFromSamples(samples: ScopeSample[]): number | null {
  return computeFreqFromAnalysis(analyzeCrossings(samples));
}

function emptyCrossing(): CrossingAnalysis {
  return { crossings: [], mid: 0, useV: true, vPp: 0, vAbs: 0, iPp: 0, iAbs: 0 };
}

function analyzeRingCrossings(ring: ScopeRingLike, i0: number, i1: number): CrossingAnalysis {
  if (i1 - i0 + 1 < 6) return emptyCrossing();
  return analyzeIndexedCrossings(i0, i1, (k) => ring.tAt(k), (k) => ring.vAt(k), (k) => ring.iAt(k));
}

function analyzeCrossings(samples: ScopeSample[]): CrossingAnalysis {
  if (samples.length < 6) return emptyCrossing();
  return analyzeIndexedCrossings(0, samples.length - 1, (k) => samples[k].t, (k) => samples[k].v, (k) => samples[k].i);
}

function analyzeIndexedCrossings(
  i0: number, i1: number,
  getT: (k: number) => number, getV: (k: number) => number, getI: (k: number) => number
): CrossingAnalysis {
  let vMin = getV(i0), vMax = vMin, vAbs = Math.abs(vMin);
  let iMin = getI(i0), iMax = iMin, iAbs = Math.abs(iMin);
  for (let k = i0 + 1; k <= i1; k++) {
    const v = getV(k), i = getI(k);
    if (v < vMin) vMin = v; if (v > vMax) vMax = v;
    if (Math.abs(v) > vAbs) vAbs = Math.abs(v);
    if (i < iMin) iMin = i; if (i > iMax) iMax = i;
    if (Math.abs(i) > iAbs) iAbs = Math.abs(i);
  }
  const vPp = vMax - vMin, iPp = iMax - iMin;
  const useV = vPp > Math.max(1e-3, 0.01 * vAbs);
  const useI = !useV && iPp > Math.max(1e-6, 0.01 * iAbs);
  if (!useV && !useI) return { crossings: [], mid: 0, useV: true, vPp, vAbs, iPp, iAbs };

  const minY = useV ? vMin : iMin, maxY = useV ? vMax : iMax, pp = useV ? vPp : iPp;
  const mid = 0.5 * (minY + maxY), hyst = 0.08 * pp;
  const pick = useV ? getV : getI;
  let armed = pick(i0) < mid - hyst;
  const crossings: number[] = [];
  for (let k = i0 + 1; k <= i1; k++) {
    const y0 = pick(k - 1), y1 = pick(k);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      crossings.push(getT(k - 1) + frac * (getT(k) - getT(k - 1)));
      armed = false;
    }
  }
  return { crossings, mid, useV, vPp, vAbs, iPp, iAbs };
}

function computeFreqFromAnalysis(a: CrossingAnalysis): number | null {
  if (a.crossings.length < 2) return null;
  const span = a.crossings[a.crossings.length - 1] - a.crossings[0];
  if (span <= 1e-6) return null;
  const freq = (a.crossings.length - 1) / span;
  return freq > 0.05 && freq < 1e6 ? freq : null;
}

function buildClippedWindow(samples: ScopeSample[], tStart: number, tEnd: number): ScopeSample[] {
  const pts: ScopeSample[] = [];
  const interp = (a: ScopeSample, b: ScopeSample, t: number): ScopeSample => {
    const dt = b.t - a.t;
    const f = dt > 1e-12 ? Math.max(0, Math.min(1, (t - a.t) / dt)) : 0;
    return { t, v: a.v + f * (b.v - a.v), i: a.i + f * (b.i - a.i) };
  };
  for (let k = 1; k < samples.length; k++) {
    const a = samples[k - 1], b = samples[k];
    if (b.t < tStart || a.t > tEnd) continue;
    if (pts.length === 0) pts.push(a.t < tStart ? interp(a, b, tStart) : a);
    if (b.t >= tEnd) { pts.push(b.t > tEnd ? interp(a, b, tEnd) : b); break; }
    pts.push(b);
  }
  return pts;
}

function integrateWindow(samples: ScopeSample[], tStart: number, tEnd: number) {
  const pts = buildClippedWindow(samples, tStart, tEnd);
  if (pts.length < 2) {
    const last = samples[samples.length - 1];
    return { vRms: Math.abs(last.v), vAvg: cleanZero(last.v), iRms: Math.abs(last.i), iAvg: cleanZero(last.i), pAvg: cleanZero(last.v * last.i) };
  }
  let sV = 0, sV2 = 0, sI = 0, sI2 = 0, sP = 0, totalDt = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], dt = Math.max(0, b.t - a.t);
    if (dt <= 0) continue;
    sV += 0.5 * (a.v + b.v) * dt;
    sV2 += 0.5 * (a.v * a.v + b.v * b.v) * dt;
    sI += 0.5 * (a.i + b.i) * dt;
    sI2 += 0.5 * (a.i * a.i + b.i * b.i) * dt;
    sP += 0.5 * (a.v * a.i + b.v * b.i) * dt;
    totalDt += dt;
  }
  if (totalDt <= 0) {
    const last = pts[pts.length - 1];
    return { vRms: Math.abs(last.v), vAvg: cleanZero(last.v), iRms: Math.abs(last.i), iAvg: cleanZero(last.i), pAvg: cleanZero(last.v * last.i) };
  }
  return {
    vRms: Math.sqrt(Math.max(0, sV2 / totalDt)), vAvg: cleanZero(sV / totalDt),
    iRms: Math.sqrt(Math.max(0, sI2 / totalDt)), iAvg: cleanZero(sI / totalDt), pAvg: cleanZero(sP / totalDt),
  };
}

function computeDutyCyclePct(samples: ScopeSample[], crossings: number[], mid: number, pick: (s: ScopeSample) => number): number | null {
  if (crossings.length < 2) return null;
  const pts = buildClippedWindow(samples, crossings[0], crossings[crossings.length - 1]);
  if (pts.length < 2) return null;
  let highDt = 0, totalDt = 0;
  for (let k = 1; k < pts.length; k++) {
    const dt = Math.max(0, pts[k].t - pts[k - 1].t);
    if (dt <= 0) continue;
    const y0 = pick(pts[k - 1]) - mid, y1 = pick(pts[k]) - mid;
    totalDt += dt;
    if (y0 >= 0 && y1 >= 0) highDt += dt;
    else if (y0 >= 0 && y1 < 0) highDt += dt * (y0 / (y0 - y1));
    else if (y0 < 0 && y1 >= 0) highDt += dt * (y1 / (y1 - y0));
  }
  return totalDt > 0 ? Math.min(100, Math.max(0, (highDt / totalDt) * 100)) : null;
}

function computePhaseDeg(samples: ScopeSample[], crossings: number[], a: CrossingAnalysis, vMean: number, iMean: number): number | null {
  if (crossings.length < 2 || a.vPp < 1e-4 || a.iPp < 1e-6) return null;
  if ((a.vAbs > 1e-3 && a.vPp < a.vAbs * 1e-3) || (a.iAbs > 1e-5 && a.iPp < a.iAbs * 1e-3)) return null;
  const t0 = crossings[0], t1 = crossings[crossings.length - 1], span = t1 - t0;
  if (span <= 1e-6) return null;
  const omega = (2 * Math.PI * (crossings.length - 1)) / span;
  const pts = buildClippedWindow(samples, t0, t1);
  if (pts.length < 4) return null;
  let vCos = 0, vSin = 0, iCos = 0, iSin = 0;
  for (let k = 1; k < pts.length; k++) {
    const p0 = pts[k - 1], p1 = pts[k], dt = Math.max(0, p1.t - p0.t);
    if (dt <= 0) continue;
    const c0 = Math.cos(omega * p0.t), s0 = Math.sin(omega * p0.t);
    const c1 = Math.cos(omega * p1.t), s1 = Math.sin(omega * p1.t);
    vCos += 0.5 * ((p0.v - vMean) * c0 + (p1.v - vMean) * c1) * dt;
    vSin += 0.5 * ((p0.v - vMean) * s0 + (p1.v - vMean) * s1) * dt;
    iCos += 0.5 * ((p0.i - iMean) * c0 + (p1.i - iMean) * c1) * dt;
    iSin += 0.5 * ((p0.i - iMean) * s0 + (p1.i - iMean) * s1) * dt;
  }
  if (Math.hypot(vCos, vSin) < 1e-9 || Math.hypot(iCos, iSin) < 1e-11) return null;
  let deg = ((Math.atan2(vCos, vSin) - Math.atan2(iCos, iSin)) * 180) / Math.PI;
  while (deg > 180) deg -= 360;
  while (deg <= -180) deg += 360;
  return Math.abs(deg) < 0.05 ? 0 : deg;
}
