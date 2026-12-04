import type { Component, ScopeSegment, TickSnapshot } from '../types/circuit';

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
  return { v: snap.componentStates?.[comp.id] ? 1 : 0, cur: 0 };
}

export function drawScopeSegmentWaveform(canvas: HTMLCanvasElement, seg: ScopeSegment): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.floor(rect.width));
  const h = Math.max(54, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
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
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  if (seg.samples.length < 2) return;
  const winSec = Math.max(0.02, (seg.msPerDiv / 1000) * 10);
  const tEnd = seg.samples[seg.samples.length - 1].t;
  const tStart = Math.max(0, tEnd - winSec);
  const visible = seg.samples.filter((s) => s.t >= tStart);
  if (visible.length < 2) return;

  const useCur = visible.every((s) => s.v === 0) && visible.some((s) => s.i !== 0);
  const vals = visible.map((s) => (useCur ? s.i : s.v));
  const maxAbs = Math.max(1, ...vals.map((x) => Math.abs(x)));

  ctx.strokeStyle = seg.color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let idx = 0; idx < visible.length; idx++) {
    const x = ((visible[idx].t - tStart) / winSec) * w;
    const y = h - 8 - ((vals[idx] / maxAbs) * (h - 16));
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
