import type { ScopeSample, ScopeSegment, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';

export interface ScopeViewportState {
  viewStart: number;
  viewEnd: number;
  followLive: boolean;
  frozen: boolean;
}

export interface ResolvedViewport {
  viewStart: number;
  viewEnd: number;
  span: number;
  triggered: boolean;
  rollMode: boolean;
  tFirst: number | null;
  tLatest: number | null;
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

export function getSegmentTimeBounds(traces: ScopeTraceItem[]): { tFirst: number | null; tLatest: number | null } {
  let tFirst: number | null = null;
  let tLatest: number | null = null;
  for (const tr of traces) {
    const candidatesFirst: number[] = [];
    const candidatesLast: number[] = [];
    if (tr.samples.length > 0) {
      candidatesFirst.push(tr.samples[0].t);
      candidatesLast.push(tr.samples[tr.samples.length - 1].t);
    }
    if (tr.buckets && tr.buckets.length > 0) {
      candidatesFirst.push(tr.buckets[0].t);
      candidatesLast.push(tr.buckets[tr.buckets.length - 1].t);
    }
    for (const f of candidatesFirst) {
      if (tFirst === null || f < tFirst) tFirst = f;
    }
    for (const l of candidatesLast) {
      if (tLatest === null || l > tLatest) tLatest = l;
    }
  }
  return { tFirst, tLatest };
}

export function findStableRisingTrigger(
  samples: ScopeSample[],
  latestT: number,
  winSec: number
): number | null {
  if (samples.length < 6) return null;
  const searchStart = latestT - Math.max(winSec * 3.5, 0.08);
  const idx0 = lowerBoundT(samples, searchStart);
  let vMin = samples[idx0].v, vMax = samples[idx0].v, vAbs = Math.abs(samples[idx0].v);
  let iMin = samples[idx0].i, iMax = samples[idx0].i, iAbs = Math.abs(samples[idx0].i);
  for (let k = idx0 + 1; k < samples.length; k++) {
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
  const useI = !useV && iPp >= 1e-5 && (iAbs <= 1e-4 || iPp >= iAbs * 1e-3);
  if (!useV && !useI) return null;

  const pp = useV ? vPp : iPp;
  const mid = 0.5 * (useV ? vMin + vMax : iMin + iMax);
  const hyst = 0.08 * pp;
  const pick = (s: ScopeSample) => (useV ? s.v : s.i);

  let armed = pick(samples[idx0]) < mid - hyst;
  const crossings: number[] = [];
  for (let k = idx0 + 1; k < samples.length; k++) {
    const y0 = pick(samples[k - 1]), y1 = pick(samples[k]);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      crossings.push(samples[k - 1].t + frac * (samples[k].t - samples[k - 1].t));
      armed = false;
    }
  }
  if (crossings.length < 2) return null;

  const maxTrigT = latestT - winSec;
  let best: number | null = null;
  for (const tCross of crossings) {
    if (tCross <= maxTrigT) best = tCross;
  }
  return best;
}

export function resolveSegmentViewport(
  seg: ScopeSegment,
  panelTriggerMode: ScopeTriggerMode = 'free'
): ResolvedViewport {
  const span = Math.max(0.0002, (seg.msPerDiv / 1000) * 10);
  const traces = seg.traces?.length ? seg.traces : [];
  const { tFirst, tLatest } = getSegmentTimeBounds(traces);
  if (tFirst === null || tLatest === null) {
    return { viewStart: 0, viewEnd: span, span, triggered: false, rollMode: false, tFirst: null, tLatest: null };
  }

  if (seg.followLive === false) {
    const ve = typeof seg.viewEnd === 'number' && Number.isFinite(seg.viewEnd) ? seg.viewEnd : tLatest;
    return { viewStart: ve - span, viewEnd: ve, span, triggered: false, rollMode: false, tFirst, tLatest };
  }

  const dataSpan = tLatest - tFirst;
  if (dataSpan < span - 1e-9) {
    return { viewStart: tFirst, viewEnd: tFirst + span, span, triggered: false, rollMode: true, tFirst, tLatest };
  }

  const effTrigger = seg.triggerMode ?? panelTriggerMode;
  const primary = traces[0];
  const rawSpan = primary && primary.samples.length >= 2
    ? primary.samples[primary.samples.length - 1].t - primary.samples[0].t
    : 0;
  if (effTrigger === 'trigger' && primary && primary.samples.length >= 6 && span <= rawSpan + 1e-6) {
    const tTrig = findStableRisingTrigger(primary.samples, tLatest, span);
    if (tTrig !== null) {
      return { viewStart: tTrig, viewEnd: tTrig + span, span, triggered: true, rollMode: false, tFirst, tLatest };
    }
  }

  return { viewStart: tLatest - span, viewEnd: tLatest, span, triggered: false, rollMode: false, tFirst, tLatest };
}

export function zoomAtCursor(
  cur: ScopeViewportState,
  newSpan: number,
  cursorRatio: number,
  tLatest: number | null
): { viewStart: number; viewEnd: number; followLive: boolean } {
  const r = Math.max(0, Math.min(1, cursorRatio));
  const oldSpan = Math.max(1e-9, cur.viewEnd - cur.viewStart);
  const tCursor = cur.viewStart + r * oldSpan;

  if (!cur.frozen && cur.followLive && r >= 0.9) {
    const ve = tLatest ?? cur.viewEnd;
    return { viewStart: ve - newSpan, viewEnd: ve, followLive: true };
  }
  const newViewStart = tCursor - r * newSpan;
  return { viewStart: newViewStart, viewEnd: newViewStart + newSpan, followLive: false };
}

export function panViewport(
  viewEnd: number,
  span: number,
  deltaX: number,
  plotWidth: number,
  tOldest: number,
  tLatest: number
): { viewStart: number; viewEnd: number; followLive: false } {
  if (plotWidth <= 0) {
    return { viewStart: viewEnd - span, viewEnd, followLive: false };
  }
  const deltaT = -(deltaX / plotWidth) * span;
  const minEnd = tOldest + span * 0.1;
  const maxEnd = Math.max(minEnd, tLatest);
  const nextEnd = Math.max(minEnd, Math.min(maxEnd, viewEnd + deltaT));
  return { viewStart: nextEnd - span, viewEnd: nextEnd, followLive: false };
}
