import type { ScopeRingLike, ScopeSegment, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';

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
  tFirst: number | null;
  tLatest: number | null;
}

export function getSegmentTimeBounds(traces: ScopeTraceItem[]): { tFirst: number | null; tLatest: number | null } {
  let tFirst: number | null = null;
  let tLatest: number | null = null;
  for (const tr of traces) {
    const f = tr.ring.firstT();
    const l = tr.ring.lastT();
    if (f !== null && (tFirst === null || f < tFirst)) tFirst = f;
    if (l !== null && (tLatest === null || l > tLatest)) tLatest = l;
  }
  return { tFirst, tLatest };
}

export function clampViewEnd(viewEnd: number, span: number, tFirst: number, tLatest: number): number {
  const dataSpan = tLatest - tFirst;
  if (dataSpan >= span) {
    return Math.max(tFirst + span, Math.min(tLatest, viewEnd));
  }
  const minEnd = Math.min(tLatest, tFirst + span);
  const maxEnd = Math.max(tLatest, tFirst + span);
  return Math.max(minEnd, Math.min(maxEnd, viewEnd));
}

export function computeMaxZoomSpan(tFirst: number | null, tLatest: number | null): number {
  const dataSpan = tFirst !== null && tLatest !== null ? Math.max(0, tLatest - tFirst) : 0;
  return Math.min(2.0, Math.max(0.5, dataSpan * 1.25));
}

export function findStableRisingTrigger(
  ring: ScopeRingLike,
  latestT: number,
  winSec: number
): number | null {
  if (ring.length < 6) return null;
  const searchStart = latestT - Math.max(winSec * 3.5, 0.08);
  const idx0 = ring.lowerBound(searchStart);
  let vMin = ring.vAt(idx0), vMax = vMin, vAbs = Math.abs(vMin);
  let iMin = ring.iAt(idx0), iMax = iMin, iAbs = Math.abs(iMin);
  for (let k = idx0 + 1; k < ring.length; k++) {
    const v = ring.vAt(k), i = ring.iAt(k);
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
    if (Math.abs(v) > vAbs) vAbs = Math.abs(v);
    if (i < iMin) iMin = i;
    if (i > iMax) iMax = i;
    if (Math.abs(i) > iAbs) iAbs = Math.abs(i);
  }
  const vPp = vMax - vMin;
  const iPp = iMax - iMin;
  const useV = vPp >= 1e-4 && (vAbs <= 1e-3 || vPp >= vAbs * 1e-3);
  const useI = !useV && iPp >= 1e-5 && (iAbs <= 1e-4 || iPp >= iAbs * 1e-3);
  if (!useV && !useI) return null;

  const pp = useV ? vPp : iPp;
  const mid = 0.5 * (useV ? vMin + vMax : iMin + iMax);
  const hyst = 0.08 * pp;
  const pick = useV ? (k: number) => ring.vAt(k) : (k: number) => ring.iAt(k);

  let armed = pick(idx0) < mid - hyst;
  const crossings: number[] = [];
  for (let k = idx0 + 1; k < ring.length; k++) {
    const y0 = pick(k - 1), y1 = pick(k);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      crossings.push(ring.tAt(k - 1) + frac * (ring.tAt(k) - ring.tAt(k - 1)));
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
    return { viewStart: 0, viewEnd: span, span, triggered: false, tFirst: null, tLatest: null };
  }

  if (seg.followLive === false) {
    const rawEnd = typeof seg.viewEnd === 'number' && Number.isFinite(seg.viewEnd) ? seg.viewEnd : tLatest;
    const ve = clampViewEnd(rawEnd, span, tFirst, tLatest);
    return { viewStart: ve - span, viewEnd: ve, span, triggered: false, tFirst, tLatest };
  }

  const effTrigger = seg.triggerMode ?? panelTriggerMode;
  const primary = traces[0];
  if (effTrigger === 'trigger' && primary && primary.ring.length >= 6 && tLatest - tFirst >= span) {
    const tTrig = findStableRisingTrigger(primary.ring, tLatest, span);
    if (tTrig !== null) {
      return { viewStart: tTrig, viewEnd: tTrig + span, span, triggered: true, tFirst, tLatest };
    }
  }

  // Right-edge continuous flow (Falstad style).
  return { viewStart: tLatest - span, viewEnd: tLatest, span, triggered: false, tFirst, tLatest };
}

export function zoomAtCursor(
  cur: ScopeViewportState,
  newSpan: number,
  cursorRatio: number,
  tFirst: number | null,
  tLatest: number | null
): { viewStart: number; viewEnd: number; followLive: boolean } {
  const r = Math.max(0, Math.min(1, cursorRatio));
  const oldSpan = Math.max(1e-9, cur.viewEnd - cur.viewStart);
  const tCursor = cur.viewStart + r * oldSpan;

  if (!cur.frozen && cur.followLive && r >= 0.9) {
    const ve = tLatest ?? cur.viewEnd;
    return { viewStart: ve - newSpan, viewEnd: ve, followLive: true };
  }
  let newViewEnd = tCursor + (1 - r) * newSpan;
  if (tFirst !== null && tLatest !== null) {
    newViewEnd = clampViewEnd(newViewEnd, newSpan, tFirst, tLatest);
  }
  return { viewStart: newViewEnd - newSpan, viewEnd: newViewEnd, followLive: false };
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
  const nextEnd = clampViewEnd(viewEnd + deltaT, span, tOldest, tLatest);
  return { viewStart: nextEnd - span, viewEnd: nextEnd, followLive: false };
}
