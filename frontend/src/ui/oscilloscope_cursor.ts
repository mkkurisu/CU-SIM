import type { ScopeSample } from '../types/circuit';
import { formatScopeAmp, formatScopeVolt } from './oscilloscope_metrics';

export interface ScopeHoverState {
  frac: number;
  simTime: number;
}

export function sampleAtTime(slice: ScopeSample[], targetT: number): { v: number; i: number } | null {
  if (slice.length === 0) return null;
  if (targetT <= slice[0].t) return { v: slice[0].v, i: slice[0].i };
  const last = slice[slice.length - 1];
  if (targetT >= last.t) return { v: last.v, i: last.i };

  let lo = 0;
  let hi = slice.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (slice[mid].t <= targetT) lo = mid;
    else hi = mid;
  }
  const a = slice[lo];
  const b = slice[hi];
  const dt = b.t - a.t;
  const f = dt > 1e-12 ? (targetT - a.t) / dt : 0;
  return { v: a.v + f * (b.v - a.v), i: a.i + f * (b.i - a.i) };
}

export function drawScopeCrosshair(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  slice: ScopeSample[],
  tStart: number,
  winSec: number,
  scaleV: number,
  scaleI: number,
  showV: boolean,
  showI: boolean,
  vColor: string,
  iColor: string,
  hover: ScopeHoverState
): void {
  const inRange = hover.simTime >= tStart && hover.simTime <= tStart + winSec;
  const tCursor = inRange ? hover.simTime : tStart + hover.frac * winSec;
  const x = Math.max(0, Math.min(w, ((tCursor - tStart) / winSec) * w));
  const pt = sampleAtTime(slice, tCursor);

  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, h);
  ctx.stroke();
  ctx.setLineDash([]);

  const halfH = h / 2 - 5;
  if (pt) {
    if (showV) {
      const yV = h / 2 - (pt.v / scaleV) * halfH;
      ctx.fillStyle = vColor;
      ctx.beginPath();
      ctx.arc(x, yV, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (showI) {
      const yI = h / 2 - (pt.i / scaleI) * halfH;
      ctx.fillStyle = iColor;
      ctx.beginPath();
      ctx.arc(x, yI, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const lines: Array<{ txt: string; col: string }> = [
    { txt: `t=${formatScopeTime(tCursor)}`, col: '#e2e8f0' },
  ];
  if (pt && showV) lines.push({ txt: `V=${formatScopeVolt(pt.v)}`, col: vColor });
  if (pt && showI) lines.push({ txt: `I=${formatScopeAmp(pt.i)}`, col: iColor });

  ctx.font = '600 10px Consolas, monospace';
  const padX = 6;
  const lineH = 12;
  const boxW = Math.max(...lines.map((l) => ctx.measureText(l.txt).width)) + padX * 2;
  const boxH = lines.length * lineH + 6;
  const bx = x > w - boxW - 14 ? Math.max(4, x - boxW - 8) : Math.min(w - boxW - 4, x + 8);
  const by = Math.max(4, Math.min(h - boxH - 4, 14));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.textAlign = 'left';
  lines.forEach((l, idx) => {
    ctx.fillStyle = l.col;
    ctx.fillText(l.txt, bx + padX, by + 13 + idx * lineH);
  });
  ctx.restore();
}

function formatScopeTime(sec: number): string {
  if (Math.abs(sec) < 1) return `${(sec * 1000).toFixed(2)}ms`;
  return `${sec.toFixed(3)}s`;
}
