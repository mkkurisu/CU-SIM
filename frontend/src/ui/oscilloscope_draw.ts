import {
  DEFAULT_SCOPE_INFO,
  type ScopeBucket,
  type ScopeCanvasTagHit,
  type ScopeSample,
  type ScopeSegment,
  type ScopeTriggerMode,
} from '../types/scope';
import { drawScopeCrosshair, type CrosshairTraceData } from './oscilloscope_cursor';
import { formatScopeAmp, formatScopePower, formatScopeVolt } from './oscilloscope_format';
import { type ScopeMetrics } from './oscilloscope_metrics';
import {
  getSegmentTraceColors,
  getVisibleWindowBounds,
  lowerBoundT,
  upperBoundT,
} from './oscilloscope_signal';

export {
  assignCombinedTraceColors,
  getSegmentTraceColors,
  getVisibleSlice,
  MS_PER_DIV_STEPS,
  sampleComponentForScope,
} from './oscilloscope_signal';

interface TraceRange {
  useBuckets: boolean;
  s0: number;
  s1: number;
}

export function drawScopeSegmentWaveform(
  canvas: HTMLCanvasElement,
  seg: ScopeSegment,
  panelTriggerMode: ScopeTriggerMode = 'free',
  hoverRatio: number | null = null,
  metrics?: ScopeMetrics
): ScopeCanvasTagHit[] {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.floor(rect.width));
  const h = Math.max(44, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#070c17';
  ctx.fillRect(0, 0, w, h);
  drawGraticule(ctx, w, h);

  const traces = seg.traces?.length ? seg.traces : [];
  const effTrigger = seg.triggerMode ?? panelTriggerMode;
  const winSec = Math.max(0.0002, (seg.msPerDiv / 1000) * 10);
  const { tStart, tEnd, triggered } = getVisibleWindowBounds(traces[0], winSec, effTrigger);
  if (traces.every((t) => t.samples.length < 2 && (t.buckets?.length ?? 0) < 2)) return [];

  if (triggered) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(1.5, 0); ctx.lineTo(1.5, h);
    ctx.stroke();
    ctx.restore();
  }

  let visMaxV = 0.05, visMaxI = 1e-4, visMaxP = 1e-4;
  let anyV = false, anyI = false, anyP = false;
  const ranges: TraceRange[] = traces.map((tr) => {
    if (tr.showV) anyV = true;
    if (tr.showI) anyI = true;
    if (tr.showP) anyP = true;
    const b = tr.buckets ?? [];
    const useBuckets = b.length >= 2 && (tr.samples.length < 2 || tStart < tr.samples[0].t - 1e-6);
    if (useBuckets) {
      const s0 = lowerBoundT(b, tStart), s1 = upperBoundT(b, tEnd);
      for (let k = s0; k <= s1; k++) {
        const bk = b[k];
        visMaxV = Math.max(visMaxV, Math.abs(bk.vMin), Math.abs(bk.vMax));
        visMaxI = Math.max(visMaxI, Math.abs(bk.iMin), Math.abs(bk.iMax));
        visMaxP = Math.max(visMaxP, Math.abs(bk.pMin), Math.abs(bk.pMax));
      }
      return { useBuckets: true, s0, s1 };
    }
    const s0 = lowerBoundT(tr.samples, tStart), s1 = upperBoundT(tr.samples, tEnd);
    for (let k = s0; k <= s1; k++) {
      const s = tr.samples[k];
      if (Math.abs(s.v) > visMaxV) visMaxV = Math.abs(s.v);
      if (Math.abs(s.i) > visMaxI) visMaxI = Math.abs(s.i);
      const pa = Math.abs(s.v * s.i);
      if (pa > visMaxP) visMaxP = pa;
    }
    return { useBuckets: false, s0, s1 };
  });

  const scaleMode = seg.scaleMode ?? 'auto';
  let scaleV = visMaxV * 1.15, scaleI = visMaxI * 1.15, scaleP = visMaxP * 1.15;
  if (scaleMode === 'max') {
    seg.peakMaxV = Math.max(seg.peakMaxV ?? 0, visMaxV);
    seg.peakMaxI = Math.max(seg.peakMaxI ?? 0, visMaxI);
    seg.peakMaxP = Math.max(seg.peakMaxP ?? 0, visMaxP);
    scaleV = Math.max(0.05, seg.peakMaxV) * 1.15;
    scaleI = Math.max(1e-4, seg.peakMaxI) * 1.15;
    scaleP = Math.max(1e-4, seg.peakMaxP) * 1.15;
  } else if (scaleMode === 'manual') {
    scaleV = Math.max(0.01, seg.manualMaxV ?? 12);
    scaleI = Math.max(1e-5, seg.manualMaxI ?? 0.05);
    scaleP = Math.max(1e-4, seg.manualMaxP ?? scaleV * scaleI);
  }

  const chTraces: CrosshairTraceData[] = [];
  traces.forEach((tr, idx) => {
    const rg = ranges[idx];
    if (rg.s1 - rg.s0 < 1) return;
    if (rg.useBuckets && tr.buckets) {
      if (tr.showV) plotBucketsDecimated(ctx, tr.buckets, rg.s0, rg.s1, tStart, winSec, w, h, scaleV, tr.vColor, (b) => b.vMin, (b) => b.vMax, 2.0);
      if (tr.showI) plotBucketsDecimated(ctx, tr.buckets, rg.s0, rg.s1, tStart, winSec, w, h, scaleI, tr.iColor, (b) => b.iMin, (b) => b.iMax, 1.6, [5, 3]);
      if (tr.showP) plotBucketsDecimated(ctx, tr.buckets, rg.s0, rg.s1, tStart, winSec, w, h, scaleP, tr.pColor, (b) => b.pMin, (b) => b.pMax, 1.5, [2, 2]);
    } else {
      if (tr.showV) plotRawDecimated(ctx, tr.samples, rg.s0, rg.s1, tStart, winSec, w, h, scaleV, tr.vColor, (s) => s.v, 2.0);
      if (tr.showI) plotRawDecimated(ctx, tr.samples, rg.s0, rg.s1, tStart, winSec, w, h, scaleI, tr.iColor, (s) => s.i, 1.6, [5, 3]);
      if (tr.showP) plotRawDecimated(ctx, tr.samples, rg.s0, rg.s1, tStart, winSec, w, h, scaleP, tr.pColor, (s) => s.v * s.i, 1.5, [2, 2]);
    }
    chTraces.push({
      label: tr.label, samples: tr.samples, buckets: tr.buckets,
      scaleV, scaleI, scaleP, showV: tr.showV, showI: tr.showI, showP: tr.showP,
      vColor: tr.vColor, iColor: tr.iColor, pColor: tr.pColor,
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
      drawTag(ctx, tagHits, `V ±${formatScopeVolt(scaleV)}`, 6, topY, vCol, 'left', 'top', 'Gerilim dikey eksen ölçeği (±tepe değer)');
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
    drawScopeCrosshair(ctx, w, h, chTraces, tStart, winSec, hoverRatio);
  }
  return tagHits;
}

function drawGraticule(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 10; i++) { const x = (w / 10) * i; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let j = 1; j < 4; j++) { const y = (h / 4) * j; ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
}

function plotRawDecimated(
  ctx: CanvasRenderingContext2D, samples: ScopeSample[], s0: number, s1: number,
  tStart: number, winSec: number, w: number, h: number, maxAbs: number,
  color: string, pick: (s: ScopeSample) => number, lineWidth: number, dash?: number[]
): void {
  const halfH = h / 2 - 5;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  if (s1 - s0 + 1 <= w * 1.5) {
    for (let k = s0; k <= s1; k++) {
      const s = samples[k];
      const x = Math.max(0, Math.min(w, ((s.t - tStart) / winSec) * w));
      const y = h / 2 - (pick(s) / maxAbs) * halfH;
      if (k === s0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  } else {
    let curCol = -1, cFirst = 0, cMin = 0, cMax = 0, started = false;
    const flush = () => {
      if (curCol < 0) return;
      const x = curCol + 0.5;
      const aFirst = Math.abs(cFirst - cMin) <= Math.abs(cFirst - cMax) ? cMin : cMax;
      const bSecond = aFirst === cMin ? cMax : cMin;
      const y1 = h / 2 - (aFirst / maxAbs) * halfH;
      if (!started) { ctx.moveTo(x, y1); started = true; } else ctx.lineTo(x, y1);
      if (Math.abs(bSecond - aFirst) > 1e-12) ctx.lineTo(x, h / 2 - (bSecond / maxAbs) * halfH);
    };
    for (let k = s0; k <= s1; k++) {
      const s = samples[k], val = pick(s);
      const col = Math.max(0, Math.min(w - 1, Math.floor(((s.t - tStart) / winSec) * w)));
      if (col !== curCol) { flush(); curCol = col; cFirst = val; cMin = val; cMax = val; }
      else { if (val < cMin) cMin = val; if (val > cMax) cMax = val; }
    }
    flush();
  }
  ctx.stroke(); ctx.restore();
}

function plotBucketsDecimated(
  ctx: CanvasRenderingContext2D, buckets: ScopeBucket[], s0: number, s1: number,
  tStart: number, winSec: number, w: number, h: number, maxAbs: number,
  color: string, pickMin: (b: ScopeBucket) => number, pickMax: (b: ScopeBucket) => number,
  lineWidth: number, dash?: number[]
): void {
  const halfH = h / 2 - 5;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lineWidth;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  let curCol = -1, cMin = 0, cMax = 0, prevVal = 0, started = false;
  const flush = () => {
    if (curCol < 0) return;
    const x = curCol + 0.5;
    const aFirst = Math.abs(prevVal - cMin) <= Math.abs(prevVal - cMax) ? cMin : cMax;
    const bSecond = aFirst === cMin ? cMax : cMin;
    const y1 = h / 2 - (aFirst / maxAbs) * halfH;
    if (!started) { ctx.moveTo(x, y1); started = true; } else ctx.lineTo(x, y1);
    if (Math.abs(bSecond - aFirst) > 1e-12) ctx.lineTo(x, h / 2 - (bSecond / maxAbs) * halfH);
    prevVal = bSecond;
  };
  for (let k = s0; k <= s1; k++) {
    const bk = buckets[k], mn = pickMin(bk), mx = pickMax(bk);
    const col = Math.max(0, Math.min(w - 1, Math.floor(((bk.t - tStart) / winSec) * w)));
    if (col !== curCol) { flush(); curCol = col; cMin = mn; cMax = mx; }
    else { if (mn < cMin) cMin = mn; if (mx > cMax) cMax = mx; }
  }
  flush();
  ctx.stroke(); ctx.restore();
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
