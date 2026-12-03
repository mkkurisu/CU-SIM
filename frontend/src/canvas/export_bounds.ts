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
    // Extra label/value/gauge margin around components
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

  return {
    minX: Math.floor(minX - padding),
    minY: Math.floor(minY - padding),
    maxX: Math.ceil(maxX + padding),
    maxY: Math.ceil(maxY + padding),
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
