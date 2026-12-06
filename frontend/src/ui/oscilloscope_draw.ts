import type { Component, ScopeSample, ScopeSegment, TickSnapshot } from '../types/circuit';
import { drawScopeCrosshair } from './oscilloscope_cursor';
import { formatScopeAmp, formatScopeVolt } from './oscilloscope_metrics';

export const MS_PER_DIV_STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 300, 500];
export type ScopeTriggerMode = 'free' | 'trigger';

export interface ScopeWindowSlice {
  slice: ScopeSample[];
  tStart: number;
  tEnd: number;
  triggered: boolean;
}

export function getSegmentTraceColors(seg: ScopeSegment): { vColor: string; iColor: string } {
  const vColor = seg.color || '#38bdf8';
  const iColor = vColor.toLowerCase() === '#f59e0b' ? '#38bdf8' : '#f59e0b';
  return { vColor, iColor };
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

function lowerBoundTime(samples: ScopeSample[], targetT: number): number {
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < targetT) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 ? lo - 1 : 0;
}

export function getVisibleSlice(
  samples: ScopeSample[],
  winSec: number,
  triggerMode: ScopeTriggerMode = 'free'
): ScopeWindowSlice {
  if (samples.length === 0) return { slice: [], tStart: 0, tEnd: winSec, triggered: false };
  const latestT = samples[samples.length - 1].t;

  if (triggerMode === 'trigger' && samples.length >= 6) {
    const tTrig = findLatestRisingTrigger(samples, latestT, winSec);
    if (tTrig !== null) {
      const startIdx = lowerBoundTime(samples, tTrig);
      const tEnd = tTrig + winSec;
      const slice: ScopeSample[] = [];
      for (let k = startIdx; k < samples.length && samples[k].t <= tEnd + 1e-9; k++) {
        slice.push(samples[k]);
      }
      if (slice.length >= 2) return { slice, tStart: tTrig, tEnd, triggered: true };
    }
  }

  const tStart = latestT - winSec;
  return { slice: samples.slice(lowerBoundTime(samples, tStart)), tStart, tEnd: latestT, triggered: false };
}

function findLatestRisingTrigger(samples: ScopeSample[], latestT: number, winSec: number): number | null {
  const searchStart = latestT - Math.max(winSec * 3.5, 0.08);
  const idx0 = lowerBoundTime(samples, searchStart);
  let vMin = samples[idx0].v, vMax = samples[idx0].v;
  let iMin = samples[idx0].i, iMax = samples[idx0].i;
  for (let k = idx0 + 1; k < samples.length; k++) {
    const s = samples[k];
    if (s.v < vMin) vMin = s.v;
    if (s.v > vMax) vMax = s.v;
    if (s.i < iMin) iMin = s.i;
    if (s.i > iMax) iMax = s.i;
  }
  const useV = vMax - vMin >= 1e-4;
  const pp = useV ? vMax - vMin : iMax - iMin;
  if (pp < 1e-6) return null;
  const mid = 0.5 * (useV ? vMin + vMax : iMin + iMax);
  const hyst = 0.08 * pp;
  const pick = (s: ScopeSample) => (useV ? s.v : s.i);

  let armed = pick(samples[idx0]) < mid - hyst;
  let best: number | null = null;
  const maxTrigT = latestT - winSec;
  for (let k = idx0 + 1; k < samples.length; k++) {
    const y0 = pick(samples[k - 1]);
    const y1 = pick(samples[k]);
    if (y1 < mid - hyst) armed = true;
    if (armed && y0 < mid && y1 >= mid) {
      const denom = y1 - y0;
      const frac = denom > 1e-12 ? (mid - y0) / denom : 0.5;
      const tCross = samples[k - 1].t + frac * (samples[k].t - samples[k - 1].t);
      if (tCross <= maxTrigT) best = tCross;
      armed = false;
    }
  }
  return best;
}

export function drawScopeSegmentWaveform(
  canvas: HTMLCanvasElement,
  seg: ScopeSegment,
  triggerMode: ScopeTriggerMode = 'free',
  hoverRatio: number | null = null
): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.floor(rect.width));
  const h = Math.max(58, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#070c17';
  ctx.fillRect(0, 0, w, h);
  drawGraticule(ctx, w, h);

  const winSec = Math.max(0.0002, (seg.msPerDiv / 1000) * 10);
  const { slice, tStart, triggered } = getVisibleSlice(seg.samples, winSec, triggerMode);
  if (slice.length < 2) return;

  if (triggered) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(1.5, 0);
    ctx.lineTo(1.5, h);
    ctx.stroke();
    ctx.restore();
  }

  const showV = seg.showV !== false;
  const showI = seg.showI !== false;
  const { vColor, iColor } = getSegmentTraceColors(seg);
  const stride = Math.max(1, Math.floor(slice.length / (w * 2)));

  let maxV = 0.05;
  let maxI = 1e-4;
  for (const s of slice) {
    if (Math.abs(s.v) > maxV) maxV = Math.abs(s.v);
    if (Math.abs(s.i) > maxI) maxI = Math.abs(s.i);
  }
  const scaleV = maxV * 1.15;
  const scaleI = maxI * 1.15;

  if (showV) {
    plotTrace(ctx, slice, stride, tStart, winSec, w, h, scaleV, vColor, (s) => s.v, 2.0);
    drawScaleTag(ctx, `V ±${formatScopeVolt(scaleV)}`, 6, 11, vColor, 'left');
  }
  if (showI) {
    plotTrace(ctx, slice, stride, tStart, winSec, w, h, scaleI, iColor, (s) => s.i, 1.6, [5, 3]);
    drawScaleTag(ctx, `I ┄ ±${formatScopeAmp(scaleI)}`, w - 6, 11, iColor, 'right');
  }
  if (hoverRatio !== null) {
    drawScopeCrosshair(ctx, w, h, slice, tStart, winSec, scaleV, scaleI, showV, showI, vColor, iColor, hoverRatio);
  }
}

function drawGraticule(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 10; i++) {
    const x = (w / 10) * i;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let j = 1; j < 4; j++) {
    const y = (h / 4) * j;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
}

function plotTrace(
  ctx: CanvasRenderingContext2D,
  slice: ScopeSample[],
  stride: number,
  tStart: number,
  winSec: number,
  w: number,
  h: number,
  maxAbs: number,
  color: string,
  pick: (s: ScopeSample) => number,
  lineWidth: number,
  dash?: number[]
): void {
  const halfH = h / 2 - 5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  let started = false;
  for (let idx = 0; idx < slice.length; idx += stride) {
    const s = slice[idx];
    const x = Math.max(0, Math.min(w, ((s.t - tStart) / winSec) * w));
    const y = h / 2 - (pick(s) / maxAbs) * halfH;
    if (!started) { ctx.moveTo(x, y); started = true; }
    else ctx.lineTo(x, y);
  }
  const last = slice[slice.length - 1];
  ctx.lineTo(Math.max(0, Math.min(w, ((last.t - tStart) / winSec) * w)), h / 2 - (pick(last) / maxAbs) * halfH);
  ctx.stroke();
  ctx.restore();
}

function drawScaleTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign): void {
  ctx.save();
  ctx.font = '600 10px Consolas, monospace';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
