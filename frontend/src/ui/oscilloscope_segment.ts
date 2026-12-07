import {
  DEFAULT_SCOPE_INFO,
  type ScopeBucket,
  type ScopeCanvasTagHit,
  type ScopeSegment,
  type ScopeTriggerMode,
} from '../types/scope';
import { bindScopeCanvasPan } from './oscilloscope_drag';
import { drawScopeSegmentWaveform, escHtml } from './oscilloscope_draw';
import {
  formatScopeAmp,
  formatScopeDuty,
  formatScopeFreq,
  formatScopePhase,
  formatScopePower,
  formatScopeVolt,
} from './oscilloscope_format';
import { cleanZero, computeScopeMetrics, type ScopeMetrics } from './oscilloscope_metrics';
import { formatMsPerDiv, normalizeSegmentTraces } from './oscilloscope_model';
import {
  lowerBoundT,
  resolveSegmentViewport,
  upperBoundT,
  type ResolvedViewport,
} from './oscilloscope_viewport';
import { tooltipManager } from './tooltip';

export {
  appendSegmentTickSamples,
  bindScopeResizer,
  combineScopeSegments,
  createScopeSegment,
  formatMsPerDiv,
  normalizeSegmentTraces,
  pruneScopeSegments,
  resetScopeSegment,
  splitScopeSegment,
} from './oscilloscope_model';

const canvasHits = new WeakMap<HTMLCanvasElement, ScopeCanvasTagHit[]>();
const metricsCache = new WeakMap<
  ScopeSegment,
  { atMs: number; msDiv: number; rawLen: number; buckLen: number; frozen: boolean; followLive: boolean; viewEnd: number; m: ScopeMetrics }
>();

const METRIC_CHIPS: Array<{ key: string; tip: string }> = [
  { key: 'vRms', tip: 'Etkin Gerilim (Vrms) — AC/DC RMS gerilim değeri' },
  { key: 'vAvg', tip: 'Ortalama Gerilim (Vavg) — Doğrultucu ve PWM ortalama değeri' },
  { key: 'vPp', tip: 'Tepeden Tepeye Gerilim (Vpp = Vmax − Vmin)' },
  { key: 'iRms', tip: 'Etkin Akım (Irms) — RMS akım değeri' },
  { key: 'iAvg', tip: 'Ortalama Akım (Iavg) — Periyot boyunca ortalama akım' },
  { key: 'pAvg', tip: 'Ortalama Güç (Pavg) — p(t) = v(t)·i(t) ortalama güç' },
  { key: 'freq', tip: 'Ölçülen Sinyal Frekansı (Hz) veya DC' },
  { key: 'duty', tip: 'Görev Döngüsü (Duty Cycle %) — Yüksek kalma yüzdesi' },
  { key: 'phase', tip: 'Faz Açısı (Phase °) — Gerilim ve akım arasındaki faz farkı' },
  { key: 'msDiv', tip: 'Yatay Zaman Ölçeği (ms/div) — Ctrl+Tekerlek ile imlece yakınlaştır' },
  { key: 'paused', tip: 'Segment dalga kaydı duraklatıldı' },
];

export interface SegmentCardCallbacks {
  selected: boolean;
  signal: AbortSignal;
  onSelect: () => void;
  onClose: () => void;
  onDock?: () => void;
  onReturnLive: () => void;
  onToggleTrace: () => void;
  onWheelZoom: (dir: -1 | 1, fine: boolean, cursorRatio: number) => void;
  onPan: (deltaX: number, plotWidth: number) => void;
  onHover: (ratio: number) => void;
  onHoverLeave: () => void;
  onContextMenu: (cx: number, cy: number) => void;
}

export function buildScopeSegmentCard(seg: ScopeSegment, cb: SegmentCardCallbacks): HTMLElement {
  normalizeSegmentTraces(seg);
  const multi = seg.traces.length > 1;
  const p = seg.traces[0];
  const titleText = seg.customLabel?.trim() || seg.label;
  const card = document.createElement('div');
  card.className = `scope-segment ${cb.selected ? 'selected' : ''}`;
  card.dataset.segId = seg.id;

  const chipsHtml = METRIC_CHIPS.map(
    (c) => `<span class="scope-metric-chip ${c.key === 'paused' ? 'paused' : ''}" data-m="${c.key}" data-tooltip="${c.tip}" hidden></span>`
  ).join('');
  const singleBtns = !multi
    ? `<button type="button" class="scope-trace-toggle ${p.showV ? 'active' : ''}" data-ti="0" data-ch="v" style="--tc:${p.vColor}" data-tooltip="Gerilim V(t) Kanalını Aç/Kapa">V</button>
       <button type="button" class="scope-trace-toggle ${p.showI ? 'active' : ''}" data-ti="0" data-ch="i" style="--tc:${p.iColor}" data-tooltip="Akım I(t) Kanalını Aç/Kapa">I</button>
       <button type="button" class="scope-trace-toggle ${p.showP ? 'active' : ''}" data-ti="0" data-ch="p" style="--tc:${p.pColor}" data-tooltip="Anlık Güç P(t) = v(t)·i(t) Kanalını Aç/Kapa">P</button>`
    : '';
  const combineBar = multi
    ? `<div class="scope-combine-bar">${seg.traces
        .map(
          (tr, idx) => `<span class="scope-combine-item"><span class="scope-dot" style="background:${tr.vColor}"></span><span class="scope-combine-lbl">${escHtml(tr.label)}</span>` +
            `<button type="button" class="scope-trace-toggle ${tr.showV ? 'active' : ''}" data-ti="${idx}" data-ch="v" style="--tc:${tr.vColor}" data-tooltip="${escHtml(tr.label)} Gerilim V(t)">V</button>` +
            `<button type="button" class="scope-trace-toggle ${tr.showI ? 'active' : ''}" data-ti="${idx}" data-ch="i" style="--tc:${tr.iColor}" data-tooltip="${escHtml(tr.label)} Akım I(t)">I</button>` +
            `<button type="button" class="scope-trace-toggle ${tr.showP ? 'active' : ''}" data-ti="${idx}" data-ch="p" style="--tc:${tr.pColor}" data-tooltip="${escHtml(tr.label)} Güç P(t)">P</button></span>`
        )
        .join('')}</div>`
    : '';

  card.innerHTML = `
    <div class="scope-seg-header">
      <div class="scope-seg-title">
        <span class="scope-drag-handle" data-tooltip="Sürükle: Konumlandır (Üst/Alt/Sol/Sağ) • Tuvale Bırak: Yüzen Pencere (Undock)">⋮⋮</span>
        <span class="scope-dot" style="background:${p.vColor}"></span>
        <span class="scope-seg-name" data-tooltip="${escHtml(titleText)}">${escHtml(titleText)}</span>
        ${singleBtns}
      </div>
      <div class="scope-seg-meta">
        <div class="scope-seg-readout">${chipsHtml}</div>
        <button type="button" class="scope-seg-action scope-seg-live" data-tooltip="Canlı akışa dön (en güncel zamana atla)" ${seg.followLive === false ? '' : 'hidden'}>⏭ Canlı</button>
        ${seg.undocked ? '<button type="button" class="scope-seg-action scope-seg-dock" data-tooltip="Alt Osiloskop Paneline Sabitle (Dock)">⬇ Sabitle</button>' : ''}
        <button type="button" class="scope-seg-close" data-tooltip="Segmenti Kapat">×</button>
      </div>
    </div>
    ${combineBar}
    <canvas class="scope-seg-canvas"></canvas>
  `;

  card.querySelectorAll<HTMLButtonElement>('.scope-trace-toggle').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tr = seg.traces[Number(btn.dataset.ti || '0')];
      if (!tr) return;
      const ch = btn.dataset.ch;
      if (ch === 'v') { tr.showV = !tr.showV; if (tr === seg.traces[0]) seg.showV = tr.showV; }
      else if (ch === 'i') { tr.showI = !tr.showI; if (tr === seg.traces[0]) seg.showI = tr.showI; }
      else { tr.showP = !tr.showP; if (tr === seg.traces[0]) seg.showP = tr.showP; }
      btn.classList.toggle('active', ch === 'v' ? tr.showV : ch === 'i' ? tr.showI : tr.showP);
      cb.onToggleTrace();
    });
  });

  const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
  card.addEventListener('wheel', (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    const rect = canvas?.getBoundingClientRect();
    const ratio = rect && rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0.5;
    cb.onWheelZoom(e.deltaY < 0 ? -1 : 1, e.shiftKey, ratio);
  }, { passive: false });
  card.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.scope-seg-close, .scope-seg-dock, .scope-seg-live, .scope-trace-toggle, .scope-drag-handle')) return;
    cb.onSelect();
  });
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation(); cb.onSelect(); cb.onContextMenu(e.clientX, e.clientY);
  });
  card.querySelector('.scope-seg-live')?.addEventListener('click', (e) => { e.stopPropagation(); cb.onReturnLive(); });
  card.querySelector('.scope-seg-dock')?.addEventListener('click', (e) => { e.stopPropagation(); cb.onDock?.(); });
  card.querySelector('.scope-seg-close')?.addEventListener('click', (e) => { e.stopPropagation(); cb.onClose(); });

  let panning = false;
  if (canvas) {
    bindScopeCanvasPan(canvas, cb.signal, () => seg.frozen, cb.onPan, (pState) => {
      panning = pState;
      if (pState) tooltipManager.hideManual();
    });
    canvas.addEventListener('mousemove', (e) => {
      if (panning) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
      cb.onHover(Math.max(0, Math.min(1, lx / rect.width)));
      const hit = (canvasHits.get(canvas) || []).find((h) => lx >= h.x && lx <= h.x + h.w && ly >= h.y && ly <= h.y + h.h);
      if (hit) tooltipManager.showManual(rect.left + hit.x + hit.w / 2, rect.top + (hit.edge === 'top' ? hit.y : hit.y + hit.h), hit.tooltip, hit.edge === 'top' ? 'above' : 'below');
      else tooltipManager.hideManual();
    });
    canvas.addEventListener('mouseleave', () => { tooltipManager.hideManual(); cb.onHoverLeave(); });
  }
  return card;
}

export function drawScopeSegmentCard(
  card: HTMLElement,
  seg: ScopeSegment,
  panelTriggerMode: ScopeTriggerMode,
  hoverRatio: number | null = null
): void {
  normalizeSegmentTraces(seg);
  const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  const m = getCachedMetrics(seg, vp);
  const p = seg.traces[0];
  const info = seg.info ?? DEFAULT_SCOPE_INFO;
  const anyP = seg.traces.some((t) => t.showP);

  const liveBtn = card.querySelector('.scope-seg-live') as HTMLButtonElement | null;
  if (liveBtn) liveBtn.hidden = seg.followLive !== false;

  const vals: Record<string, string | null> = {
    vRms: p.showV && info.vRms ? `Vrms ${formatScopeVolt(m.vRms)}` : null,
    vAvg: p.showV && info.vAvg ? `Vavg ${formatScopeVolt(m.vAvg)}` : null,
    vPp: p.showV && info.vPp ? `Vpp ${formatScopeVolt(m.vPp)}` : null,
    iRms: p.showI && info.iRms ? `Irms ${formatScopeAmp(m.iRms)}` : null,
    iAvg: p.showI && info.iAvg ? `Iavg ${formatScopeAmp(m.iAvg)}` : null,
    pAvg: (anyP || info.pAvg) && anyP ? `Pavg ${formatScopePower(m.pAvg)}` : null,
    freq: info.freq ? formatScopeFreq(m.freqHz) : null,
    duty: info.duty && m.dutyCyclePct !== null ? `Duty ${formatScopeDuty(m.dutyCyclePct)}` : null,
    phase: info.phase && m.phaseDeg !== null ? `φ ${formatScopePhase(m.phaseDeg)}` : null,
    msDiv: `${formatMsPerDiv(seg.msPerDiv)}ms/div`,
    paused: seg.frozen ? 'DURAKLATILDI' : null,
  };
  card.querySelectorAll<HTMLElement>('.scope-metric-chip').forEach((chip) => {
    const txt = vals[chip.dataset.m || ''] ?? null;
    chip.hidden = txt === null;
    if (txt !== null && chip.textContent !== txt) chip.textContent = txt;
  });

  canvasHits.set(canvas, drawScopeSegmentWaveform(canvas, seg, panelTriggerMode, hoverRatio, m, vp));
}

function getCachedMetrics(seg: ScopeSegment, vp: ResolvedViewport): ScopeMetrics {
  const p = seg.traces[0];
  const buckLen = p.buckets?.length ?? 0;
  const rawLen = p.samples.length;
  const followLive = seg.followLive !== false;
  const now = performance.now();
  const cached = metricsCache.get(seg);
  if (
    cached &&
    cached.msDiv === seg.msPerDiv &&
    cached.rawLen === rawLen &&
    cached.buckLen === buckLen &&
    cached.frozen === seg.frozen &&
    cached.followLive === followLive &&
    Math.abs(cached.viewEnd - vp.viewEnd) < 1e-9 &&
    (seg.frozen || !followLive || now - cached.atMs < 90)
  ) {
    return cached.m;
  }

  const rawTail = rawLen > 2400 ? p.samples.slice(-2400) : p.samples;
  const highResFirst = p.samples.length > 0 ? p.samples[0].t : Infinity;
  const useBuckets = Boolean(p.buckets && p.buckets.length >= 2 && vp.viewStart < highResFirst - 1e-9);

  let m: ScopeMetrics;
  if (useBuckets && p.buckets) {
    const i0 = lowerBoundT(p.samples, Math.max(vp.viewStart, highResFirst));
    const i1 = upperBoundT(p.samples, vp.viewEnd);
    const rawWin = vp.viewEnd >= highResFirst && i1 >= i0 ? p.samples.slice(Math.max(i0, i1 - 2499), i1 + 1) : rawTail;
    const base = computeScopeMetrics(rawWin.length > 0 ? rawWin : rawTail, rawTail);
    m = mergeBucketExtremes(base, p.buckets, lowerBoundT(p.buckets, vp.viewStart), upperBoundT(p.buckets, vp.viewEnd));
  } else {
    const i0 = lowerBoundT(p.samples, vp.viewStart);
    const i1 = upperBoundT(p.samples, vp.viewEnd);
    const span = i1 >= i0 ? p.samples.slice(Math.max(i0, i1 - 2499), i1 + 1) : rawTail;
    m = computeScopeMetrics(span.length > 0 ? span : rawTail, rawTail);
  }
  metricsCache.set(seg, {
    atMs: now, msDiv: seg.msPerDiv, rawLen, buckLen, frozen: seg.frozen, followLive, viewEnd: vp.viewEnd, m,
  });
  return m;
}

function mergeBucketExtremes(base: ScopeMetrics, buckets: ScopeBucket[], b0: number, b1: number): ScopeMetrics {
  if (b1 < b0 || buckets.length === 0) return base;
  let vMin = buckets[b0].vMin, vMax = buckets[b0].vMax;
  let iMin = buckets[b0].iMin, iMax = buckets[b0].iMax;
  let sV = 0, sI = 0, sP = 0, cnt = 0;
  for (let k = b0; k <= b1; k++) {
    const b = buckets[k];
    if (b.vMin < vMin) vMin = b.vMin;
    if (b.vMax > vMax) vMax = b.vMax;
    if (b.iMin < iMin) iMin = b.iMin;
    if (b.iMax > iMax) iMax = b.iMax;
    sV += b.vAvg * b.count;
    sI += b.iAvg * b.count;
    sP += b.pAvg * b.count;
    cnt += b.count;
  }
  return {
    ...base,
    vMin: cleanZero(vMin), vMax: cleanZero(vMax), vPp: cleanZero(vMax - vMin),
    iMin: cleanZero(iMin), iMax: cleanZero(iMax),
    vAvg: cnt > 0 ? cleanZero(sV / cnt) : base.vAvg,
    iAvg: cnt > 0 ? cleanZero(sI / cnt) : base.iAvg,
    pAvg: cnt > 0 ? cleanZero(sP / cnt) : base.pAvg,
  };
}
