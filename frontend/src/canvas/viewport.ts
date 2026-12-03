import type { Point, ViewportState } from '../types/circuit';

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4.0;

export class Viewport {
  offsetX = 0;
  offsetY = 0;
  zoom = 1.0;
  gridSize = 20;

  loadState(state: ViewportState): void {
    this.offsetX = state.offsetX || 0;
    this.offsetY = state.offsetY || 0;
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, state.zoom || 1.0));
    this.gridSize = state.gridSize > 0 ? state.gridSize : 20;
  }

  toState(): ViewportState {
    return {
      offsetX: this.offsetX,
      offsetY: this.offsetY,
      zoom: this.zoom,
      gridSize: this.gridSize,
    };
  }

  screenToWorld(sx: number, sy: number): Point {
    return {
      x: (sx - this.offsetX) / this.zoom,
      y: (sy - this.offsetY) / this.zoom,
    };
  }

  worldToScreen(wx: number, wy: number): Point {
    return {
      x: wx * this.zoom + this.offsetX,
      y: wy * this.zoom + this.offsetY,
    };
  }

  snap(value: number): number {
    return Math.round(value / this.gridSize) * this.gridSize;
  }

  snapPoint(wx: number, wy: number): Point {
    return {
      x: this.snap(wx),
      y: this.snap(wy),
    };
  }

  zoomAt(screenX: number, screenY: number, factor: number): void {
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
    if (nextZoom === this.zoom) return;
    const worldBefore = this.screenToWorld(screenX, screenY);
    this.zoom = nextZoom;
    this.offsetX = screenX - worldBefore.x * this.zoom;
    this.offsetY = screenY - worldBefore.y * this.zoom;
  }

  panBy(dx: number, dy: number): void {
    this.offsetX += dx;
    this.offsetY += dy;
  }

  reset(width: number, height: number): void {
    this.zoom = 1.0;
    this.offsetX = Math.round(width / 2);
    this.offsetY = Math.round(height / 2);
  }
}
