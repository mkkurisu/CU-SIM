import type { Component, TickSnapshot } from '../types/circuit';
import type { ScopeSegment, ScopeSeries, ScopeTraceItem, ScopeTriggerMode } from '../types/scope';
import {
  MS_PER_DIV_STEPS,
  nearestVoltPerDiv,
  stepMsPerDiv,
  stepVoltPerDiv,
  VERTICAL_HALF_DIVS,
} from './oscilloscope_scales';
import {
  panViewport,
  resolveSegmentViewport,
  zoomAtCursor,
} from './oscilloscope_viewport';

export { MS_PER_DIV_STEPS, stepMsPerDiv, stepVoltPerDiv, nearestVoltPerDiv };

export const TRACE_PALETTE: Array<{ v: string; i: string; p: string }> = [
  { v: '#38bdf8', i: '#f59e0b', p: '#c084fc' },
  { v: '#22c55e', i: '#fb7185', p: '#fde047' },
  { v: '#60a5fa', i: '#f97316', p: '#2dd4bf' },
  { v: '#e879f9', i: '#34d399', p: '#fbbf24' },
  { v: '#f43f5e', i: '#38bdf8', p: '#a3e635' },
  { v: '#2dd4bf', i: '#eab308', p: '#f472b6' },
];

export function applySegmentZoom(
  seg: ScopeSegment,
  dir: -1 | 1,
  cursorRatio: number,
  panelTriggerMode: ScopeTriggerMode
): void {
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  const nextMs = stepMsPerDiv(seg.msPerDiv, dir);
  const newSpan = Math.max(0.0002, (nextMs / 1000) * 10);
  const zoomed = zoomAtCursor(
    { viewStart: vp.viewStart, viewEnd: vp.viewEnd, followLive: seg.followLive !== false, frozen: seg.frozen },
    newSpan, cursorRatio, vp.tFirst, vp.tLatest
  );
  seg.msPerDiv = nextMs;
  seg.followLive = zoomed.followLive;
  seg.viewEnd = zoomed.viewEnd;
}

export function applySegmentVoltZoom(seg: ScopeSegment, dir: -1 | 1): void {
  let baseVDiv: number;
  if (seg.scaleMode === 'manual') {
    baseVDiv = seg.voltPerDiv ?? nearestVoltPerDiv((seg.manualMaxV ?? 12) / VERTICAL_HALF_DIVS);
  } else {
    const autoHalf = Math.max(0.02, seg.lastAutoScaleV ?? seg.manualMaxV ?? 10);
    baseVDiv = nearestVoltPerDiv(autoHalf / VERTICAL_HALF_DIVS);
  }
  const nextVDiv = stepVoltPerDiv(baseVDiv, dir);
  seg.scaleMode = 'manual';
  seg.voltPerDiv = nextVDiv;
  seg.manualMaxV = nextVDiv * VERTICAL_HALF_DIVS;
}

export function resetSegmentVerticalAuto(seg: ScopeSegment): void {
  seg.scaleMode = 'auto';
  seg.vOffset = 0;
  seg.peakMaxV = 0;
  seg.peakMaxI = 0;
  seg.peakMaxP = 0;
}

export function applySegmentPan(
  seg: ScopeSegment,
  deltaX: number,
  deltaY: number,
  plotWidth: number,
  plotHeight: number,
  panelTriggerMode: ScopeTriggerMode
): boolean {
  let changed = false;
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  if (deltaX !== 0 && vp.tFirst !== null && vp.tLatest !== null) {
    const panned = panViewport(vp.viewEnd, vp.span, deltaX, plotWidth, vp.tFirst, vp.tLatest);
    seg.followLive = false;
    seg.viewEnd = panned.viewEnd;
    changed = true;
  }
  if (seg.scaleMode === 'manual' && deltaY !== 0 && plotHeight > 0) {
    const halfH = Math.max(10, plotHeight / 2 - 5);
    const vDiv = seg.voltPerDiv ?? nearestVoltPerDiv((seg.manualMaxV ?? 12) / VERTICAL_HALF_DIVS);
    const scaleV = vDiv * VERTICAL_HALF_DIVS;
    seg.vOffset = (seg.vOffset ?? 0) - (deltaY / halfH) * scaleV;
    changed = true;
  }
  return changed;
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
