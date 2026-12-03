import { drawComponentSymbol } from './symbols';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';
import { constrainOrthogonal, findJunctionDots } from './wire_geometry';

const NET_COLORS: Record<string, string> = {
  SHORT: '#ef4444',
  L1: '#A0522D',
  L2: '#2C2F36',
  L3: '#9E9E9E',
  N: '#2196F3',
  PE: '#FFD600',
  NONE: '#cbd5e1',
};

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
    window.addEventListener('resize', this.onWindowResize);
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
    window.removeEventListener('resize', this.onWindowResize);
  }

  getSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  private onWindowResize = (): void => {
    this.resize();
  };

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
    this.drawJunctions(ctx);
    this.drawActiveWire(ctx);
    this.drawComponents(ctx);
    this.drawMarquee(ctx);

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

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(endX, 0);
    ctx.moveTo(0, startY);
    ctx.lineTo(0, endY);
    ctx.stroke();
  }

  private drawWires(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const wire of this.state.project.wires) {
      const selected = this.state.selectedWireIds.has(wire.id);
      const netType = this.state.latestTick.wireTypes?.[wire.id] || 'NONE';

      if (selected) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(wire.x1, wire.y1);
        ctx.lineTo(wire.x2, wire.y2);
        ctx.stroke();
      }

      if (netType === 'L2') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(wire.x1, wire.y1);
        ctx.lineTo(wire.x2, wire.y2);
        ctx.stroke();
      }

      ctx.strokeStyle = NET_COLORS[netType] || NET_COLORS.NONE;
      ctx.lineWidth = netType === 'SHORT' ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(wire.x1, wire.y1);
      ctx.lineTo(wire.x2, wire.y2);
      ctx.stroke();

      if (netType === 'PE') {
        ctx.save();
        ctx.strokeStyle = '#00C853';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(wire.x1, wire.y1);
        ctx.lineTo(wire.x2, wire.y2);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawJunctions(ctx: CanvasRenderingContext2D): void {
    const pinPoints = this.state.project.components.flatMap((c) =>
      c.pins.map((p) => this.state.getPinWorldPos(c, p))
    );
    const dots = findJunctionDots(this.state.project.wires, pinPoints);
    for (const dot of dots) {
      const netType = this.state.latestTick.wireTypes?.[dot.wireId] || 'NONE';
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = netType === 'L2' ? '#cbd5e1' : NET_COLORS[netType] || '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawActiveWire(ctx: CanvasRenderingContext2D): void {
    if (!this.state.wireStart) return;
    const snapped = this.viewport.snapPoint(
      this.state.mouseWorld.x,
      this.state.mouseWorld.y
    );
    const target = constrainOrthogonal(this.state.wireStart, snapped);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(this.state.wireStart.x, this.state.wireStart.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawComponents(ctx: CanvasRenderingContext2D): void {
    for (const comp of this.state.project.components) {
      const selected = this.state.selectedComponentIds.has(comp.id);
      const active =
        Boolean(this.state.latestTick.componentStates?.[comp.id]) ||
        this.state.pressedComponentId === comp.id;
      const rotDir = (this.state.latestTick.motorDirections?.[comp.id] ?? 0) as -1 | 0 | 1;
      const elapsed = this.state.latestTick.timerProgress?.[comp.id] ?? 0;

      if (selected) {
        const h = comp.type === 'src_3ph' ? 72 : 60;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(comp.x - 46, comp.y - h / 2, 92, h);
        ctx.restore();
      }

      drawComponentSymbol(
        ctx,
        comp,
        selected,
        this.state.symbolStandard,
        active,
        rotDir,
        elapsed
      );

      for (const pin of comp.pins) {
        const pos = this.state.getPinWorldPos(comp, pin);
        const hovered =
          this.state.hoveredPin?.component.id === comp.id &&
          this.state.hoveredPin?.pin.id === pin.id;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, hovered ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = hovered ? '#38bdf8' : '#f59e0b';
        ctx.fill();
      }
    }
  }

  private drawMarquee(ctx: CanvasRenderingContext2D): void {
    const r = this.state.marqueeRect;
    if (!r) return;
    const x = Math.min(r.x1, r.x2);
    const y = Math.min(r.y1, r.y2);
    const w = Math.abs(r.x2 - r.x1);
    const h = Math.abs(r.y2 - r.y1);
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2 / this.viewport.zoom;
    ctx.setLineDash([5 / this.viewport.zoom, 4 / this.viewport.zoom]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  private drawHud(ctx: CanvasRenderingContext2D): void {
    const zoomPct = Math.round(this.viewport.zoom * 100);
    const snap = this.viewport.snapPoint(
      this.state.mouseWorld.x,
      this.state.mouseWorld.y
    );
    const modeLabel = this.state.tool === 'wire' ? 'KABLO' : 'SEÇİM';
    const text = `${modeLabel} | ${this.state.symbolStandard} | Zoom: ${zoomPct}% | X: ${snap.x} Y: ${snap.y}`;
    ctx.save();
    ctx.font = '12px Consolas, monospace';
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fillRect(this.width - w - 12, this.height - 32, w, 22);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(text, this.width - w - 4, this.height - 17);
    ctx.restore();
  }
}
