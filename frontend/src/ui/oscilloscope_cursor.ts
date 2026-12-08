import type { ScopeRingLike } from '../types/scope';
import { formatScopeAmp, formatScopePower, formatScopeVolt } from './oscilloscope_format';

export interface CrosshairTraceData {
  label: string;
  ring: ScopeRingLike;
  scaleV: number;
  scaleI: number;
  scaleP: number;
  showV: boolean;
  showI: boolean;
  showP: boolean;
  vColor: string;
  iColor: string;
  pColor: string;
  vShift?: number;
  isAC?: boolean;
}

export function drawScopeCrosshair(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  traces: CrosshairTraceData[],
  tStart: number,
  winSec: number,
  hoverRatio: number
): void {
  const ratio = Math.max(0, Math.min(1, hoverRatio));
  const x = ratio * w;
  const tCursor = tStart + ratio * winSec;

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
  const lines: Array<{ txt: string; col: string }> = [{ txt: `t=${formatScopeTime(tCursor)}`, col: '#e2e8f0' }];
  const multi = traces.length > 1;

  for (const tr of traces) {
    const pt = tr.ring.sampleAtTime(tCursor);
    if (!pt) continue;
    const prefix = multi ? `${tr.label} ` : '';
    if (tr.showV) {
      drawDot(ctx, x, clampY(h / 2 - ((pt.v - (tr.vShift ?? 0)) / tr.scaleV) * halfH, h), tr.vColor);
      lines.push({ txt: `${prefix}V=${formatScopeVolt(pt.v)}${tr.isAC ? ' (AC)' : ''}`, col: tr.vColor });
    }
    if (tr.showI) {
      drawDot(ctx, x, clampY(h / 2 - (pt.i / tr.scaleI) * halfH, h), tr.iColor);
      lines.push({ txt: `${prefix}I=${formatScopeAmp(pt.i)}`, col: tr.iColor });
    }
    if (tr.showP) {
      const pVal = pt.v * pt.i;
      drawDot(ctx, x, clampY(h / 2 - (pVal / tr.scaleP) * halfH, h), tr.pColor);
      lines.push({ txt: `${prefix}P=${formatScopePower(pVal)}`, col: tr.pColor });
    }
  }

  ctx.font = '600 10px Consolas, monospace';
  const padX = 6, lineH = 12;
  const boxW = Math.max(...lines.map((l) => ctx.measureText(l.txt).width)) + padX * 2;
  const boxH = lines.length * lineH + 6;
  let bx = x > w - boxW - 14 ? Math.max(4, x - boxW - 8) : Math.min(w - boxW - 4, x + 8);
  if (x < 95 && bx < 92 && w > boxW + 104) bx = Math.max(94, x + 12);
  if (x > w - 95 && bx + boxW > w - 92 && w > boxW + 104) bx = Math.min(w - boxW - 94, x - boxW - 12);
  const by = h >= boxH + 46 ? Math.max(24, Math.min(h - boxH - 20, h * 0.25)) : Math.max(4, (h - boxH) / 2);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.textAlign = 'left';
  lines.forEach((l, idx) => { ctx.fillStyle = l.col; ctx.fillText(l.txt, bx + padX, by + 13 + idx * lineH); });
  ctx.restore();
}

function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3.1, 0, Math.PI * 2);
  ctx.fill();
}

function clampY(y: number, h: number): number {
  return Math.max(3, Math.min(h - 3, y));
}

function formatScopeTime(sec: number): string {
  const n = Math.abs(sec) < 1e-12 ? 0 : sec;
  if (Math.abs(n) < 1) return `${(n * 1000).toFixed(2)}ms`;
  return `${n.toFixed(3)}s`;
}
