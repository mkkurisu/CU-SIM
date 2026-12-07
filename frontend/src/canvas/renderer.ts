import { CurrentFlowAnimator } from './current_flow';
import {
  computeCircuitBounds,
  drawExportGrid,
  renderRasterExport,
  renderVectorSvgExport,
  type WorldBounds,
} from './export_bounds';
import {
  drawActiveWire,
  drawGrid,
  drawHud,
  drawJunctions,
  drawMarqueeRect,
  drawWires,
} from './renderer_effects';
import { type CanvasState } from './state';
import { getCompBodyRect } from './state_helpers';
import { drawComponentSymbol, type LinkedTimerInfo } from './symbols';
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
  private motorAngles = new Map<string, number>();
  private lastMotorDirs = new Map<string, -1 | 1>();
  private lastFrameMs = 0;
  private visualSimTime = 0;
  private prevVisualSimTime = 0;
  private flowAnimator = new CurrentFlowAnimator();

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

  captureExportImage(format: 'png' | 'jpg' | 'svg'): { dataUrl: string; width: number; height: number } {
    const w = Math.max(1, this.width);
    const h = Math.max(1, this.height);
    const bounds = computeCircuitBounds(
      this.state.project,
      (c, p) => this.state.getPinWorldPos(c, p),
      this.viewport.screenToWorld(0, 0),
      this.viewport.screenToWorld(w, h)
    );
    const isLight = this.state.settings.theme === 'light';
    const drawFn = this.renderWorld.bind(this);
    if (format === 'svg') {
      return renderVectorSvgExport(bounds, isLight, drawFn);
    }
    return renderRasterExport(bounds, isLight, format, drawFn);
  }

  private render(timeMs: number): void {
    const ctx = this.ctx;
    const isLight = this.state.settings.theme === 'light';
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(this.viewport.offsetX, this.viewport.offsetY);
    ctx.scale(this.viewport.zoom, this.viewport.zoom);
    this.renderWorld(ctx, isLight, timeMs, true, null, this.viewport.zoom);
    ctx.restore();
    drawHud(ctx, this.width, this.height, this.viewport, this.state, isLight);
  }

  private renderWorld(
    ctx: CanvasRenderingContext2D,
    isLight: boolean,
    timeMs: number,
    interactiveUi: boolean,
    exportBounds: WorldBounds | null,
    scale: number
  ): void {
    const dtSec = interactiveUi && this.lastFrameMs > 0 ? Math.min(0.05, (timeMs - this.lastFrameMs) / 1000) : 0;
    if (interactiveUi) this.lastFrameMs = timeMs;
    const snap = this.state.latestTick;
    if (interactiveUi) {
      if (snap.status === 'idle' || snap.simTime < this.visualSimTime - 0.5) {
        this.visualSimTime = snap.simTime;
        this.prevVisualSimTime = snap.simTime;
      } else if (snap.status === 'running') {
        const spd = snap.speed || 1;
        this.visualSimTime += dtSec * spd;
        const maxDrift = 0.08 * spd;
        if (Math.abs(this.visualSimTime - snap.simTime) > maxDrift) {
          this.visualSimTime = snap.simTime;
        }
      } else {
        this.visualSimTime = snap.simTime;
      }
    }
    const simDelta = Math.max(0, this.visualSimTime - this.prevVisualSimTime);
    if (interactiveUi) this.prevVisualSimTime = this.visualSimTime;

    if (exportBounds) drawExportGrid(ctx, exportBounds, this.viewport.gridSize, scale, isLight);
    else drawGrid(ctx, this.viewport, this.width, this.height, isLight);

    this.drawComponents(ctx, isLight, timeMs, interactiveUi, simDelta);
    const extraDots = drawWires(ctx, this.state, isLight, interactiveUi);
    drawJunctions(ctx, this.state, isLight, interactiveUi, extraDots);

    const showFlow = this.state.settings.showCurrentFlow && (snap.status === 'running' || (snap.status === 'paused' && snap.tick > 0));
    if (showFlow) {
      this.flowAnimator.draw(ctx, this.state, isLight, this.visualSimTime, dtSec, timeMs / 1000, this.state.settings.accent);
    } else if (snap.status === 'idle') {
      this.flowAnimator.reset();
    }

    if (interactiveUi) {
      this.drawPinDots(ctx, isLight);
      drawActiveWire(ctx, this.state, this.viewport);
      drawMarqueeRect(ctx, this.state.marqueeRect, this.viewport.zoom);
    }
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
    interactiveUi: boolean,
    simDelta: number
  ): void {
    const status = this.state.latestTick.status;
    const simActive = status === 'running' || status === 'paused';
    if (status === 'idle') {
      this.lastMotorDirs.clear();
    }

    for (const comp of this.state.project.components) {
      const selected = interactiveUi && this.state.selectedComponentIds.has(comp.id);
      const active =
        Boolean(this.state.latestTick.componentStates?.[comp.id]) ||
        this.state.pressedComponentId === comp.id;
      const rotationDir = (this.state.latestTick.motorDirections?.[comp.id] ?? 0) as -1 | 0 | 1;
      const backendLastDir = (this.state.latestTick.motorLastDirections?.[comp.id] ?? 0) as -1 | 0 | 1;
      const speedRatio = this.state.latestTick.motorSpeeds?.[comp.id] ?? 0;
      const elapsed = this.state.latestTick.timerProgress?.[comp.id] ?? 0;
      const rawDelay = comp.props?.delaySec;
      const delay = typeof rawDelay === 'number' && Number.isFinite(rawDelay) && rawDelay > 0 ? rawDelay : 3;

      if (rotationDir !== 0) this.lastMotorDirs.set(comp.id, rotationDir);
      const spinDir: -1 | 0 | 1 =
        backendLastDir !== 0
          ? backendLastDir
          : rotationDir !== 0
          ? rotationDir
          : speedRatio > 0
          ? this.lastMotorDirs.get(comp.id) ?? 0
          : 0;

      let orbitAngle =
        this.motorAngles.get(comp.id) ??
        (comp.type === 'motor_3ph_6pin' ? (3 * Math.PI) / 4 : -Math.PI / 2);
      if ((comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') && simActive && speedRatio > 0 && spinDir !== 0 && simDelta > 0) {
        orbitAngle += spinDir * speedRatio * 6.0 * simDelta;
        this.motorAngles.set(comp.id, orbitAngle);
      }

      if (selected) {
        const b = getCompBodyRect(comp);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(b.minX - 2, b.minY - 2, b.maxX - b.minX + 4, b.maxY - b.minY + 4);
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
          timeMs,
          motorMode: this.state.latestTick.motorModes?.[comp.id] ?? '',
          motorSpeed: speedRatio,
          switchPos: this.state.latestTick.switchPositions?.[comp.id] ?? 0,
          meterValue: this.state.latestTick.meterValues?.[comp.id] ?? 0,
          ledBrightness: this.state.latestTick.ledBrightness?.[comp.id] ?? 0,
          semiRegion: this.state.latestTick.semiStates?.[comp.id]?.region,
          semiOverload: Boolean(this.state.latestTick.semiStates?.[comp.id]?.overload),
        },
      });
    }
  }

  private drawPinDots(ctx: CanvasRenderingContext2D, isLight: boolean): void {
    for (const comp of this.state.project.components) {
      for (const pin of comp.pins) {
        const pos = this.state.getPinWorldPos(comp, pin);
        const hovered = this.state.hoveredPin?.component.id === comp.id && this.state.hoveredPin?.pin.id === pin.id;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, hovered ? 5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = hovered ? '#e2e8f0' : isLight ? '#64748b' : '#94a3b8';
        ctx.fill();
        if (hovered) {
          ctx.strokeStyle = isLight ? '#0f172a' : '#334155';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }
  }
}
