import type { Component, TickSnapshot } from '../types/circuit';
import type { ScopeSample, ScopeSegment, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';
import { MAX_RAW_SAMPLES, prependPreRollSamples } from './oscilloscope_buckets';
import {
  findStableRisingTrigger,
  lowerBoundT,
  panViewport,
  resolveSegmentViewport,
  upperBoundT,
  zoomAtCursor,
} from './oscilloscope_viewport';

export { lowerBoundT, upperBoundT };

export const MS_PER_DIV_STEPS = [
  0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 300, 500, 1000, 2000, 3000,
];

export function stepMsPerDiv(current: number, dir: -1 | 1): number {
  let idx = MS_PER_DIV_STEPS.findIndex((s) => s >= current - 1e-6);
  if (idx < 0) idx = MS_PER_DIV_STEPS.length - 1;
  return MS_PER_DIV_STEPS[Math.min(MS_PER_DIV_STEPS.length - 1, Math.max(0, idx + dir))];
}

export function stepMsPerDivFine(current: number, dir: -1 | 1): number {
  const factor = dir < 0 ? 0.85 : 1.18;
  const raw = Math.min(3000, Math.max(0.02, current * factor));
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
  const nextMs = fine ? stepMsPerDivFine(seg.msPerDiv, dir) : stepMsPerDiv(seg.msPerDiv, dir);
  const newSpan = Math.max(0.0002, (nextMs / 1000) * 10);
  const zoomed = zoomAtCursor(
    { viewStart: vp.viewStart, viewEnd: vp.viewEnd, followLive: seg.followLive !== false, frozen: seg.frozen },
    newSpan, cursorRatio, vp.tLatest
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

export function applySegmentPreRoll(seg: ScopeSegment, key: string, batch: ScopeSample[]): boolean {
  if (batch.length === 0 || seg.frozen) return false;
  const tr = seg.traces.find((t) => `${t.targetKind === 'component' ? 'c' : 'w'}:${t.targetId}` === key);
  if (!tr) return false;
  prependPreRollSamples(tr, batch, MAX_RAW_SAMPLES);
  seg.samples = seg.traces[0].samples;
  if (seg.followLive !== false && tr.samples.length > 0) {
    seg.viewEnd = tr.samples[tr.samples.length - 1].t;
  }
  return true;
}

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

export function getVisibleSlice(
  samples: ScopeSample[],
  winSec: number,
  triggerMode: ScopeTriggerMode = 'free'
): ScopeWindowSlice {
  if (samples.length === 0) return { slice: [], tStart: 0, tEnd: winSec, triggered: false };
  const latestT = samples[samples.length - 1].t;
  if (triggerMode === 'trigger' && samples.length >= 6) {
    const tTrig = findStableRisingTrigger(samples, latestT, winSec);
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
