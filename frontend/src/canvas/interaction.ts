import type { Component, Point, Wire } from '../types/circuit';
import { applyTwoPinDrag, type PinDragState } from './pin_drag';
import { PALETTE_ITEMS } from './symbols';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';
import { constrainOrthogonal } from './wire_geometry';

export type ContextTarget =
  | { kind: 'wire'; wire: Wire }
  | { kind: 'component'; comp: Component }
  | { kind: 'canvas' };

export interface InteractionCallbacks {
  onChange: () => void;
  onViewportChange: () => void;
  onToolChange: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onComponentInput: (id: string, active: boolean) => void;
  onSwitchPosition: (id: string, pos: number) => void;
  onResetDevice: (id: string) => void;
  onContextMenu: (target: ContextTarget, clientX: number, clientY: number, worldPos: Point) => void;
  onPlaceText: (comp: Component, clientX: number, clientY: number) => void;
  onHoverMove?: (clientX: number, clientY: number, worldX: number, worldY: number) => void;
  onHoverClear?: () => void;
}

const MOMENTARY_BUTTONS = new Set(['push_button', 'push_button_nc', 'jog_4pin', 'jog_3pin']);
const RESETTABLE_DEVICES = new Set(['fuse', 'fuse_3ph', 'thermal_relay']);

export class CanvasInteraction {
  private isPanning = false;
  private spacePressed = false;
  private panLast = { x: 0, y: 0 };
  private dragStartWorld: Point | null = null;
  private dragMoved = false;
  private dragCompOrigin = new Map<string, Point>();
  private dragWireOrigin = new Map<string, { x1: number; y1: number; x2: number; y2: number }>();
  private pinDrag: PinDragState | null = null;
  private pendingSimClickComp: Component | null = null;
  private marqueeStart: Point | null = null;
  private wireDragStart: Point | null = null;
  private suppressNextContextMenu = false;
  private ac = new AbortController();

  constructor(
    private canvas: HTMLCanvasElement,
    private viewport: Viewport,
    private state: CanvasState,
    private callbacks: InteractionCallbacks
  ) {
    this.bindEvents();
  }

  destroy(): void { this.ac.abort(); }

  private bindEvents(): void {
    const sig = { signal: this.ac.signal };
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false, signal: this.ac.signal });
    this.canvas.addEventListener('mousedown', this.onMouseDown, sig);
    this.canvas.addEventListener('contextmenu', this.onContextMenu, sig);
    this.canvas.addEventListener('mouseleave', () => this.callbacks.onHoverClear?.(), sig);
    this.canvas.addEventListener('dragover', (e) => e.preventDefault(), sig);
    this.canvas.addEventListener('drop', this.onDrop, sig);
    window.addEventListener('mousemove', this.onMouseMove, sig);
    window.addEventListener('mouseup', this.onMouseUp, sig);
    window.addEventListener('keydown', this.onKeyDown, sig);
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.spacePressed = false; }, sig);
  }

  private isRunning(): boolean { return this.state.latestTick.status === 'running'; }

  private getCanvasCoords(e: MouseEvent): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onHoverClear?.();
    if (this.suppressNextContextMenu) { this.suppressNextContextMenu = false; return; }
    const { sx, sy } = this.getCanvasCoords(e);
    const world = this.viewport.screenToWorld(sx, sy);

    const wire = this.state.findWireAt(world.x, world.y, 7);
    if (wire) {
      if (!this.state.selectedWireIds.has(wire.id)) this.state.selectSingleWire(wire.id);
      this.callbacks.onContextMenu({ kind: 'wire', wire }, e.clientX, e.clientY, world);
      return;
    }
    const comp = this.state.findComponentAt(world.x, world.y);
    if (comp) {
      if (!this.state.selectedComponentIds.has(comp.id)) this.state.selectSingleComponent(comp.id);
      this.callbacks.onContextMenu({ kind: 'component', comp }, e.clientX, e.clientY, world);
      return;
    }
    this.callbacks.onContextMenu({ kind: 'canvas' }, e.clientX, e.clientY, world);
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.callbacks.onHoverClear?.();
    const { sx, sy } = this.getCanvasCoords(e);
    this.viewport.zoomAt(sx, sy, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    this.state.project.viewport = this.viewport.toState();
  };

  private onMouseDown = (e: MouseEvent): void => {
    this.callbacks.onHoverClear?.();
    const { sx, sy } = this.getCanvasCoords(e);
    const world = this.viewport.screenToWorld(sx, sy);

    if (e.button === 1) {
      e.preventDefault();
      this.isPanning = true;
      this.panLast = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 2) {
      if (this.state.wireStart) { this.state.wireStart = this.wireDragStart = null; this.suppressNextContextMenu = true; }
      return;
    }
    if (e.button !== 0) return;
    if (this.spacePressed) { this.isPanning = true; this.panLast = { x: e.clientX, y: e.clientY }; return; }
    if (this.state.tool === 'wire') { this.state.wireStart = this.wireDragStart = this.viewport.snapPoint(world.x, world.y); return; }
    if (this.state.tool === 'text') {
      const comp = this.state.addTextNote(this.viewport.snap(world.x), this.viewport.snap(world.y));
      this.state.tool = 'select';
      this.callbacks.onToolChange();
      this.callbacks.onPlaceText(comp, e.clientX, e.clientY);
      return;
    }

    const pinHit = this.state.findPinAt(world.x, world.y, 9);
    if (pinHit && pinHit.component.pins.length === 2) {
      const draggedIdx = pinHit.component.pins[0].id === pinHit.pin.id ? 0 : 1;
      const fixedWorld = this.state.getPinWorldPos(pinHit.component, pinHit.component.pins[draggedIdx === 0 ? 1 : 0]);
      this.state.selectSingleComponent(pinHit.component.id);
      this.pinDrag = { comp: pinHit.component, draggedIdx, fixedWorld, moved: false };
      return;
    }

    const wire = this.state.findWireAt(world.x, world.y, 7);
    if (wire) {
      if (!this.state.selectedWireIds.has(wire.id)) this.state.selectSingleWire(wire.id);
      this.startBulkDrag(world);
      return;
    }
    const comp = this.state.findComponentAt(world.x, world.y);
    if (comp) {
      if (!this.state.selectedComponentIds.has(comp.id)) this.state.selectSingleComponent(comp.id);
      this.startBulkDrag(world);
      if (this.isRunning()) this.beginRunningInteraction(comp);
      return;
    }
    this.state.clearSelection();
    this.marqueeStart = world;
    this.state.marqueeRect = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
  };

  private beginRunningInteraction(comp: Component): void {
    if (MOMENTARY_BUTTONS.has(comp.type) || (comp.type === 'limit_switch' && comp.props?.actuationMode !== 'latching')) {
      this.state.pressedComponentId = comp.id;
      this.callbacks.onComponentInput(comp.id, true);
    } else if (comp.type === 'emergency_stop' || comp.type === 'limit_switch' || comp.type === 'cam_switch' || RESETTABLE_DEVICES.has(comp.type)) {
      this.pendingSimClickComp = comp;
    }
  }

  private finishRunningClick(comp: Component): void {
    if (comp.type === 'limit_switch' || comp.type === 'emergency_stop') {
      this.callbacks.onComponentInput(comp.id, !this.state.latestTick.componentStates?.[comp.id]);
    } else if (comp.type === 'cam_switch') {
      const mode = String(comp.props?.mode || '0-1');
      const pos = this.state.latestTick.switchPositions?.[comp.id] ?? 0;
      this.callbacks.onSwitchPosition(comp.id, mode === '1-0-2' ? (pos + 1) % 3 : pos === 1 ? 0 : 1);
    } else if (RESETTABLE_DEVICES.has(comp.type)) {
      this.callbacks.onResetDevice(comp.id);
    }
  }

  private startBulkDrag(world: Point): void {
    this.dragStartWorld = world;
    this.dragMoved = false;
    this.dragCompOrigin.clear();
    this.dragWireOrigin.clear();
    for (const c of this.state.project.components) {
      if (this.state.selectedComponentIds.has(c.id)) this.dragCompOrigin.set(c.id, { x: c.x, y: c.y });
    }
    for (const w of this.state.project.wires) {
      if (this.state.selectedWireIds.has(w.id)) this.dragWireOrigin.set(w.id, { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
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

    if (this.pinDrag) {
      const snapped = this.viewport.snapPoint(world.x, world.y);
      if (applyTwoPinDrag(this.pinDrag.comp, this.pinDrag.draggedIdx, this.pinDrag.fixedWorld, snapped)) {
        this.pinDrag.moved = true;
      }
      return;
    }
    if (this.marqueeStart) {
      this.state.marqueeRect = { x1: this.marqueeStart.x, y1: this.marqueeStart.y, x2: world.x, y2: world.y };
      return;
    }
    if (this.dragStartWorld) {
      const dx = this.viewport.snap(world.x - this.dragStartWorld.x);
      const dy = this.viewport.snap(world.y - this.dragStartWorld.y);
      if (dx !== 0 || dy !== 0) {
        this.dragMoved = true;
        this.pendingSimClickComp = null;
        if (this.state.pressedComponentId) {
          const id = this.state.pressedComponentId;
          this.state.pressedComponentId = null;
          this.callbacks.onComponentInput(id, false);
        }
      }
      for (const c of this.state.project.components) {
        const o = this.dragCompOrigin.get(c.id);
        if (o) { c.x = o.x + dx; c.y = o.y + dy; }
      }
      for (const w of this.state.project.wires) {
        const o = this.dragWireOrigin.get(w.id);
        if (o) { w.x1 = o.x1 + dx; w.y1 = o.y1 + dy; w.x2 = o.x2 + dx; w.y2 = o.y2 + dy; }
      }
      return;
    }
    this.callbacks.onHoverMove?.(e.clientX, e.clientY, world.x, world.y);
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (this.isPanning) { this.isPanning = false; this.callbacks.onViewportChange(); }
    if (this.state.pressedComponentId) {
      const id = this.state.pressedComponentId;
      this.state.pressedComponentId = null;
      this.callbacks.onComponentInput(id, false);
    }
    if (this.pinDrag) {
      const moved = this.pinDrag.moved;
      this.pinDrag = null;
      if (moved) this.callbacks.onChange();
    }
    if (this.marqueeStart && this.state.marqueeRect) {
      const r = this.state.marqueeRect;
      if (Math.hypot(r.x2 - r.x1, r.y2 - r.y1) > 6) this.state.selectInBox(r);
      this.marqueeStart = null;
      this.state.marqueeRect = null;
    }
    const clickComp = this.pendingSimClickComp;
    this.pendingSimClickComp = null;
    if (this.dragStartWorld) {
      const moved = this.dragMoved;
      this.dragStartWorld = null;
      this.dragMoved = false;
      this.dragCompOrigin.clear();
      this.dragWireOrigin.clear();
      if (moved) this.callbacks.onChange();
      else if (clickComp && this.isRunning()) this.finishRunningClick(clickComp);
    }
    if (this.state.tool === 'wire' && this.wireDragStart) {
      const { sx, sy } = this.getCanvasCoords(e);
      const snapped = this.viewport.snapPoint(...Object.values(this.viewport.screenToWorld(sx, sy)) as [number, number]);
      const end = constrainOrthogonal(this.wireDragStart, snapped);
      if (Math.hypot(end.x - this.wireDragStart.x, end.y - this.wireDragStart.y) >= 10) {
        if (this.state.addWireSegment(this.wireDragStart.x, this.wireDragStart.y, end.x, end.y)) this.callbacks.onChange();
      }
      this.state.wireStart = this.wireDragStart = null;
    }
  };

  private onDrop = (e: DragEvent): void => {
    e.preventDefault();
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
    if (e.code === 'Space') { e.preventDefault(); this.spacePressed = true; return; }
    if (e.key === '0') {
      const rect = this.canvas.getBoundingClientRect();
      this.viewport.reset(rect.width, rect.height);
      this.state.project.viewport = this.viewport.toState();
      return;
    }

    const lower = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && lower === 'z' && !e.shiftKey) { e.preventDefault(); this.callbacks.onUndo?.(); }
    else if (ctrl && (lower === 'y' || (lower === 'z' && e.shiftKey))) { e.preventDefault(); this.callbacks.onRedo?.(); }
    else if (ctrl && lower === 'c') this.state.copySelected();
    else if (ctrl && lower === 'v') {
      const target = this.viewport.snapPoint(this.state.mouseWorld.x, this.state.mouseWorld.y);
      if (this.state.pasteClipboard(target)) this.callbacks.onChange();
    } else if (lower === 'w' || lower === 't' || e.key === 'Escape') {
      const next = lower === 'w' ? 'wire' : lower === 't' ? 'text' : 'select';
      this.state.tool = next !== 'select' && this.state.tool === next ? 'select' : next;
      this.state.wireStart = null;
      this.callbacks.onToolChange();
    } else if (lower === 'r') {
      if (this.state.rotateSelected()) this.callbacks.onChange();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.state.deleteSelected()) this.callbacks.onChange();
    }
  };
}
