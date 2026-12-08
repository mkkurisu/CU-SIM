import {
  DEFAULT_SCOPE_INFO,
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
import { computeRingMetrics, type ScopeMetrics } from './oscilloscope_metrics';
import { METRIC_CHIPS, normalizeSegmentTraces } from './oscilloscope_model';
import { formatSecPerDiv, formatVoltPerDiv, nearestVoltPerDiv, VERTICAL_HALF_DIVS } from './oscilloscope_scales';
import { resolveSegmentViewport, type ResolvedViewport } from './oscilloscope_viewport';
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

interface SegmentDomRefs {
  canvas: HTMLCanvasElement | null;
  liveBtn: HTMLButtonElement | null;
  couplingBtn: HTMLButtonElement | null;
  autoBtn: HTMLButtonElement | null;
  chips: Map<string, HTMLElement>;
  lastChipText: Map<string, string | null>;
  lastLiveHidden: boolean | null;
  lastDomMs: number;
  lastKey: string;
}

const canvasHits = new WeakMap<HTMLCanvasElement, ScopeCanvasTagHit[]>();
const domRefsCache = new WeakMap<HTMLElement, SegmentDomRefs>();
const metricsCache = new WeakMap<
  ScopeSegment,
  { atMs: number; msDiv: number; ringLen: number; lastT: number; frozen: boolean; followLive: boolean; viewEnd: number; m: ScopeMetrics }
>();

function getDomRefs(card: HTMLElement): SegmentDomRefs {
  const existing = domRefsCache.get(card);
  if (existing) return existing;
  const chips = new Map<string, HTMLElement>();
  card.querySelectorAll<HTMLElement>('.scope-metric-chip').forEach((el) => {
    if (el.dataset.m) chips.set(el.dataset.m, el);
  });
  const refs: SegmentDomRefs = {
    canvas: card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null,
    liveBtn: card.querySelector('.scope-seg-live') as HTMLButtonElement | null,
    couplingBtn: card.querySelector('.scope-coupling-btn') as HTMLButtonElement | null,
    autoBtn: card.querySelector('.scope-auto-btn') as HTMLButtonElement | null,
    chips,
    lastChipText: new Map(),
    lastLiveHidden: null,
    lastDomMs: 0,
    lastKey: '',
  };
  domRefsCache.set(card, refs);
  return refs;
}

export interface SegmentCardCallbacks {
  selected: boolean;
  signal: AbortSignal;
  onSelect: () => void;
  onClose: () => void;
  onDock?: () => void;
  onReturnLive: () => void;
  onToggleTrace: () => void;
  onToggleCoupling: () => void;
  onResetAutoScale: () => void;
  onWheelZoom: (dir: -1 | 1, cursorRatio: number) => void;
  onWheelVoltZoom: (dir: -1 | 1) => void;
  onPan: (deltaX: number, deltaY: number, plotWidth: number, plotHeight: number) => void;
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
    (c) => `<span class="scope-metric-chip ${c.key === 'paused' ? 'paused' : c.key === 'ac' ? 'ac-tag' : ''}" data-m="${c.key}" data-tooltip="${c.tip}" hidden></span>`
  ).join('');
  const isXY = seg.plotMode === 'xy_vi' || seg.plotMode === 'xy_traces';
  const isAC = seg.coupling === 'ac';
  const isAuto = (seg.scaleMode ?? 'auto') === 'auto';
  const xyBadge = isXY ? `<span class="scope-xy-badge" data-tooltip="Curve Tracer X–Y Modu">X–Y</span>` : '';
  const modeBtns =
    `<button type="button" class="scope-seg-action scope-coupling-btn ${isAC ? 'is-ac' : ''}" data-tooltip="Kuplaj Modu (DC / AC Ripple)">${isAC ? 'AC' : 'DC'}</button>` +
    `<button type="button" class="scope-seg-action scope-auto-btn ${isAuto ? 'active' : ''}" data-tooltip="Otomatik Dikey Ölçek ve Konum Sıfırla (Auto)">Auto</button>`;
  const singleBtns = !multi
    ? `<button type="button" class="scope-trace-toggle ${p.showV ? 'active' : ''}" data-ti="0" data-ch="v" style="--tc:${p.vColor}" data-tooltip="Gerilim V(t) Kanalını Aç/Kapa">V</button>
       <button type="button" class="scope-trace-toggle ${p.showI ? 'active' : ''}" data-ti="0" data-ch="i" style="--tc:${p.iColor}" data-tooltip="Akım I(t) Kanalını Aç/Kapa">I</button>
       <button type="button" class="scope-trace-toggle ${p.showP ? 'active' : ''}" data-ti="0" data-ch="p" style="--tc:${p.pColor}" data-tooltip="Anlık Güç P(t) = v(t)·i(t) Kanalını Aç/Kapa">P</button>${modeBtns}${xyBadge}`
    : `${modeBtns}${xyBadge}`;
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

  card.querySelector('.scope-coupling-btn')?.addEventListener('click', (e) => { e.stopPropagation(); cb.onToggleCoupling(); });
  card.querySelector('.scope-auto-btn')?.addEventListener('click', (e) => { e.stopPropagation(); cb.onResetAutoScale(); });

  const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
  card.addEventListener('wheel', (e: WheelEvent) => {
    const hasCtrl = e.ctrlKey || e.metaKey;
    const hasShift = e.shiftKey;
    if ((hasCtrl && hasShift) || (!hasCtrl && !hasShift)) return;
    e.preventDefault(); e.stopPropagation();
    const dir: -1 | 1 = e.deltaY < 0 ? -1 : 1;
    if (hasCtrl) {
      const rect = canvas?.getBoundingClientRect();
      const ratio = rect && rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0.5;
      cb.onWheelZoom(dir, ratio);
    } else if (hasShift) {
      cb.onWheelVoltZoom(dir);
    }
  }, { passive: false });
  card.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.scope-seg-close, .scope-seg-dock, .scope-seg-live, .scope-trace-toggle, .scope-coupling-btn, .scope-auto-btn, .scope-drag-handle')) return;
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
    getDomRefs(card);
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
  hoverRatio: number | null = null,
  forceDom = false
): void {
  normalizeSegmentTraces(seg);
  const refs = getDomRefs(card);
  if (!refs.canvas) return;
  const vp = resolveSegmentViewport(seg, panelTriggerMode);
  const m = getCachedMetrics(seg, vp);
  const p = seg.traces[0];
  const info = seg.info ?? DEFAULT_SCOPE_INFO;
  const anyP = seg.traces.some((t) => t.showP);

  const isAC = seg.coupling === 'ac';
  const scaleMode = seg.scaleMode ?? 'auto';
  if (refs.couplingBtn) {
    const lbl = isAC ? 'AC' : 'DC';
    if (refs.couplingBtn.textContent !== lbl) refs.couplingBtn.textContent = lbl;
    refs.couplingBtn.classList.toggle('is-ac', isAC);
  }
  if (refs.autoBtn) refs.autoBtn.classList.toggle('active', scaleMode === 'auto');

  const liveHidden = seg.followLive !== false;
  if (refs.liveBtn && refs.lastLiveHidden !== liveHidden) {
    refs.liveBtn.hidden = liveHidden;
    refs.lastLiveHidden = liveHidden;
  }

  const vDivVal = scaleMode === 'manual' ? (seg.voltPerDiv ?? nearestVoltPerDiv((seg.manualMaxV ?? 12) / VERTICAL_HALF_DIVS)) : 0;
  const now = performance.now();
  const domKey = `${seg.msPerDiv}|${scaleMode}|${vDivVal}|${isAC}|${seg.frozen}|${liveHidden}|${p.showV}|${p.showI}|${anyP}`;
  if (forceDom || domKey !== refs.lastKey || now - refs.lastDomMs >= 110) {
    refs.lastDomMs = now;
    refs.lastKey = domKey;
    const vals: Record<string, string | null> = {
      ac: isAC ? 'AC' : null,
      vRms: p.showV && info.vRms ? `Vrms ${formatScopeVolt(m.vRms)}` : null,
      vAvg: p.showV && info.vAvg ? `Vavg ${formatScopeVolt(m.vAvg)}` : null,
      vPp: p.showV && info.vPp ? `Vpp ${formatScopeVolt(m.vPp)}` : null,
      iRms: p.showI && info.iRms ? `Irms ${formatScopeAmp(m.iRms)}` : null,
      iAvg: p.showI && info.iAvg ? `Iavg ${formatScopeAmp(m.iAvg)}` : null,
      pAvg: (anyP || info.pAvg) && anyP ? `Pavg ${formatScopePower(m.pAvg)}` : null,
      freq: info.freq ? formatScopeFreq(m.freqHz, m.isDc) : null,
      duty: info.duty && m.dutyCyclePct !== null ? `Duty ${formatScopeDuty(m.dutyCyclePct)}` : null,
      phase: info.phase && m.phaseDeg !== null ? `φ ${formatScopePhase(m.phaseDeg)}` : null,
      vDiv: scaleMode === 'manual' ? formatVoltPerDiv(vDivVal) : null,
      msDiv: formatSecPerDiv(seg.msPerDiv),
      paused: seg.frozen ? 'DURAKLATILDI' : null,
    };
    refs.chips.forEach((chip, key) => {
      const txt = vals[key] ?? null;
      const prev = refs.lastChipText.get(key);
      if (prev === txt) return;
      refs.lastChipText.set(key, txt);
      chip.hidden = txt === null;
      if (txt !== null && chip.textContent !== txt) chip.textContent = txt;
    });
  }

  canvasHits.set(refs.canvas, drawScopeSegmentWaveform(refs.canvas, seg, panelTriggerMode, hoverRatio, m, vp));
}

function getCachedMetrics(seg: ScopeSegment, vp: ResolvedViewport): ScopeMetrics {
  const ring = seg.traces[0].ring;
  const ringLen = ring.length;
  const lastT = ring.lastT() ?? -1;
  const followLive = seg.followLive !== false;
  const now = performance.now();
  const cached = metricsCache.get(seg);
  if (cached && cached.msDiv === seg.msPerDiv && cached.frozen === seg.frozen && cached.followLive === followLive) {
    if (!seg.frozen && followLive && now - cached.atMs < 110) return cached.m;
    if ((seg.frozen || !followLive) && cached.ringLen === ringLen && cached.lastT === lastT && Math.abs(cached.viewEnd - vp.viewEnd) < 1e-9) {
      return cached.m;
    }
  }
  const m = computeRingMetrics(ring, vp.viewStart, vp.viewEnd);
  metricsCache.set(seg, {
    atMs: now, msDiv: seg.msPerDiv, ringLen, lastT, frozen: seg.frozen, followLive, viewEnd: vp.viewEnd, m,
  });
  return m;
}
