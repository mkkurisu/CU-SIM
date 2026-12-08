import type { Component, TickSnapshot, Wire } from '../types/circuit';
import {
  DEFAULT_SCOPE_INFO,
  loadScopeDefaults,
  type ScopeSegment,
  type ScopeTraceItem,
} from '../types/scope';
import { ScopeRingBuffer } from './oscilloscope_ring';
import { formatSecPerDiv } from './oscilloscope_scales';
import {
  assignCombinedTraceColors,
  getSegmentTraceColors,
} from './oscilloscope_signal';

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
  const trace: ScopeTraceItem = {
    targetKind, targetId, label, vColor: color, iColor, pColor: '#c084fc',
    showV: def.showV, showI: def.showI, showP: def.showP, ring: new ScopeRingBuffer(),
  };
  return {
    id: `${targetKind === 'component' ? 'seg_c_' : 'seg_w_'}${targetId}_${Date.now().toString(36)}`,
    targetKind, targetId, label, color, msPerDiv: def.msPerDiv, frozen: false,
    followLive: true, viewEnd: 0,
    showV: def.showV, showI: def.showI, showP: def.showP,
    triggerMode: def.triggerMode, scaleMode: def.scaleMode, coupling: def.coupling,
    voltPerDiv: undefined, vOffset: 0,
    manualMaxV: def.manualMaxV, manualMaxI: def.manualMaxI, manualMaxP: def.manualMaxP,
    peakMaxV: 0, peakMaxI: 0, peakMaxP: 0, info: { ...def.info },
    undocked: false, traces: [trace],
  };
}

export function normalizeSegmentTraces(seg: ScopeSegment): void {
  if (!Array.isArray(seg.traces) || seg.traces.length === 0) {
    const { vColor, iColor, pColor } = getSegmentTraceColors(seg);
    seg.traces = [{
      targetKind: seg.targetKind, targetId: seg.targetId, label: seg.label,
      vColor, iColor, pColor,
      showV: seg.showV !== false, showI: seg.showI !== false, showP: Boolean(seg.showP),
      ring: new ScopeRingBuffer(),
    }];
  }
  for (const tr of seg.traces) {
    if (!tr.ring || typeof tr.ring.ingestBatch !== 'function') {
      tr.ring = new ScopeRingBuffer();
    }
  }
  const p = seg.traces[0];
  seg.targetKind = p.targetKind;
  seg.targetId = p.targetId;
  if (typeof seg.followLive !== 'boolean') seg.followLive = true;
  if (typeof seg.viewEnd !== 'number' || !Number.isFinite(seg.viewEnd)) {
    seg.viewEnd = p.ring.lastT() ?? 0;
  }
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
      if (kept.length < 2 && seg.plotMode === 'xy_traces') seg.plotMode = 'yt';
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
  _compMap: Map<string, Component>,
  _wireMap: Map<string, Wire>,
  snap: TickSnapshot
): void {
  normalizeSegmentTraces(seg);
  if (seg.frozen) return;
  if (snap.status === 'idle' && snap.tick === 0) {
    resetScopeSegment(seg);
    return;
  }
  if (snap.status !== 'running' && snap.status !== 'paused') return;
  if (!snap.scopeData) return;

  let anyReset = false;
  for (const tr of seg.traces) {
    const shortPrefix = tr.targetKind === 'component' ? 'c' : 'w';
    const longPrefix = tr.targetKind === 'component' ? 'comp' : 'wire';
    const series =
      snap.scopeData[`${shortPrefix}:${tr.targetId}`] ??
      snap.scopeData[`${longPrefix}:${tr.targetId}`] ??
      snap.scopeData[tr.targetId];
    if (series && series.t?.length > 0) {
      if (tr.ring.ingestSeries(series)) anyReset = true;
    }
  }

  const latest = seg.traces[0].ring.lastT();
  if (anyReset) {
    seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;
    seg.followLive = true;
    seg.viewEnd = latest ?? 0;
  } else if (seg.followLive !== false && latest !== null) {
    seg.viewEnd = latest;
  }
}

export function combineScopeSegments(target: ScopeSegment, source: ScopeSegment): void {
  normalizeSegmentTraces(target);
  normalizeSegmentTraces(source);
  const existing = new Set(target.traces.map((t) => `${t.targetKind}:${t.targetId}`));
  for (const tr of source.traces) {
    const k = `${tr.targetKind}:${tr.targetId}`;
    if (!existing.has(k)) {
      existing.add(k);
      target.traces.push({ ...tr });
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
  if (seg.plotMode === 'xy_traces') seg.plotMode = 'yt';
  seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;

  return rest.map((tr, idx) => {
    const created = createScopeSegment(tr.targetKind, tr.targetId, tr.label, idx + 1);
    const pal = getSegmentTraceColors(created);
    created.msPerDiv = seg.msPerDiv;
    created.followLive = seg.followLive;
    created.viewEnd = seg.viewEnd;
    created.traces[0] = { ...tr, vColor: pal.vColor, iColor: pal.iColor, pColor: pal.pColor };
    created.showV = tr.showV; created.showI = tr.showI; created.showP = tr.showP;
    return created;
  });
}

export function resetScopeSegment(seg: ScopeSegment): void {
  normalizeSegmentTraces(seg);
  for (const tr of seg.traces) tr.ring.clear();
  seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0;
  seg.vOffset = 0;
  seg.followLive = true;
  seg.viewEnd = 0;
}

export const METRIC_CHIPS: Array<{ key: string; tip: string }> = [
  { key: 'ac', tip: 'AC Kuplaj Aktif (DC bileşen Vavg çıkarıldı)' },
  { key: 'vRms', tip: 'Etkin Gerilim (Vrms) — AC/DC RMS gerilim değeri' },
  { key: 'vAvg', tip: 'Ortalama Gerilim (Vavg) — Doğrultucu ve PWM ortalama değeri' },
  { key: 'vPp', tip: 'Tepeden Tepeye Gerilim (Vpp = Vmax − Vmin)' },
  { key: 'iRms', tip: 'Etkin Akım (Irms) — RMS akım değeri' },
  { key: 'iAvg', tip: 'Ortalama Akım (Iavg) — Periyot boyunca ortalama akım' },
  { key: 'pAvg', tip: 'Ortalama Güç (Pavg) — p(t) = v(t)·i(t) ortalama güç' },
  { key: 'freq', tip: 'Ölçülen Sinyal Frekansı (Hz) veya DC' },
  { key: 'duty', tip: 'Görev Döngüsü (Duty Cycle %) — Yüksek kalma yüzdesi' },
  { key: 'phase', tip: 'Faz Açısı (Phase °) — Gerilim ve akım arasındaki faz farkı' },
  { key: 'vDiv', tip: 'Dikey Gerilim Ölçeği (Volt/DIV) — Shift+Tekerlek ile değiştir' },
  { key: 'msDiv', tip: 'Yatay Zaman Ölçeği (Sec/DIV) — Ctrl+Tekerlek ile değiştir' },
  { key: 'paused', tip: 'Segment dalga kaydı duraklatıldı' },
];

export function formatMsPerDiv(v: number): string {
  return formatSecPerDiv(v);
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
