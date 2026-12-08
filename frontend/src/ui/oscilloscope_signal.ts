import type { Component, TickSnapshot } from '../types/circuit';
import type { ScopeSegment, ScopeSeries, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';
import {
  computeMaxZoomSpan,
  panViewport,
  resolveSegmentViewport,
  zoomAtCursor,
} from './oscilloscope_viewport';

export const MS_PER_DIV_STEPS = [
  0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200,
];

export const TRACE_PALETTE: Array<{ v: string; i: string; p: string }> = [
  { v: '#38bdf8', i: '#f59e0b', p: '#c084fc' },
  { v: '#22c55e', i: '#fb7185', p: '#fde047' },
  { v: '#60a5fa', i: '#f97316', p: '#2dd4bf' },
  { v: '#e879f9', i: '#34d399', p: '#fbbf24' },
  { v: '#f43f5e', i: '#38bdf8', p: '#a3e635' },
  { v: '#2dd4bf', i: '#eab308', p: '#f472b6' },
];

export function stepMsPerDiv(current: number, dir: -1 | 1): number {
  let idx = MS_PER_DIV_STEPS.findIndex((s) => s >= current - 1e-6);
  if (idx < 0) idx = MS_PER_DIV_STEPS.length - 1;
  return MS_PER_DIV_STEPS[Math.min(MS_PER_DIV_STEPS.length - 1, Math.max(0, idx + dir))];
}

export function stepMsPerDivFine(current: number, dir: -1 | 1): number {
  const factor = dir < 0 ? 0.85 : 1.18;
  const raw = Math.min(200, Math.max(0.02, current * factor));
  return raw < 1 ? +raw.toFixed(2) : raw < 10 ? +raw.toFixed(1) : Math.round(raw);
}

export function applySegmentZoom(
  seg: ScopeSegment,
  dir: -1 | 1,
  fine: boolean,
  cursorRatio: number,
  panelTriggerMode: ScopeTriggerMode
): void {
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  let nextMs = fine ? stepMsPerDivFine(seg.msPerDiv, dir) : stepMsPerDiv(seg.msPerDiv, dir);
  if (dir > 0 && vp.tFirst !== null && vp.tLatest !== null) {
    const maxMs = computeMaxZoomSpan(vp.tFirst, vp.tLatest) * 100;
    nextMs = Math.min(nextMs, Math.max(seg.msPerDiv, maxMs));
  }
  const newSpan = Math.max(0.0002, (nextMs / 1000) * 10);
  const zoomed = zoomAtCursor(
    { viewStart: vp.viewStart, viewEnd: vp.viewEnd, followLive: seg.followLive !== false, frozen: seg.frozen },
    newSpan, cursorRatio, vp.tFirst, vp.tLatest
  );
  seg.msPerDiv = nextMs;
  seg.followLive = zoomed.followLive;
  seg.viewEnd = zoomed.viewEnd;
}

export function applySegmentPan(
  seg: ScopeSegment,
  deltaX: number,
  plotWidth: number,
  panelTriggerMode: ScopeTriggerMode
): boolean {
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  if (vp.tFirst === null || vp.tLatest === null) return false;
  const panned = panViewport(vp.viewEnd, vp.span, deltaX, plotWidth, vp.tFirst, vp.tLatest);
  seg.followLive = false;
  seg.viewEnd = panned.viewEnd;
  return true;
}

export function toggleSegmentFreeze(seg: ScopeSegment, panelTriggerMode: ScopeTriggerMode): void {
  if (seg.frozen) {
    seg.frozen = false;
    seg.followLive = true;
  } else {
    seg.viewEnd = resolveSegmentViewport(seg, panelTriggerMode).viewEnd;
    seg.frozen = true;
  }
}

export function applySegmentPreRoll(seg: ScopeSegment, key: string, series: ScopeSeries): boolean {
  if (!series?.t || series.t.length === 0 || seg.frozen) return false;
  const tr = seg.traces.find((t) => `${t.targetKind === 'component' ? 'c' : 'w'}:${t.targetId}` === key);
  if (!tr) return false;
  tr.ring.prependPreRollSeries(series);
  if (seg.followLive !== false) {
    seg.viewEnd = tr.ring.lastT() ?? seg.viewEnd;
  }
  return true;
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
