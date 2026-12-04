import { APP_NAME, APP_VERSION } from '../config/app_info';
import type { Component, Pin, Point, Project } from '../types/circuit';
import { getCompBounds } from './state_helpers';

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computeCircuitBounds(
  project: Project,
  getPinPos: (c: Component, p: Pin) => Point,
  fallbackTopLeft: Point,
  fallbackBotRight: Point,
  padding = 48
): WorldBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x1: number, y1: number, x2: number, y2: number) => {
    if (x1 < minX) minX = x1;
    if (y1 < minY) minY = y1;
    if (x2 > maxX) maxX = x2;
    if (y2 > maxY) maxY = y2;
  };

  for (const w of project.wires) {
    include(Math.min(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.x1, w.x2), Math.max(w.y1, w.y2));
  }

  for (const c of project.components) {
    const { halfW, halfH } = getCompBounds(c);
    const padX = c.type === 'text_note' ? 8 : 34;
    const padY = c.type === 'text_note' ? 8 : 32;
    include(c.x - halfW - padX, c.y - halfH - padY, c.x + halfW + padX, c.y + halfH + padY);
    for (const p of c.pins) {
      const pos = getPinPos(c, p);
      include(pos.x - 10, pos.y - 10, pos.x + 10, pos.y + 10);
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: fallbackTopLeft.x,
      minY: fallbackTopLeft.y,
      maxX: fallbackBotRight.x,
      maxY: fallbackBotRight.y,
    };
  }

  const outMinX = Math.floor(minX - padding);
  const outMinY = Math.floor(minY - padding);
  let outMaxX = Math.ceil(maxX + padding);
  // Reserve bottom band for the export watermark so it never overlaps circuit parts or labels.
  const outMaxY = Math.ceil(maxY + padding + 46);
  if (outMaxX - outMinX < 220) {
    outMaxX = outMinX + 220;
  }

  return {
    minX: outMinX,
    minY: outMinY,
    maxX: outMaxX,
    maxY: outMaxY,
  };
}

export function drawExportGrid(
  ctx: CanvasRenderingContext2D,
  bounds: WorldBounds,
  gridSize: number,
  scale: number,
  isLight: boolean
): void {
  const startX = Math.floor(bounds.minX / gridSize) * gridSize;
  const endX = Math.ceil(bounds.maxX / gridSize) * gridSize;
  const startY = Math.floor(bounds.minY / gridSize) * gridSize;
  const endY = Math.ceil(bounds.maxY / gridSize) * gridSize;

  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1 / scale;
  ctx.beginPath();
  for (let x = startX; x <= endX; x += gridSize) {
    ctx.moveTo(x, startY);
    ctx.lineTo(x, endY);
  }
  for (let y = startY; y <= endY; y += gridSize) {
    ctx.moveTo(startX, y);
    ctx.lineTo(endX, y);
  }
  ctx.stroke();
}

export function drawExportWatermark(
  ctx: CanvasRenderingContext2D,
  pixelW: number,
  pixelH: number,
  scale: number,
  isLight: boolean
): void {
  const padX = Math.round(14 * scale);
  const padBottom = Math.round(12 * scale);
  const titlePx = Math.max(16, Math.round(14 * scale));
  const verPx = Math.max(11, Math.round(9.5 * scale));
  const lineGap = Math.round(4 * scale);

  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';

  const rx = pixelW - padX;
  const verY = pixelH - padBottom;
  const titleY = verY - verPx - lineGap;

  ctx.font = `700 ${titlePx}px "Segoe UI", sans-serif`;
  ctx.fillText(APP_NAME, rx, titleY);

  ctx.font = `600 ${verPx}px Consolas, monospace`;
  ctx.fillText(APP_VERSION, rx, verY);
  ctx.restore();
}
