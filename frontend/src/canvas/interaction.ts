import type { Component, Point } from '../types/circuit';
import { PALETTE_ITEMS } from './symbols';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';
import { constrainOrthogonal } from './wire_geometry';

export interface InteractionCallbacks {
  onChange: () => void;
  onToolChange: () => void;
  onComponentInput: (id: string, active: boolean) => void;
  onResetDevice: (id: string) => void;
  onEditComponent: (comp: Component, clientX: number, clientY: number) => void;
}

const INTERACTIVE_BUTTONS = new Set(['push_button', 'push_button_nc', 'jog_4pin', 'jog_3pin']);
const RESETTABLE_DEVICES = new Set(['fuse', 'thermal_relay']);

export class CanvasInteraction {
  private canvas: HTMLCanvasElement;
  private viewport: Viewport;
  private state: CanvasState;
  private callbacks: InteractionCallbacks;

  private isPanning = false;
  private spacePressed = false;
  private panLast = { x: 0, y: 0 };
  private dragStartWorld: Point | null = null;
  private dragCompOrigin = new Map<string, Point>();
  private dragWireOrigin = new Map<string, { x1: number; y1: number; x2: number; y2: number }>();
  private marqueeStart: Point | null = null;
  private wireDragStart: Point | null = null;
  private ac = new AbortController();

  constructor(
    canvas: HTMLCanvasElement,
    viewport: Viewport,
    state: CanvasState,
    callbacks: InteractionCallbacks
  ) {
    this.canvas = canvas;
    this.viewport = viewport;
    this.state = state;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  destroy(): void {
    this.ac.abort();
  }

  private bindEvents(): void {
    const sig = { signal: this.ac.signal };
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false, signal: this.ac.signal });
    this.canvas.addEventListener('mousedown', this.onMouseDown, sig);
    this.canvas.addEventListener('contextmenu', this.onContextMenu, sig);
    this.canvas.addEventListener('dragover', this.onDragOver, sig);
    this.canvas.addEventListener('drop', this.onDrop, sig);
    window.addEventListener('mousemove', this.onMouseMove, sig);
    window.addEventListener('mouseup', this.onMouseUp, sig);
    window.addEventListener('keydown', this.onKeyDown, sig);
    window.addEventListener('keyup', this.onKeyUp, sig);
  }

  private isLocked(): boolean {
    return this.state.latestTick.status === 'running';
  }

  private getCanvasCoords(e: MouseEvent): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  private onContextMenu = (e: MouseEvent): void => { e.preventDefault(); };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const { sx, sy } = this.getCanvasCoords(e);
    this.viewport.zoomAt(sx, sy, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    this.state.project.viewport = this.viewport.toState();
  };

  private onMouseDown = (e: MouseEvent): void => {
    const { sx, sy } = this.getCanvasCoords(e);
    const world = this.viewport.screenToWorld(sx, sy);

    if (e.button === 1) {
      e.preventDefault();
      this.isPanning = true;
      this.panLast = { x: e.clientX, y: e.clientY };
      return;
    }

    if (e.button === 2) {
      if (this.state.wireStart) {
        this.state.wireStart = null;
        return;
      }
      if (this.isLocked()) return;
      const comp = this.state.findComponentAt(world.x, world.y);
      if (comp) {
        this.state.selectSingleComponent(comp.id);
        this.callbacks.onEditComponent(comp, e.clientX, e.clientY);
      }
      return;
    }

    if (e.button !== 0) return;
    if (this.spacePressed) {
      this.isPanning = true;
      this.panLast = { x: e.clientX, y: e.clientY };
      return;
    }

    const comp = this.state.findComponentAt(world.x, world.y);
    if (this.isLocked()) {
      if (comp && INTERACTIVE_BUTTONS.has(comp.type)) {
        this.state.pressedComponentId = comp.id;
        this.callbacks.onComponentInput(comp.id, true);
      } else if (comp && RESETTABLE_DEVICES.has(comp.type)) {
        this.callbacks.onResetDevice(comp.id);
      }
      return;
    }

    if (this.state.tool === 'wire') {
      this.handleWireMouseDown(this.viewport.snapPoint(world.x, world.y));
      return;
    }

    if (comp) {
      if (!this.state.selectedComponentIds.has(comp.id)) this.state.selectSingleComponent(comp.id);
      this.startBulkDrag(world);
      return;
    }

    const wire = this.state.findWireAt(world.x, world.y);
    if (wire) {
      this.state.selectSingleWire(wire.id);
      return;
    }

    this.state.clearSelection();
    this.marqueeStart = world;
    this.state.marqueeRect = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
  };

  private handleWireMouseDown(snapped: Point): void {
    if (!this.state.wireStart) {
      this.state.wireStart = snapped;
      this.wireDragStart = snapped;
      return;
    }
    const end = constrainOrthogonal(this.state.wireStart, snapped);
    const created = this.state.addWireSegment(this.state.wireStart.x, this.state.wireStart.y, end.x, end.y);
    this.state.wireStart = end;
    this.wireDragStart = null;
    if (created) this.callbacks.onChange();
  }

  private startBulkDrag(world: Point): void {
    this.dragStartWorld = world;
    this.dragCompOrigin.clear();
    this.dragWireOrigin.clear();
    for (const c of this.state.project.components) {
      if (this.state.selectedComponentIds.has(c.id)) this.dragCompOrigin.set(c.id, { x: c.x, y: c.y });
    }
    for (const w of this.state.project.wires) {
      if (this.state.selectedWireIds.has(w.id)) {
        this.dragWireOrigin.set(w.id, { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
      }
    }
  }

  private onMouseMove = (e: MouseEvent): void => {
    if (this.isPanning) {
      this.viewport.panBy(e.clientX - this.panLast.x, e.clientY - this.panLast.y);
      this.panLast = { x: e.clientX, y: e.clientY };
      this.state.project.viewport = this.viewport.toState();
      return;
    }

    const { sx, sy } = this.getCanvasCoords(e);
    const world = this.viewport.screenToWorld(sx, sy);
    this.state.mouseWorld = world;
    this.state.hoveredPin = this.state.findPinAt(world.x, world.y);

    if (this.marqueeStart) {
      this.state.marqueeRect = { x1: this.marqueeStart.x, y1: this.marqueeStart.y, x2: world.x, y2: world.y };
      return;
    }
    if (this.dragStartWorld) {
      const dx = this.viewport.snap(world.x - this.dragStartWorld.x);
      const dy = this.viewport.snap(world.y - this.dragStartWorld.y);
      for (const c of this.state.project.components) {
        const o = this.dragCompOrigin.get(c.id);
        if (o) { c.x = o.x + dx; c.y = o.y + dy; }
      }
      for (const w of this.state.project.wires) {
        const o = this.dragWireOrigin.get(w.id);
        if (o) { w.x1 = o.x1 + dx; w.y1 = o.y1 + dy; w.x2 = o.x2 + dx; w.y2 = o.y2 + dy; }
      }
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (this.isPanning) {
      this.isPanning = false;
      this.callbacks.onChange();
    }
    if (this.state.pressedComponentId) {
      const id = this.state.pressedComponentId;
      this.state.pressedComponentId = null;
      this.callbacks.onComponentInput(id, false);
    }
    if (this.marqueeStart && this.state.marqueeRect) {
      const r = this.state.marqueeRect;
      if (Math.hypot(r.x2 - r.x1, r.y2 - r.y1) > 6) this.state.selectInBox(r);
      this.marqueeStart = null;
      this.state.marqueeRect = null;
    }
    if (this.dragStartWorld) {
      this.dragStartWorld = null;
      this.dragCompOrigin.clear();
      this.dragWireOrigin.clear();
      this.callbacks.onChange();
    }
    if (this.state.tool === 'wire' && this.wireDragStart && this.state.wireStart) {
      const { sx, sy } = this.getCanvasCoords(e);
      const snapped = this.viewport.snapPoint(...Object.values(this.viewport.screenToWorld(sx, sy)) as [number, number]);
      const end = constrainOrthogonal(this.wireDragStart, snapped);
      if (Math.hypot(end.x - this.wireDragStart.x, end.y - this.wireDragStart.y) >= 10) {
        const created = this.state.addWireSegment(this.wireDragStart.x, this.wireDragStart.y, end.x, end.y);
        this.state.wireStart = null;
        if (created) this.callbacks.onChange();
      }
      this.wireDragStart = null;
    }
  };

  private onDragOver = (e: DragEvent): void => { e.preventDefault(); };

  private onDrop = (e: DragEvent): void => {
    e.preventDefault();
    if (this.isLocked()) return;
    const type = e.dataTransfer?.getData('text/plain');
    const item = PALETTE_ITEMS.find((p) => p.type === type);
    if (!item) return;

    const { sx, sy } = this.getCanvasCoords(e);
    const snapped = this.viewport.snapPoint(...Object.values(this.viewport.screenToWorld(sx, sy)) as [number, number]);
    this.state.addComponent(item, snapped.x, snapped.y);
    this.callbacks.onChange();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.spacePressed = true;
      return;
    }
    if (e.key === '0') {
      const rect = this.canvas.getBoundingClientRect();
      this.viewport.reset(rect.width, rect.height);
      this.state.project.viewport = this.viewport.toState();
      return;
    }
    if (this.isLocked()) return;

    if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) this.state.copySelected();
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) {
      if (this.state.pasteClipboard()) this.callbacks.onChange();
    } else if (e.key === 'w' || e.key === 'W') {
      this.state.tool = this.state.tool === 'wire' ? 'select' : 'wire';
      this.state.wireStart = null;
      this.callbacks.onToolChange();
    } else if (e.key === 'Escape') {
      this.state.wireStart = null;
      this.state.tool = 'select';
      this.callbacks.onToolChange();
    } else if (e.key === 'r' || e.key === 'R') {
      if (this.state.rotateSelected()) this.callbacks.onChange();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.state.deleteSelected()) this.callbacks.onChange();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') this.spacePressed = false;
  };
}
