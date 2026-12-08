import {
  DEFAULT_SCOPE_INFO,
  type ScopeCanvasTagHit,
  type ScopeSegment,
  type ScopeTriggerMode,
} from '../types/scope';
import { drawScopeCrosshair, type CrosshairTraceData } from './oscilloscope_cursor';
import { formatScopeAmp, formatScopePower, formatScopeVolt } from './oscilloscope_format';
import { type ScopeMetrics } from './oscilloscope_metrics';
import { traceRingWaveform } from './oscilloscope_plot';
import {
  formatVoltPerDiv,
  nearestVoltPerDiv,
  VERTICAL_HALF_DIVS,
} from './oscilloscope_scales';
import { getSegmentTraceColors } from './oscilloscope_signal';
import { computeLeftBaselineX, resolveSegmentViewport, type ResolvedViewport } from './oscilloscope_viewport';
import { drawScopeXYWaveform } from './oscilloscope_xy';

export {
  assignCombinedTraceColors,
  getSegmentTraceColors,
  MS_PER_DIV_STEPS,
  sampleComponentForScope,
} from './oscilloscope_signal';

interface BgCacheEntry {
  w: number;
  h: number;
  dpr: number;
  isXY: boolean;
  canvas: OffscreenCanvas | HTMLCanvasElement;
}

const bgCache = new WeakMap<HTMLCanvasElement, BgCacheEntry>();

function getStaticBgCanvas(
  host: HTMLCanvasElement,
  w: number,
  h: number,
  dpr: number,
  isXY: boolean
): OffscreenCanvas | HTMLCanvasElement {
  const prev = bgCache.get(host);
  if (prev && prev.w === w && prev.h === h && prev.dpr === dpr && prev.isXY === isXY) {
    return prev.canvas;
  }
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  let off: OffscreenCanvas | HTMLCanvasElement;
  if (typeof OffscreenCanvas !== 'undefined') {
    off = new OffscreenCanvas(pw, ph);
  } else {
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    off = c;
  }
  const bCtx = off.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (bCtx) {
    bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bCtx.fillStyle = '#070c17';
    bCtx.fillRect(0, 0, w, h);
    if (isXY) drawXYAxes(bCtx, w, h);
    else drawGraticule(bCtx, w, h);
  }
  bgCache.set(host, { w, h, dpr, isXY, canvas: off });
  return off;
}

export function drawScopeSegmentWaveform(
  canvas: HTMLCanvasElement,
  seg: ScopeSegment,
  panelTriggerMode: ScopeTriggerMode = 'free',
  hoverRatio: number | null = null,
  metrics?: ScopeMetrics,
  resolvedVp?: ResolvedViewport
): ScopeCanvasTagHit[] {
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  let w = cw;
  let h = ch;
  if (w <= 0 || h <= 0) {
    const rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
  }
  w = Math.max(120, Math.floor(w));
  h = Math.max(44, Math.floor(h));
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const isXY = seg.plotMode === 'xy_vi' || seg.plotMode === 'xy_traces';
  const bg = getStaticBgCanvas(canvas, w, h, dpr, isXY);
  ctx.drawImage(bg, 0, 0, w, h);

  const traces = seg.traces?.length ? seg.traces : [];
  const vp = resolvedVp ?? resolveSegmentViewport(seg, panelTriggerMode);
  if (isXY) {
    return drawScopeXYWaveform(ctx, w, h, seg, vp, drawTag);
  }
  if (vp.tFirst === null || vp.tLatest === null || traces.every((t) => t.ring.length < 2)) {
    return [];
  }

  if (vp.triggered) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(1.5, 0); ctx.lineTo(1.5, h);
    ctx.stroke();
    ctx.restore();
  }

  const isAC = seg.coupling === 'ac';
  let visMaxV = 0.05, visMaxI = 1e-4, visMaxP = 1e-4;
  let anyV = false, anyI = false, anyP = false;
  const traceVAvgs: number[] = [];
  for (const tr of traces) {
    if (tr.showV) anyV = true;
    if (tr.showI) anyI = true;
    if (tr.showP) anyP = true;
    const r0 = tr.ring.lowerBound(vp.viewStart);
    const r1 = tr.ring.upperBound(vp.viewEnd);
    const st = r1 >= r0 ? tr.ring.computeWindowStats(r0, r1) : null;
    traceVAvgs.push(st?.vAvg ?? 0);
    if (st) {
      const vAmp = isAC
        ? Math.max(Math.abs(st.vMax - st.vAvg), Math.abs(st.vMin - st.vAvg))
        : Math.max(Math.abs(st.vMin), Math.abs(st.vMax));
      visMaxV = Math.max(visMaxV, vAmp);
      visMaxI = Math.max(visMaxI, Math.abs(st.iMin), Math.abs(st.iMax));
      visMaxP = Math.max(visMaxP, Math.abs(st.vMin * st.iMin), Math.abs(st.vMax * st.iMax), Math.abs(st.vMin * st.iMax), Math.abs(st.vMax * st.iMin));
    }
  }

  const scaleMode = seg.scaleMode ?? 'auto';
  seg.lastAutoScaleV = Math.max(0.05, visMaxV) * 1.15;
  let scaleV = visMaxV * 1.15, scaleI = visMaxI * 1.15, scaleP = visMaxP * 1.15;
  let manualVDiv = 0;
  let vOffset = 0;
  if (scaleMode === 'max') {
    seg.peakMaxV = Math.max(seg.peakMaxV ?? 0, visMaxV);
    seg.peakMaxI = Math.max(seg.peakMaxI ?? 0, visMaxI);
    seg.peakMaxP = Math.max(seg.peakMaxP ?? 0, visMaxP);
    scaleV = Math.max(0.05, seg.peakMaxV) * 1.15;
    scaleI = Math.max(1e-4, seg.peakMaxI) * 1.15;
    scaleP = Math.max(1e-4, seg.peakMaxP) * 1.15;
  } else if (scaleMode === 'manual') {
    manualVDiv = seg.voltPerDiv ?? nearestVoltPerDiv((seg.manualMaxV ?? 12) / VERTICAL_HALF_DIVS);
    scaleV = manualVDiv * VERTICAL_HALF_DIVS;
    vOffset = seg.vOffset ?? 0;
    scaleI = Math.max(1e-5, seg.manualMaxI ?? 0.05);
    scaleP = Math.max(1e-4, seg.manualMaxP ?? scaleV * scaleI);
  }

  const chTraces: CrosshairTraceData[] = [];
  const xBaselineEnd = computeLeftBaselineX(vp, w);
  if (xBaselineEnd > 0.5) {
    const baseColors = traces[0] ?? getSegmentTraceColors(seg);
    const bvCol = 'vColor' in baseColors ? baseColors.vColor : '#38bdf8';
    const biCol = 'iColor' in baseColors ? baseColors.iColor : '#f59e0b';
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.2;
    if (anyV) {
      ctx.strokeStyle = bvCol;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(xBaselineEnd, h / 2);
      ctx.stroke();
    }
    if (anyI) {
      ctx.strokeStyle = biCol;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(xBaselineEnd, h / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  const strokeCh = (color: string, lineWidth: number, dash: number[] | undefined, drawFn: () => void) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    drawFn();
    ctx.stroke();
    ctx.restore();
  };

  traces.forEach((tr, idx) => {
    const vShift = (isAC ? traceVAvgs[idx] : 0) - (scaleMode === 'manual' ? vOffset : 0);
    if (tr.showV) strokeCh(tr.vColor, 2.0, undefined, () => traceRingWaveform(ctx, tr.ring, vp.viewStart, vp.viewEnd, w, h, scaleV, 'v', vShift));
    if (tr.showI) strokeCh(tr.iColor, 1.6, [5, 3], () => traceRingWaveform(ctx, tr.ring, vp.viewStart, vp.viewEnd, w, h, scaleI, 'i'));
    if (tr.showP) strokeCh(tr.pColor, 1.5, [2, 2], () => traceRingWaveform(ctx, tr.ring, vp.viewStart, vp.viewEnd, w, h, scaleP, 'p'));
    chTraces.push({
      label: tr.label, ring: tr.ring,
      scaleV, scaleI, scaleP, showV: tr.showV, showI: tr.showI, showP: tr.showP,
      vColor: tr.vColor, iColor: tr.iColor, pColor: tr.pColor, vShift, isAC,
    });
  });

  const info = seg.info ?? DEFAULT_SCOPE_INFO;
  const tagHits: ScopeCanvasTagHit[] = [];
  const mainColors = traces[0] ?? getSegmentTraceColors(seg);
  const vCol = 'vColor' in mainColors ? mainColors.vColor : '#38bdf8';
  const iCol = 'iColor' in mainColors ? mainColors.iColor : '#f59e0b';
  const pCol = 'pColor' in mainColors ? mainColors.pColor : '#c084fc';

  if (anyV) {
    let topY = 12;
    if (info.scaleTags) {
      const offStr = scaleMode === 'manual' && Math.abs(vOffset) > 1e-4 ? ` ${vOffset >= 0 ? '+' : ''}${formatScopeVolt(vOffset)}` : '';
      const vTag = scaleMode === 'manual'
        ? `V ${formatVoltPerDiv(manualVDiv)}${isAC ? ' AC' : ''}${offStr}`
        : `V ±${formatScopeVolt(scaleV)}${isAC ? ' AC' : ''}`;
      drawTag(ctx, tagHits, vTag, 6, topY, vCol, 'left', 'top', 'Gerilim dikey eksen ölçeği (Shift+Tekerlek ile Volt/DIV değiştir)');
      topY += 13;
    }
    if (info.vMaxMin && metrics) {
      drawTag(ctx, tagHits, `Vmax ${formatScopeVolt(metrics.vMax)}`, 6, topY, vCol, 'left', 'top', 'Görünen penceredeki tepe maksimum gerilim (Vmax)');
      drawTag(ctx, tagHits, `Vmin ${formatScopeVolt(metrics.vMin)}`, 6, h - 6, vCol, 'left', 'bottom', 'Görünen penceredeki tepe minimum gerilim (Vmin)');
    }
  }
  if (anyI) {
    let topY = 12;
    if (info.scaleTags) {
      drawTag(ctx, tagHits, `I ┄ ±${formatScopeAmp(scaleI)}`, w - 6, topY, iCol, 'right', 'top', 'Akım dikey eksen ölçeği (kesikli çizgi, ±tepe değer)');
      topY += 13;
    }
    if ((info.vMaxMin || info.iMaxMin) && metrics) {
      drawTag(ctx, tagHits, `Imax ${formatScopeAmp(metrics.iMax)}`, w - 6, topY, iCol, 'right', 'top', 'Görünen penceredeki tepe maksimum akım (Imax)');
      drawTag(ctx, tagHits, `Imin ${formatScopeAmp(metrics.iMin)}`, w - 6, h - 6, iCol, 'right', 'bottom', 'Görünen penceredeki tepe minimum akım (Imin)');
    }
  }
  if (anyP && info.scaleTags) {
    drawTag(ctx, tagHits, `P ·· ±${formatScopePower(scaleP)}`, w / 2, 12, pCol, 'center', 'top', 'Anlık güç eksen ölçeği (p(t) = v(t) · i(t))');
  }
  if (hoverRatio !== null && chTraces.length > 0) {
    drawScopeCrosshair(ctx, w, h, chTraces, vp.viewStart, vp.span, hoverRatio);
  }
  return tagHits;
}

function drawGraticule(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 10; i++) { const x = (w / 10) * i; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let j = 1; j < 4; j++) { const y = (h / 4) * j; ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
}

function drawXYAxes(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
  ctx.stroke();
}

function drawTag(
  ctx: CanvasRenderingContext2D, hits: ScopeCanvasTagHit[], text: string,
  x: number, y: number, color: string, align: CanvasTextAlign, edge: 'top' | 'bottom', tooltip: string
): void {
  ctx.save(); ctx.font = '600 10px Consolas, monospace';
  const tw = ctx.measureText(text).width;
  const rx = align === 'right' ? x - tw - 4 : align === 'center' ? x - tw / 2 - 4 : x - 3;
  const ry = y - 10;
  ctx.fillStyle = 'rgba(7, 12, 23, 0.72)'; ctx.fillRect(rx, ry, tw + 7, 13);
  ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
  hits.push({ x: rx, y: ry, w: tw + 7, h: 13, tooltip, edge });
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
