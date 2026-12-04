import { APP_NAME, APP_VERSION } from '../config/app_info';
import type { Component, Pin, Point, Project } from '../types/circuit';
import { getCompBounds } from './state_helpers';
import { SvgRecordingContext } from './svg_context';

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

export type RenderWorldFn = (
  ctx: CanvasRenderingContext2D,
  isLight: boolean,
  timeMs: number,
  interactiveUi: boolean,
  exportBounds: WorldBounds | null,
  scale: number
) => void;

export function renderRasterExport(
  bounds: WorldBounds,
  isLight: boolean,
  format: 'png' | 'jpg',
  renderWorld: RenderWorldFn
): { dataUrl: string; width: number; height: number } {
  const worldW = Math.max(120, bounds.maxX - bounds.minX);
  const worldH = Math.max(120, bounds.maxY - bounds.minY);
  const scale = Math.max(1.5, Math.min(3, 4096 / Math.max(worldW, worldH)));
  const pixelW = Math.max(320, Math.round(worldW * scale));
  const pixelH = Math.max(240, Math.round(worldH * scale));

  const off = document.createElement('canvas');
  off.width = pixelW;
  off.height = pixelH;
  const offCtx = off.getContext('2d');
  if (!offCtx) throw new Error('Offscreen 2D context unavailable');
  offCtx.fillStyle = isLight ? '#f8fafc' : '#0b1120';
  offCtx.fillRect(0, 0, pixelW, pixelH);

  offCtx.save();
  offCtx.setTransform(scale, 0, 0, scale, -bounds.minX * scale, -bounds.minY * scale);
  renderWorld(offCtx, isLight, performance.now(), false, bounds, scale);
  offCtx.restore();
  drawExportWatermark(offCtx, pixelW, pixelH, scale, isLight);

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  return { dataUrl: off.toDataURL(mime, 0.96), width: pixelW, height: pixelH };
}

export function renderVectorSvgExport(
  bounds: WorldBounds,
  isLight: boolean,
  renderWorld: RenderWorldFn
): { dataUrl: string; width: number; height: number } {
  const worldW = Math.max(320, bounds.maxX - bounds.minX);
  const worldH = Math.max(240, bounds.maxY - bounds.minY);
  const svgCtx = new SvgRecordingContext(worldW, worldH);
  const ctx = svgCtx as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = isLight ? '#f8fafc' : '#0b1120';
  ctx.fillRect(0, 0, worldW, worldH);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, -bounds.minX, -bounds.minY);
  renderWorld(ctx, isLight, performance.now(), false, bounds, 1);
  ctx.restore();
  drawExportWatermark(ctx, worldW, worldH, 1, isLight);

  return { dataUrl: svgCtx.toSvgString(), width: Math.round(worldW), height: Math.round(worldH) };
}
