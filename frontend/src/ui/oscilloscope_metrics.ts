import type { ScopeSample } from '../types/circuit';

export interface ScopeMetrics {
  vRms: number;
  vMax: number;
  vMin: number;
  vPp: number;
  iRms: number;
  iMax: number;
  iMin: number;
  freqHz: number | null;
}

export function computeScopeMetrics(
  visibleSamples: ScopeSample[],
  freqFallbackSamples?: ScopeSample[]
): ScopeMetrics {
  if (visibleSamples.length === 0) {
    return { vRms: 0, vMax: 0, vMin: 0, vPp: 0, iRms: 0, iMax: 0, iMin: 0, freqHz: null };
  }
  if (visibleSamples.length === 1) {
    const v0 = visibleSamples[0].v;
    const i0 = visibleSamples[0].i;
    return { vRms: Math.abs(v0), vMax: v0, vMin: v0, vPp: 0, iRms: Math.abs(i0), iMax: i0, iMin: i0, freqHz: null };
  }

  let vMin = visibleSamples[0].v;
  let vMax = visibleSamples[0].v;
  let iMin = visibleSamples[0].i;
  let iMax = visibleSamples[0].i;
  let sumV2 = 0;
  let sumI2 = 0;
  let totalDt = 0;

  for (let k = 0; k < visibleSamples.length; k++) {
    const s = visibleSamples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (s.i < iMin) iMin = s.i;
    if (s.i > iMax) iMax = s.i;
    if (k > 0) {
      const dt = Math.max(0, s.t - visibleSamples[k - 1].t);
      const vMid = 0.5 * (s.v + visibleSamples[k - 1].v);
      const iMid = 0.5 * (s.i + visibleSamples[k - 1].i);
      sumV2 += vMid * vMid * dt;
      sumI2 += iMid * iMid * dt;
      totalDt += dt;
    }
  }

  const vRms =
    totalDt > 0 ? Math.sqrt(sumV2 / totalDt) : Math.abs(visibleSamples[visibleSamples.length - 1].v);
  const iRms =
    totalDt > 0 ? Math.sqrt(sumI2 / totalDt) : Math.abs(visibleSamples[visibleSamples.length - 1].i);
  const vPp = vMax - vMin;

  let freqHz = estimateFreqFromSamples(visibleSamples);
  if (freqHz === null && freqFallbackSamples && freqFallbackSamples.length > visibleSamples.length) {
    freqHz = estimateFreqFromSamples(freqFallbackSamples);
  }
  return { vRms, vMax, vMin, vPp, iRms, iMax, iMin, freqHz };
}

export function estimateFreqFromSamples(samples: ScopeSample[]): number | null {
  if (samples.length < 6) return null;
  let vMin = samples[0].v;
  let vMax = samples[0].v;
  let vAbs = Math.abs(samples[0].v);
  let iMin = samples[0].i;
  let iMax = samples[0].i;
  let iAbs = Math.abs(samples[0].i);

  for (let k = 1; k < samples.length; k++) {
    const s = samples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (Math.abs(s.v) > vAbs) vAbs = Math.abs(s.v);
    if (s.i < iMin) iMin = s.i;
    if (s.i > iMax) iMax = s.i;
    if (Math.abs(s.i) > iAbs) iAbs = Math.abs(s.i);
  }

  const vPp = vMax - vMin;
  const iPp = iMax - iMin;
  const useV = vPp >= 1e-4 && (vAbs <= 1e-3 || vPp >= vAbs * 1e-3);
  const useI = !useV && iPp >= 1e-6 && (iAbs <= 1e-5 || iPp >= iAbs * 1e-3);
  if (!useV && !useI) return null;

  const minY = useV ? vMin : iMin;
  const maxY = useV ? vMax : iMax;
  const pp = useV ? vPp : iPp;
  const mid = 0.5 * (minY + maxY);
  const hyst = 0.08 * pp;

  const pick = (s: ScopeSample) => (useV ? s.v : s.i);
  let armed = pick(samples[0]) < mid - hyst;
  const crossings: number[] = [];

  for (let k = 1; k < samples.length; k++) {
    const y0 = pick(samples[k - 1]);
    const y1 = pick(samples[k]);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      crossings.push(samples[k - 1].t + frac * (samples[k].t - samples[k - 1].t));
      armed = false;
    }
  }

  if (crossings.length < 2) return null;
  const span = crossings[crossings.length - 1] - crossings[0];
  if (span <= 1e-6) return null;
  const freq = (crossings.length - 1) / span;
  return freq > 0.05 && freq < 1e6 ? freq : null;
}

export function formatScopeVolt(v: number): string {
  const n = Math.abs(v) < 1e-9 ? 0 : v;
  const abs = Math.abs(n);
  if (abs > 0 && abs < 0.1) return `${(n * 1000).toFixed(1)}mV`;
  return `${n.toFixed(2)}V`;
}

export function formatScopeAmp(a: number): string {
  const n = Math.abs(a) < 1e-12 ? 0 : a;
  const abs = Math.abs(n);
  if (abs > 0 && abs < 1e-3) return `${(n * 1e6).toFixed(1)}µA`;
  if (abs > 0 && abs < 1) return `${(n * 1000).toFixed(2)}mA`;
  return `${n.toFixed(3)}A`;
}

export function formatScopeFreq(hz: number | null): string {
  if (hz === null) return 'DC';
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)}kHz`;
  return `${hz.toFixed(1)}Hz`;
}
