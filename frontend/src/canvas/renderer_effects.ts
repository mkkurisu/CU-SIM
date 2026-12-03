import type { Rect, Wire } from '../types/circuit';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  width: number,
  height: number,
  isLight: boolean
): void {
  const step = viewport.gridSize;
  const topLeft = viewport.screenToWorld(0, 0);
  const botRight = viewport.screenToWorld(width, height);
  const startX = Math.floor(topLeft.x / step) * step;
  const endX = Math.ceil(botRight.x / step) * step;
  const startY = Math.floor(topLeft.y / step) * step;
  const endY = Math.ceil(botRight.y / step) * step;

  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1 / viewport.zoom;
  ctx.beginPath();
  for (let x = startX; x <= endX; x += step) {
    ctx.moveTo(x, startY);
    ctx.lineTo(x, endY);
  }
  for (let y = startY; y <= endY; y += step) {
    ctx.moveTo(startX, y);
    ctx.lineTo(endX, y);
  }
  ctx.stroke();

  ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.25)' : 'rgba(56, 189, 248, 0.22)';
  ctx.beginPath();
  ctx.moveTo(startX, 0);
  ctx.lineTo(endX, 0);
  ctx.moveTo(0, startY);
  ctx.lineTo(0, endY);
  ctx.stroke();
}

export function drawCurrentDots(
  ctx: CanvasRenderingContext2D,
  wires: Wire[],
  activeWires: Record<string, number> | undefined,
  isLight: boolean,
  timeMs: number
): void {
  if (!activeWires) return;
  const spacing = 28;
  const offset = ((timeMs / 1000) * 48) % spacing;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = isLight ? '#0f172a' : 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 0.9;

  for (const w of wires) {
    const dir = activeWires[w.id];
    if (!dir) continue;
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    if (len < 6) continue;

    const ux = dx / len;
    const uy = dy / len;
    for (let d = offset; d < len; d += spacing) {
      const px = w.x1 + ux * d;
      const py = w.y1 + uy * d;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: Viewport,
  state: CanvasState,
  isLight: boolean
): void {
  const zoomPct = Math.round(viewport.zoom * 100);
  const snap = viewport.snapPoint(state.mouseWorld.x, state.mouseWorld.y);
  const modeLabel =
    state.latestTick.status === 'running'
      ? 'KİLİTLİ (ÇALIŞIYOR)'
      : state.tool === 'wire'
      ? 'KABLO'
      : state.tool === 'text'
      ? 'METİN'
      : 'SEÇİM';
  const text = `${modeLabel} | ${state.symbolStandard} | Zoom: ${zoomPct}% | X: ${snap.x} Y: ${snap.y}`;

  ctx.save();
  ctx.font = '12px Consolas, monospace';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(15, 23, 42, 0.84)';
  ctx.fillRect(width - w - 12, height - 32, w, 22);
  ctx.fillStyle = isLight ? '#334155' : '#94a3b8';
  ctx.fillText(text, width - w - 4, height - 17);
  ctx.restore();
}

export function drawMarqueeRect(
  ctx: CanvasRenderingContext2D,
  r: Rect | null,
  zoom: number
): void {
  if (!r) return;
  ctx.save();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);
  const x = Math.min(r.x1, r.x2);
  const y = Math.min(r.y1, r.y2);
  const w = Math.abs(r.x2 - r.x1);
  const h = Math.abs(r.y2 - r.y1);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}
