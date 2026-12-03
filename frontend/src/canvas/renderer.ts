import { drawCurrentDots, drawGrid, drawHud, drawMarqueeRect } from './renderer_effects';
import { getCompBounds, type CanvasState } from './state';
import { drawComponentSymbol, type LinkedTimerInfo } from './symbols';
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
  private motorAngles = new Map<string, number>();
  private lastFrameMs = 0;

  constructor(canvas: HTMLCanvasElement, viewport: Viewport, state: CanvasState) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.canvas = canvas;
    this.ctx = ctx;
    this.viewport = viewport;
    this.state = state;

    this.resizeObserver = new ResizeObserver(() => this.resizeNow());
    if (canvas.parentElement) this.resizeObserver.observe(canvas.parentElement);
    window.addEventListener('resize', this.onWindowResize);
    this.resizeNow();
  }

  start(): void {
    const loop = (now: number) => {
      this.render(now);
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

  private onWindowResize = (): void => { this.resizeNow(); };

  resizeNow(): void {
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

  captureExportImage(format: 'png' | 'jpg'): { dataUrl: string; width: number; height: number } {
    const dpr = 2;
    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);
    const off = document.createElement('canvas');
    off.width = w * dpr;
    off.height = h * dpr;
    const offCtx = off.getContext('2d');
    if (!offCtx) throw new Error('Offscreen 2D context unavailable');
    const isLight = this.state.settings.theme === 'light';
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    offCtx.fillStyle = isLight ? '#f8fafc' : '#0b1120';
    offCtx.fillRect(0, 0, w, h);
    this.renderScene(offCtx, isLight, performance.now(), false);
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    return {
      dataUrl: off.toDataURL(mime, 0.95),
      width: off.width,
      height: off.height,
    };
  }

  private render(timeMs: number): void {
    const ctx = this.ctx;
    const isLight = this.state.settings.theme === 'light';
    ctx.clearRect(0, 0, this.width, this.height);
    this.renderScene(ctx, isLight, timeMs, true);
    drawHud(ctx, this.width, this.height, this.viewport, this.state, isLight);
  }

  private renderScene(
    ctx: CanvasRenderingContext2D,
    isLight: boolean,
    timeMs: number,
    interactiveUi: boolean
  ): void {
    ctx.save();
    ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
    ctx.scale(this.viewport.zoom, this.viewport.zoom);

    drawGrid(ctx, this.viewport, this.width, this.height, isLight);
    this.drawWires(ctx, isLight, interactiveUi);
    this.drawJunctions(ctx, isLight);

    if (this.state.settings.showCurrentFlow && this.state.latestTick.status === 'running') {
      drawCurrentDots(ctx, this.state.project.wires, this.state.latestTick.activeWires, isLight, timeMs);
    }

    if (interactiveUi) this.drawActiveWire(ctx);
    this.drawComponents(ctx, isLight, timeMs, interactiveUi);
    if (interactiveUi) drawMarqueeRect(ctx, this.state.marqueeRect, this.viewport.zoom);

    ctx.restore();
  }

  private strokeSeg(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private drawWires(ctx: CanvasRenderingContext2D, isLight: boolean, showSelection: boolean): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const idleCol = isLight ? '#475569' : NET_COLORS.NONE;
    for (const w of this.state.project.wires) {
      const netType = this.state.latestTick.wireTypes?.[w.id] || 'NONE';
      if (showSelection && this.state.selectedWireIds.has(w.id)) {
        this.strokeSeg(ctx, w.x1, w.y1, w.x2, w.y2, 'rgba(56, 189, 248, 0.45)', 7);
      }
      if (netType === 'L2' && !isLight) {
        this.strokeSeg(ctx, w.x1, w.y1, w.x2, w.y2, '#94a3b8', 4.5);
      }
      const col = netType === 'NONE' ? idleCol : NET_COLORS[netType] || idleCol;
      this.strokeSeg(ctx, w.x1, w.y1, w.x2, w.y2, col, netType === 'SHORT' ? 3.5 : 2.5);
      if (netType === 'PE') {
        ctx.save();
        ctx.setLineDash([8, 8]);
        this.strokeSeg(ctx, w.x1, w.y1, w.x2, w.y2, '#00C853', 2.5);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawJunctions(ctx: CanvasRenderingContext2D, isLight: boolean): void {
    const pinPoints = this.state.project.components.flatMap((c) => c.pins.map((p) => this.state.getPinWorldPos(c, p)));
    const dots = findJunctionDots(this.state.project.wires, pinPoints);
    for (const dot of dots) {
      const netType = this.state.latestTick.wireTypes?.[dot.wireId] || 'NONE';
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle =
        netType === 'L2'
          ? isLight ? '#1e293b' : '#cbd5e1'
          : netType === 'NONE'
          ? isLight ? '#475569' : '#e2e8f0'
          : NET_COLORS[netType] || '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = isLight ? '#ffffff' : '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawActiveWire(ctx: CanvasRenderingContext2D): void {
    if (!this.state.wireStart) return;
    const snapped = this.viewport.snapPoint(this.state.mouseWorld.x, this.state.mouseWorld.y);
    const target = constrainOrthogonal(this.state.wireStart, snapped);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([6, 4]);
    this.strokeSeg(ctx, this.state.wireStart.x, this.state.wireStart.y, target.x, target.y, '#38bdf8', 2.5);
    ctx.restore();
  }

  private findLinkedTimer(label: string, type: string): LinkedTimerInfo | null {
    if (
      type !== 'contact_no' &&
      type !== 'contact_nc' &&
      type !== 'contact_3no' &&
      type !== 'contact_3nc' &&
      type !== 'timer_contact_no' &&
      type !== 'timer_contact_nc'
    ) {
      return null;
    }
    const timer = this.state.project.components.find(
      (c) => (c.type === 'timer_coil' || c.type === 'timer_tof_coil') && c.label === label
    );
    if (!timer) return null;
    const raw = timer.props?.delaySec;
    const delaySec = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 3;
    const elapsed = this.state.latestTick.timerProgress?.[timer.id] ?? 0;
    return {
      kind: timer.type === 'timer_tof_coil' ? 'TOF' : 'TON',
      delaySec,
      remainingSec: Math.max(0, delaySec - elapsed),
    };
  }

  private isThermalContact(label: string, type: string): boolean {
    if (type !== 'contact_no' && type !== 'contact_nc' && type !== 'contact_3no' && type !== 'contact_3nc') {
      return false;
    }
    return this.state.project.components.some((c) => c.type === 'thermal_relay' && c.label === label);
  }

  private drawComponents(
    ctx: CanvasRenderingContext2D,
    isLight: boolean,
    timeMs: number,
    interactiveUi: boolean
  ): void {
    const dtSec = this.lastFrameMs > 0 ? Math.min(0.05, (timeMs - this.lastFrameMs) / 1000) : 0;
    this.lastFrameMs = timeMs;
    const isRunning = this.state.latestTick.status === 'running';
    const simActive = isRunning || this.state.latestTick.status === 'paused';

    for (const comp of this.state.project.components) {
      const selected = interactiveUi && this.state.selectedComponentIds.has(comp.id);
      const active =
        Boolean(this.state.latestTick.componentStates?.[comp.id]) ||
        this.state.pressedComponentId === comp.id;
      const rotationDir = (this.state.latestTick.motorDirections?.[comp.id] ?? 0) as -1 | 0 | 1;
      const speedRatio = this.state.latestTick.motorSpeeds?.[comp.id] ?? 0;
      const elapsed = this.state.latestTick.timerProgress?.[comp.id] ?? 0;
      const rawDelay = comp.props?.delaySec;
      const delay = typeof rawDelay === 'number' && Number.isFinite(rawDelay) && rawDelay > 0 ? rawDelay : 3;

      let orbitAngle = this.motorAngles.get(comp.id) ?? -Math.PI / 2;
      if (comp.type === 'motor_3ph' && isRunning && rotationDir !== 0) {
        orbitAngle += rotationDir * Math.max(0.15, speedRatio) * 5.2 * dtSec;
        this.motorAngles.set(comp.id, orbitAngle);
      }

      if (selected) {
        const { halfW, halfH } = getCompBounds(comp);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(comp.x - halfW - 2, comp.y - halfH - 2, halfW * 2 + 4, halfH * 2 + 4);
        ctx.restore();
      }

      drawComponentSymbol(ctx, comp, {
        selected,
        standard: this.state.symbolStandard,
        language: this.state.settings.language,
        linkedTimer: this.findLinkedTimer(comp.label, comp.type),
        isThermalContact: this.isThermalContact(comp.label, comp.type),
        extra: {
          active,
          rotationDir,
          orbitAngle,
          accentColor: this.state.settings.accent,
          timerRatio: elapsed / delay,
          timerRemainingSec: Math.max(0, delay - elapsed),
          simActive,
          thermalHeat: this.state.latestTick.thermalHeat?.[comp.id] ?? 0,
          tripped: Boolean(this.state.latestTick.trippedDevices?.[comp.id]),
          isLight,
        },
      });

      for (const pin of comp.pins) {
        const pos = this.state.getPinWorldPos(comp, pin);
        const hovered = this.state.hoveredPin?.component.id === comp.id && this.state.hoveredPin?.pin.id === pin.id;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, hovered ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = hovered ? '#38bdf8' : '#f59e0b';
        ctx.fill();
      }
    }
  }
}
