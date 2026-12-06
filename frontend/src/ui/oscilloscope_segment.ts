import type { Component, ScopeSegment, TickSnapshot, Wire } from '../types/circuit';
import {
  drawScopeSegmentWaveform,
  escHtml,
  getSegmentTraceColors,
  getVisibleSlice,
  MS_PER_DIV_STEPS,
  sampleComponentForScope,
  type ScopeTriggerMode,
} from './oscilloscope_draw';
import { computeScopeMetrics, formatScopeAmp, formatScopeFreq, formatScopeVolt } from './oscilloscope_metrics';

export function pruneScopeSegments(
  segments: ScopeSegment[],
  components: Component[],
  wires: Wire[]
): { next: ScopeSegment[]; changed: boolean } {
  if (segments.length === 0) return { next: segments, changed: false };
  const compIds = new Set(components.map((c) => c.id));
  const wireIds = new Set(wires.map((w) => w.id));
  const next = segments.filter((s) =>
    s.targetKind === 'component' ? compIds.has(s.targetId) : wireIds.has(s.targetId)
  );
  return { next, changed: next.length !== segments.length };
}

export function appendSegmentTickSamples(
  seg: ScopeSegment,
  compMap: Map<string, Component>,
  wireMap: Map<string, Wire>,
  snap: TickSnapshot,
  maxSamples: number
): void {
  if (seg.frozen) return;
  if (snap.status === 'idle' && snap.tick === 0) {
    seg.samples = [];
    return;
  }
  if (snap.status !== 'running' && snap.status !== 'paused') return;

  const key = `${seg.targetKind === 'component' ? 'c' : 'w'}:${seg.targetId}`;
  const batch = snap.scopeSamples?.[key];
  if (batch && batch.length > 0) {
    let lastT = seg.samples.length > 0 ? seg.samples[seg.samples.length - 1].t : -1;
    for (const pt of batch) {
      if (pt.t > lastT) {
        seg.samples.push(pt);
        lastT = pt.t;
      }
    }
    if (seg.samples.length > maxSamples) seg.samples.splice(0, seg.samples.length - maxSamples);
    return;
  }

  let v = 0;
  let cur = 0;
  if (seg.targetKind === 'wire' && wireMap.has(seg.targetId)) {
    v = snap.wireVoltages?.[seg.targetId] ?? 0;
    cur = snap.wireCurrents?.[seg.targetId] ?? 0;
  } else if (seg.targetKind === 'component') {
    const comp = compMap.get(seg.targetId);
    if (comp) ({ v, cur } = sampleComponentForScope(comp, snap));
  }
  const last = seg.samples[seg.samples.length - 1];
  if (!last || snap.simTime > last.t) {
    seg.samples.push({ t: snap.simTime, v, i: cur });
    if (seg.samples.length > maxSamples) seg.samples.shift();
  }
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
  let dragging = false;
  let startY = 0;
  let startH = 0;
  resizerEl.addEventListener('mousedown', (e) => {
    dragging = true;
    startY = e.clientY;
    startH = getHeight();
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    setHeight(Math.min(420, Math.max(120, startH + (startY - e.clientY))));
  }, { signal });
  window.addEventListener('mouseup', () => { dragging = false; }, { signal });
}

export function buildScopeSegmentCard(
  seg: ScopeSegment,
  selected: boolean,
  onSelect: () => void,
  onClose: () => void,
  onToggleTrace: () => void,
  onWheelZoom: (dir: -1 | 1, fine: boolean) => void,
  onHover: (ratio: number) => void,
  onHoverLeave: () => void
): HTMLElement {
  const { vColor, iColor } = getSegmentTraceColors(seg);
  const showV = seg.showV !== false;
  const showI = seg.showI !== false;
  const card = document.createElement('div');
  card.className = `scope-segment ${selected ? 'selected' : ''}`;
  card.dataset.segId = seg.id;
  card.innerHTML = `
    <div class="scope-seg-header">
      <div class="scope-seg-title">
        <span class="scope-dot" style="background:${vColor}"></span>
        <span>${escHtml(seg.label)}</span>
        <button type="button" class="scope-trace-toggle ${showV ? 'active' : ''}" data-trace="v" style="--tc:${vColor}" title="Gerilim V(t) Aç/Kapa">V</button>
        <button type="button" class="scope-trace-toggle ${showI ? 'active' : ''}" data-trace="i" style="--tc:${iColor}" title="Akım I(t) Aç/Kapa">I</button>
      </div>
      <div class="scope-seg-meta">
        <span class="scope-seg-readout"></span>
        <button type="button" class="scope-seg-close" title="Segmenti Kapat">×</button>
      </div>
    </div>
    <canvas class="scope-seg-canvas" title="Ctrl+Tekerlek: Zaman Ölçeği Zoom (Ctrl+Shift: İnce Ayar)"></canvas>
  `;
  card.querySelectorAll<HTMLButtonElement>('.scope-trace-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.dataset.trace === 'v') seg.showV = seg.showV === false;
      else seg.showI = seg.showI === false;
      btn.classList.toggle('active', btn.dataset.trace === 'v' ? seg.showV !== false : seg.showI !== false);
      onToggleTrace();
    });
  });
  card.addEventListener('wheel', (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    onWheelZoom(e.deltaY < 0 ? -1 : 1, e.shiftKey);
  }, { passive: false });
  card.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.scope-seg-close, .scope-trace-toggle')) return;
    onSelect();
  });
  card.querySelector('.scope-seg-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    onClose();
  });
  const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
  canvas?.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    onHover(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  });
  canvas?.addEventListener('mouseleave', () => onHoverLeave());
  return card;
}

export function drawScopeSegmentCard(
  card: HTMLElement,
  seg: ScopeSegment,
  triggerMode: ScopeTriggerMode,
  hoverRatio: number | null = null
): void {
  const roEl = card.querySelector('.scope-seg-readout') as HTMLElement | null;
  const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  if (roEl) {
    const winSec = Math.max(0.0002, (seg.msPerDiv / 1000) * 10);
    const { slice } = getVisibleSlice(seg.samples, winSec, triggerMode);
    const wide = getVisibleSlice(seg.samples, Math.max(winSec, 0.25), 'free').slice;
    const m = computeScopeMetrics(slice.length > 0 ? slice : seg.samples.slice(-64), wide);
    const parts: string[] = [];
    if (seg.showV !== false) {
      parts.push(
        `Vrms ${formatScopeVolt(m.vRms)}`,
        `Vmax ${formatScopeVolt(m.vMax)}`,
        `Vmin ${formatScopeVolt(m.vMin)}`,
        `Vpp ${formatScopeVolt(m.vPp)}`
      );
    }
    if (seg.showI !== false) {
      parts.push(
        `Irms ${formatScopeAmp(m.iRms)}`,
        `Imax ${formatScopeAmp(m.iMax)}`,
        `Imin ${formatScopeAmp(m.iMin)}`
      );
    }
    parts.push(formatScopeFreq(m.freqHz), `${formatMsPerDiv(seg.msPerDiv)}ms/div`);
    if (seg.frozen) parts.push('DURDURULDU');
    roEl.textContent = parts.join(' • ');
  }
  drawScopeSegmentWaveform(canvas, seg, triggerMode, hoverRatio);
}
