import type { Component, TickSnapshot } from '../types/circuit';
import type { ScopeSample, ScopeSegment, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';

export const MS_PER_DIV_STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 300, 500];

export const TRACE_PALETTE: Array<{ v: string; i: string; p: string }> = [
  { v: '#38bdf8', i: '#f59e0b', p: '#c084fc' },
  { v: '#22c55e', i: '#fb7185', p: '#fde047' },
  { v: '#60a5fa', i: '#f97316', p: '#2dd4bf' },
  { v: '#e879f9', i: '#34d399', p: '#fbbf24' },
  { v: '#f43f5e', i: '#38bdf8', p: '#a3e635' },
  { v: '#2dd4bf', i: '#eab308', p: '#f472b6' },
];

export interface ScopeWindowSlice {
  slice: ScopeSample[];
  tStart: number;
  tEnd: number;
  triggered: boolean;
}

export function getSegmentTraceColors(seg: ScopeSegment): { vColor: string; iColor: string; pColor: string } {
  const vColor = seg.color || '#38bdf8';
  const iColor = vColor.toLowerCase() === '#f59e0b' ? '#38bdf8' : '#f59e0b';
  return { vColor, iColor, pColor: '#c084fc' };
}

export function assignCombinedTraceColors(traces: ScopeTraceItem[]): void {
  traces.forEach((tr, idx) => {
    const pal = TRACE_PALETTE[idx % TRACE_PALETTE.length];
    tr.vColor = pal.v;
    tr.iColor = pal.i;
    tr.pColor = pal.p;
  });
}

export function sampleComponentForScope(comp: Component, snap: TickSnapshot): { v: number; cur: number } {
  if (comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') {
    return { v: (snap.motorSpeeds?.[comp.id] ?? 0) * 100, cur: snap.motorCurrents?.[comp.id] ?? 0 };
  }
  if (comp.type === 'ammeter') return { v: 0, cur: snap.meterValues?.[comp.id] ?? 0 };
  if (comp.type === 'voltmeter') return { v: snap.meterValues?.[comp.id] ?? 0, cur: 0 };
  if (comp.type === 'thermal_relay') return { v: snap.thermalHeat?.[comp.id] ?? 0, cur: 0 };
  if (snap.componentVoltages && comp.id in snap.componentVoltages) {
    return { v: snap.componentVoltages[comp.id] ?? 0, cur: snap.componentCurrents?.[comp.id] ?? 0 };
  }
  return { v: snap.componentStates?.[comp.id] ? 1 : 0, cur: 0 };
}

export function lowerBoundT<T extends { t: number }>(arr: T[], targetT: number): number {
  if (arr.length === 0) return 0;
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].t < targetT) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 ? lo - 1 : 0;
}

export function upperBoundT<T extends { t: number }>(arr: T[], targetT: number): number {
  if (arr.length === 0) return -1;
  let lo = 0, hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid].t <= targetT + 1e-9) lo = mid;
    else hi = mid - 1;
  }
  return lo < arr.length - 1 ? lo + 1 : arr.length - 1;
}

export function getVisibleWindowBounds(
  tr: ScopeTraceItem | undefined,
  winSec: number,
  triggerMode: ScopeTriggerMode = 'free'
): { tStart: number; tEnd: number; triggered: boolean; useBuckets: boolean } {
  if (!tr) return { tStart: 0, tEnd: winSec, triggered: false, useBuckets: false };
  const samples = tr.samples;
  const buckets = tr.buckets ?? [];
  const latestT =
    samples.length > 0
      ? samples[samples.length - 1].t
      : buckets.length > 0
      ? buckets[buckets.length - 1].t
      : 0;
  if (samples.length === 0 && buckets.length === 0) {
    return { tStart: 0, tEnd: winSec, triggered: false, useBuckets: false };
  }

  const rawSpan = samples.length >= 2 ? samples[samples.length - 1].t - samples[0].t : 0;
  if (triggerMode === 'trigger' && samples.length >= 6 && winSec <= rawSpan + 1e-6) {
    const tTrig = findLatestRisingTrigger(samples, latestT, winSec);
    if (tTrig !== null) {
      return { tStart: tTrig, tEnd: tTrig + winSec, triggered: true, useBuckets: false };
    }
  }

  const tStart = latestT - winSec;
  const useBuckets = buckets.length >= 2 && (samples.length < 2 || tStart < samples[0].t - 1e-6);
  return { tStart, tEnd: latestT, triggered: false, useBuckets };
}

export function getVisibleSlice(
  samples: ScopeSample[],
  winSec: number,
  triggerMode: ScopeTriggerMode = 'free'
): ScopeWindowSlice {
  if (samples.length === 0) return { slice: [], tStart: 0, tEnd: winSec, triggered: false };
  const latestT = samples[samples.length - 1].t;
  if (triggerMode === 'trigger' && samples.length >= 6) {
    const tTrig = findLatestRisingTrigger(samples, latestT, winSec);
    if (tTrig !== null) {
      const tEnd = tTrig + winSec;
      const i0 = lowerBoundT(samples, tTrig), i1 = upperBoundT(samples, tEnd);
      const slice = samples.slice(i0, i1 + 1);
      if (slice.length >= 2) return { slice, tStart: tTrig, tEnd, triggered: true };
    }
  }
  const tStart = latestT - winSec;
  return { slice: samples.slice(lowerBoundT(samples, tStart)), tStart, tEnd: latestT, triggered: false };
}

function findLatestRisingTrigger(samples: ScopeSample[], latestT: number, winSec: number): number | null {
  const searchStart = latestT - Math.max(winSec * 3.5, 0.08);
  const idx0 = lowerBoundT(samples, searchStart);
  let vMin = samples[idx0].v, vMax = samples[idx0].v;
  let iMin = samples[idx0].i, iMax = samples[idx0].i;
  for (let k = idx0 + 1; k < samples.length; k++) {
    const s = samples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (s.i < iMin) iMin = s.i;
    if (s.i > iMax) iMax = s.i;
  }
  const useV = vMax - vMin >= 1e-4;
  const pp = useV ? vMax - vMin : iMax - iMin;
  if (pp < 1e-6) return null;
  const mid = 0.5 * (useV ? vMin + vMax : iMin + iMax);
  const hyst = 0.08 * pp;
  const pick = (s: ScopeSample) => (useV ? s.v : s.i);

  let armed = pick(samples[idx0]) < mid - hyst;
  let best: number | null = null;
  const maxTrigT = latestT - winSec;
  for (let k = idx0 + 1; k < samples.length; k++) {
    const y0 = pick(samples[k - 1]), y1 = pick(samples[k]);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      const tCross = samples[k - 1].t + frac * (samples[k].t - samples[k - 1].t);
      if (tCross <= maxTrigT) best = tCross;
      armed = false;
    }
  }
  return best;
}
