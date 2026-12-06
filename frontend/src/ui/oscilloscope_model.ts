import type { Component, TickSnapshot, Wire } from '../types/circuit';
import {
  DEFAULT_SCOPE_INFO,
  loadScopeDefaults,
  type ScopeSample,
  type ScopeSegment,
  type ScopeTraceItem,
} from '../types/scope';
import {
  assignCombinedTraceColors,
  getSegmentTraceColors,
  MS_PER_DIV_STEPS,
  sampleComponentForScope,
} from './oscilloscope_signal';

import {
  BUCKET_DT,
  MAX_BUCKETS,
  MAX_RAW_SAMPLES,
  pushSampleToBuckets,
} from './oscilloscope_buckets';

export { BUCKET_DT, MAX_BUCKETS, MAX_RAW_SAMPLES, pushSampleToBuckets };

const SEGMENT_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#fb7185', '#2dd4bf'];

export function createScopeSegment(
  targetKind: 'component' | 'wire',
  targetId: string,
  label: string,
  colorIdx: number
): ScopeSegment {
  const def = loadScopeDefaults();
  const color = SEGMENT_COLORS[colorIdx % SEGMENT_COLORS.length];
  const iColor = color.toLowerCase() === '#f59e0b' ? '#38bdf8' : '#f59e0b';
  const samples: ScopeSample[] = [];
  const trace: ScopeTraceItem = {
    targetKind, targetId, label, vColor: color, iColor, pColor: '#c084fc',
    showV: def.showV, showI: def.showI, showP: def.showP, samples, buckets: [],
  };
  return {
    id: `${targetKind === 'component' ? 'seg_c_' : 'seg_w_'}${targetId}_${Date.now().toString(36)}`,
    targetKind, targetId, label, color, msPerDiv: def.msPerDiv, frozen: false,
    showV: def.showV, showI: def.showI, showP: def.showP,
    triggerMode: def.triggerMode, scaleMode: def.scaleMode,
    manualMaxV: def.manualMaxV, manualMaxI: def.manualMaxI, manualMaxP: def.manualMaxP,
    peakMaxV: 0, peakMaxI: 0, peakMaxP: 0, info: { ...def.info },
    undocked: false, traces: [trace], samples,
  };
}

export function normalizeSegmentTraces(seg: ScopeSegment): void {
  if (!Array.isArray(seg.traces) || seg.traces.length === 0) {
    const { vColor, iColor, pColor } = getSegmentTraceColors(seg);
    const samples = Array.isArray(seg.samples) ? seg.samples : [];
    seg.traces = [{
      targetKind: seg.targetKind, targetId: seg.targetId, label: seg.label,
      vColor, iColor, pColor,
      showV: seg.showV !== false, showI: seg.showI !== false, showP: Boolean(seg.showP),
      samples, buckets: [],
    }];
  }
  for (const tr of seg.traces) {
    if (!Array.isArray(tr.buckets)) tr.buckets = [];
  }
  const p = seg.traces[0];
  seg.targetKind = p.targetKind;
  seg.targetId = p.targetId;
  seg.samples = p.samples;
  if (!seg.info) seg.info = { ...DEFAULT_SCOPE_INFO };
}

export function pruneScopeSegments(
  segments: ScopeSegment[],
  components: Component[],
  wires: Wire[]
): { next: ScopeSegment[]; changed: boolean } {
  if (segments.length === 0) return { next: segments, changed: false };
  const compIds = new Set(components.map((c) => c.id));
  const wireIds = new Set(wires.map((w) => w.id));
  let changed = false;
  const next: ScopeSegment[] = [];
  for (const seg of segments) {
    normalizeSegmentTraces(seg);
    const kept = seg.traces.filter((t) => (t.targetKind === 'component' ? compIds.has(t.targetId) : wireIds.has(t.targetId)));
    if (kept.length !== seg.traces.length) {
      changed = true;
      seg.traces = kept;
      if (kept.length === 1) {
        const { vColor, iColor, pColor } = getSegmentTraceColors(seg);
        kept[0].vColor = vColor; kept[0].iColor = iColor; kept[0].pColor = pColor;
        seg.label = kept[0].label;
      } else if (kept.length > 1) {
        assignCombinedTraceColors(kept);
        seg.label = kept.map((t) => t.label).join(' + ');
      }
    }
    if (kept.length > 0) {
      normalizeSegmentTraces(seg);
      next.push(seg);
    } else {
      changed = true;
    }
  }
  return { next, changed };
}

export function appendSegmentTickSamples(
  seg: ScopeSegment,
  compMap: Map<string, Component>,
  wireMap: Map<string, Wire>,
  snap: TickSnapshot,
  maxSamples = MAX_RAW_SAMPLES
): void {
  normalizeSegmentTraces(seg);
  if (seg.frozen) return;
  if (snap.status === 'idle' && snap.tick === 0) {
    for (const tr of seg.traces) { tr.samples = []; tr.buckets = []; }
    seg.samples = seg.traces[0].samples;
    seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;
    return;
  }
  if (snap.status !== 'running' && snap.status !== 'paused') return;

  for (const tr of seg.traces) {
    if (!tr.buckets) tr.buckets = [];
    const key = `${tr.targetKind === 'component' ? 'c' : 'w'}:${tr.targetId}`;
    const batch = snap.scopeSamples?.[key];
    if (batch && batch.length > 0) {
      let lastT = tr.samples.length > 0 ? tr.samples[tr.samples.length - 1].t : -1;
      for (const pt of batch) {
        if (pt.t > lastT) {
          tr.samples.push(pt);
          pushSampleToBuckets(tr.buckets, pt);
          lastT = pt.t;
        }
      }
      if (tr.samples.length > maxSamples + 400) tr.samples.splice(0, tr.samples.length - maxSamples);
      continue;
    }
    let v = 0, cur = 0;
    if (tr.targetKind === 'wire' && wireMap.has(tr.targetId)) {
      v = snap.wireVoltages?.[tr.targetId] ?? 0;
      cur = snap.wireCurrents?.[tr.targetId] ?? 0;
    } else if (tr.targetKind === 'component') {
      const comp = compMap.get(tr.targetId);
      if (comp) ({ v, cur } = sampleComponentForScope(comp, snap));
    }
    const last = tr.samples[tr.samples.length - 1];
    if (!last || snap.simTime > last.t) {
      const pt = { t: snap.simTime, v, i: cur };
      tr.samples.push(pt);
      pushSampleToBuckets(tr.buckets, pt);
      if (tr.samples.length > maxSamples + 400) tr.samples.splice(0, tr.samples.length - maxSamples);
    }
  }
  seg.samples = seg.traces[0].samples;
}

export function combineScopeSegments(target: ScopeSegment, source: ScopeSegment): void {
  normalizeSegmentTraces(target);
  normalizeSegmentTraces(source);
  const existing = new Set(target.traces.map((t) => `${t.targetKind}:${t.targetId}`));
  for (const tr of source.traces) {
    const k = `${tr.targetKind}:${tr.targetId}`;
    if (!existing.has(k)) {
      existing.add(k);
      target.traces.push({ ...tr, samples: tr.samples, buckets: tr.buckets ?? [] });
    }
  }
  assignCombinedTraceColors(target.traces);
  target.label = target.traces.map((t) => t.label).join(' + ');
  target.peakMaxV = 0; target.peakMaxI = 0; target.peakMaxP = 0;
}

export function splitScopeSegment(seg: ScopeSegment): ScopeSegment[] {
  normalizeSegmentTraces(seg);
  if (seg.traces.length <= 1) return [];
  const rest = seg.traces.slice(1);
  seg.traces = [seg.traces[0]];
  const { vColor, iColor, pColor } = getSegmentTraceColors(seg);
  seg.traces[0].vColor = vColor; seg.traces[0].iColor = iColor; seg.traces[0].pColor = pColor;
  seg.label = seg.traces[0].label;
  seg.samples = seg.traces[0].samples;
  seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;

  return rest.map((tr, idx) => {
    const created = createScopeSegment(tr.targetKind, tr.targetId, tr.label, idx + 1);
    const pal = getSegmentTraceColors(created);
    created.msPerDiv = seg.msPerDiv;
    created.traces[0] = { ...tr, vColor: pal.vColor, iColor: pal.iColor, pColor: pal.pColor, buckets: tr.buckets ?? [] };
    created.samples = created.traces[0].samples;
    created.showV = tr.showV; created.showI = tr.showI; created.showP = tr.showP;
    return created;
  });
}

export function resetScopeSegment(seg: ScopeSegment): void {
  normalizeSegmentTraces(seg);
  for (const tr of seg.traces) { tr.samples = []; tr.buckets = []; }
  seg.samples = seg.traces[0].samples;
  seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;
}

export function stepMsPerDiv(current: number, dir: -1 | 1): number {
  let idx = MS_PER_DIV_STEPS.findIndex((s) => s >= current - 1e-6);
  if (idx < 0) idx = MS_PER_DIV_STEPS.length - 1;
  return MS_PER_DIV_STEPS[Math.min(MS_PER_DIV_STEPS.length - 1, Math.max(0, idx + dir))];
}

export function stepMsPerDivFine(current: number, dir: -1 | 1): number {
  const factor = dir < 0 ? 0.85 : 1.18;
  const raw = Math.min(500, Math.max(0.02, current * factor));
  return raw < 1 ? +raw.toFixed(2) : raw < 10 ? +raw.toFixed(1) : Math.round(raw);
}

export function formatMsPerDiv(v: number): string {
  return Number(v.toFixed(2)).toString();
}

export function bindScopeResizer(
  resizerEl: HTMLElement,
  signal: AbortSignal,
  getHeight: () => number,
  setHeight: (h: number) => void
): void {
  let dragging = false, startY = 0, startH = 0;
  resizerEl.addEventListener('mousedown', (e) => {
    dragging = true; startY = e.clientY; startH = getHeight(); e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (dragging) setHeight(Math.min(520, Math.max(110, startH + (startY - e.clientY))));
  }, { signal });
  window.addEventListener('mouseup', () => { dragging = false; }, { signal });
}
