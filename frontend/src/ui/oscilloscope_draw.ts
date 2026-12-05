import type { Component, ScopeSample, ScopeSegment, TickSnapshot } from '../types/circuit';
import { formatScopeAmp, formatScopeVolt } from './oscilloscope_metrics';

export const MS_PER_DIV_STEPS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];

export function getSegmentTraceColors(seg: ScopeSegment): { vColor: string; iColor: string } {
  const vColor = seg.color || '#38bdf8';
  const iColor = vColor.toLowerCase() === '#f59e0b' ? '#38bdf8' : '#f59e0b';
  return { vColor, iColor };
}

export function sampleComponentForScope(comp: Component, snap: TickSnapshot): { v: number; cur: number } {
  if (comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') {
    return {
      v: (snap.motorSpeeds?.[comp.id] ?? 0) * 100,
      cur: snap.motorCurrents?.[comp.id] ?? 0,
    };
  }
  if (comp.type === 'ammeter') return { v: 0, cur: snap.meterValues?.[comp.id] ?? 0 };
  if (comp.type === 'voltmeter') return { v: snap.meterValues?.[comp.id] ?? 0, cur: 0 };
  if (comp.type === 'thermal_relay') return { v: snap.thermalHeat?.[comp.id] ?? 0, cur: 0 };
  if (snap.componentVoltages && comp.id in snap.componentVoltages) {
    return {
      v: snap.componentVoltages[comp.id] ?? 0,
      cur: snap.componentCurrents?.[comp.id] ?? 0,
    };
  }
  return { v: snap.componentStates?.[comp.id] ? 1 : 0, cur: 0 };
}

export function getVisibleSlice(samples: ScopeSample[], winSec: number): { slice: ScopeSample[]; tStart: number; tEnd: number } {
  if (samples.length === 0) return { slice: [], tStart: 0, tEnd: winSec };
  const tEnd = samples[samples.length - 1].t;
  const tStart = Math.max(0, tEnd - winSec);
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < tStart) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0) lo--;
  return { slice: samples.slice(lo), tStart, tEnd: Math.max(tStart + winSec, tEnd) };
}

export function drawScopeSegmentWaveform(canvas: HTMLCanvasElement, seg: ScopeSegment): void {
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

  const winSec = Math.max(0.002, (seg.msPerDiv / 1000) * 10);
  const { slice, tStart } = getVisibleSlice(seg.samples, winSec);
  if (slice.length < 2) return;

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

  if (showI) {
    plotTrace(ctx, slice, stride, tStart, winSec, w, h, scaleI, iColor, (s) => s.i, 1.4);
    drawScaleTag(ctx, `±${formatScopeAmp(scaleI)}`, w - 6, 11, iColor, 'right');
  }
  if (showV) {
    plotTrace(ctx, slice, stride, tStart, winSec, w, h, scaleV, vColor, (s) => s.v, 1.8);
    drawScaleTag(ctx, `±${formatScopeVolt(scaleV)}`, 6, 11, vColor, 'left');
  }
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
  lineWidth: number
): void {
  const halfH = h / 2 - 5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  let started = false;
  for (let idx = 0; idx < slice.length; idx += stride) {
    const s = slice[idx];
    const x = Math.max(0, Math.min(w, ((s.t - tStart) / winSec) * w));
    const y = h / 2 - (pick(s) / maxAbs) * halfH;
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  }
  const last = slice[slice.length - 1];
  const lx = Math.max(0, Math.min(w, ((last.t - tStart) / winSec) * w));
  const ly = h / 2 - (pick(last) / maxAbs) * halfH;
  ctx.lineTo(lx, ly);
  ctx.stroke();
  ctx.restore();
}

function drawScaleTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign
): void {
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
