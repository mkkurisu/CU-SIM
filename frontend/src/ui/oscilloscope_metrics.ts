import type { ScopeSample } from '../types/circuit';

export interface ScopeMetrics {
  vRms: number;
  vPp: number;
  iRms: number;
  freqHz: number | null;
}

export function computeScopeMetrics(samples: ScopeSample[]): ScopeMetrics {
  if (samples.length === 0) {
    return { vRms: 0, vPp: 0, iRms: 0, freqHz: null };
  }
  if (samples.length === 1) {
    return {
      vRms: Math.abs(samples[0].v),
      vPp: 0,
      iRms: Math.abs(samples[0].i),
      freqHz: null,
    };
  }

  let vMin = samples[0].v;
  let vMax = samples[0].v;
  let sumV2 = 0;
  let sumI2 = 0;
  let totalDt = 0;

  for (let k = 0; k < samples.length; k++) {
    const s = samples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (k > 0) {
      const dt = Math.max(0, s.t - samples[k - 1].t);
      const vMid = 0.5 * (s.v + samples[k - 1].v);
      const iMid = 0.5 * (s.i + samples[k - 1].i);
      sumV2 += vMid * vMid * dt;
      sumI2 += iMid * iMid * dt;
      totalDt += dt;
    }
  }

  const vRms = totalDt > 0 ? Math.sqrt(sumV2 / totalDt) : Math.abs(samples[samples.length - 1].v);
  const iRms = totalDt > 0 ? Math.sqrt(sumI2 / totalDt) : Math.abs(samples[samples.length - 1].i);
  const vPp = vMax - vMin;

  let freqHz = detectZeroCrossingFreq(samples.map((s) => ({ t: s.t, y: s.v })), vPp);
  if (freqHz === null) {
    let iMin = samples[0].i;
    let iMax = samples[0].i;
    for (const s of samples) {
      if (s.i < iMin) iMin = s.i;
      if (s.i > iMax) iMax = s.i;
    }
    freqHz = detectZeroCrossingFreq(samples.map((s) => ({ t: s.t, y: s.i })), iMax - iMin);
  }

  return { vRms, vPp, iRms, freqHz };
}

function detectZeroCrossingFreq(pts: Array<{ t: number; y: number }>, pp: number): number | null {
  if (pp < 1e-4 || pts.length < 6) return null;
  let minY = pts[0].y;
  let maxY = pts[0].y;
  for (const p of pts) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const mid = 0.5 * (minY + maxY);
  const hyst = pp * 0.05;
  const crossings: number[] = [];

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].y - mid;
    const b = pts[i].y - mid;
    if (a < -hyst && b >= 0) {
      const denom = b - a;
      const frac = denom > 1e-12 ? -a / denom : 0.5;
      crossings.push(pts[i - 1].t + frac * (pts[i].t - pts[i - 1].t));
    } else if (a <= 0 && b > hyst && (crossings.length === 0 || pts[i].t - crossings[crossings.length - 1] > 1e-5)) {
      const denom = b - a;
      const frac = denom > 1e-12 ? -a / denom : 0.5;
      crossings.push(pts[i - 1].t + frac * (pts[i].t - pts[i - 1].t));
    }
  }

  if (crossings.length < 2) return null;
  const avgPeriod = (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
  if (avgPeriod <= 1e-6) return null;
  const freq = 1 / avgPeriod;
  return freq > 0.05 && freq < 1e6 ? freq : null;
}

export function formatScopeVolt(v: number): string {
  const abs = Math.abs(v);
  if (abs > 0 && abs < 0.1) return `${(v * 1000).toFixed(1)}mV`;
  return `${v.toFixed(2)}V`;
}

export function formatScopeAmp(a: number): string {
  const abs = Math.abs(a);
  if (abs > 0 && abs < 1e-3) return `${(a * 1e6).toFixed(1)}µA`;
  if (abs > 0 && abs < 1) return `${(a * 1000).toFixed(2)}mA`;
  return `${a.toFixed(3)}A`;
}

export function formatScopeFreq(hz: number | null): string {
  if (hz === null) return 'DC';
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)}kHz`;
  return `${hz.toFixed(1)}Hz`;
}
