import { drawComponentSymbol } from './symbols';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private viewport: Viewport;
  private state: CanvasState;
  private rafId = 0;
  private resizeObserver: ResizeObserver;
  private width = 0;
  private height = 0;

  constructor(
    canvas: HTMLCanvasElement,
    viewport: Viewport,
    state: CanvasState
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.viewport = viewport;
    this.state = state;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) {
      this.resizeObserver.observe(canvas.parentElement);
    }
    this.resize();
  }

  start(): void {
    const loop = () => {
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
  }

  getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
    ctx.scale(this.viewport.zoom, this.viewport.zoom);

    this.drawGrid(ctx);
    this.drawWires(ctx);
    this.drawActiveWire(ctx);
    this.drawComponents(ctx);

    ctx.restore();
    this.drawHud(ctx);
  }

  private drawGrid(ctx: CanvasRenderingContext2D): void {
    const step = this.viewport.gridSize;
    const topLeft = this.viewport.screenToWorld(0, 0);
    const botRight = this.viewport.screenToWorld(this.width, this.height);

    const startX = Math.floor(topLeft.x / step) * step;
    const endX = Math.ceil(botRight.x / step) * step;
    const startY = Math.floor(topLeft.y / step) * step;
    const endY = Math.ceil(botRight.y / step) * step;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = 1 / this.viewport.zoom;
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

    // Origin axes
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(endX, 0);
    ctx.moveTo(0, startY);
    ctx.lineTo(0, endY);
    ctx.stroke();
  }

  private drawWires(ctx: CanvasRenderingContext2D): void {
    for (const wire of this.state.project.wires) {
      const pts = this.state.getWirePoints(wire);
      if (pts.length < 2) continue;
      const selected = wire.id === this.state.selectedWireId;

      ctx.strokeStyle = selected ? '#38bdf8' : '#22c55e';
      ctx.lineWidth = selected ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }
  }

  private drawActiveWire(ctx: CanvasRenderingContext2D): void {
    const from = this.state.wiringFrom;
    if (!from) return;
    const target = this.state.hoveredPin
      ? { x: this.state.hoveredPin.worldX, y: this.state.hoveredPin.worldY }
      : this.viewport.snapPoint(this.state.mouseWorld.x, this.state.mouseWorld.y);

    const midX = Math.round((from.worldX + target.x) / 2);
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(from.worldX, from.worldY);
    ctx.lineTo(midX, from.worldY);
    ctx.lineTo(midX, target.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawComponents(ctx: CanvasRenderingContext2D): void {
    for (const comp of this.state.project.components) {
      const selected = comp.id === this.state.selectedComponentId;
      if (selected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(comp.x - 46, comp.y - 30, 92, 60);
        ctx.restore();
      }

      drawComponentSymbol(ctx, comp, selected);

      for (const pin of comp.pins) {
        const pos = this.state.getPinWorldPos(comp, pin);
        const hovered =
          this.state.hoveredPin?.component.id === comp.id &&
          this.state.hoveredPin?.pin.id === pin.id;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, hovered ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = hovered ? '#38bdf8' : '#f59e0b';
        ctx.fill();
      }
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const zoomPct = Math.round(this.viewport.zoom * 100);
    const snap = this.viewport.snapPoint(
      this.state.mouseWorld.x,
      this.state.mouseWorld.y
    );
    const text = `Zoom: ${zoomPct}% | X: ${snap.x} Y: ${snap.y}`;
    ctx.save();
    ctx.font = '12px Consolas, monospace';
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(this.width - w - 12, this.height - 32, w, 22);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(text, this.width - w - 4, this.height - 17);
    ctx.restore();
  }
}
