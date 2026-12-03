import { PALETTE_ITEMS } from './symbols';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';

export class CanvasInteraction {
  private canvas: HTMLCanvasElement;
  private viewport: Viewport;
  private state: CanvasState;
  private onChange: () => void;

  private isPanning = false;
  private panLast = { x: 0, y: 0 };
  private draggingComponentId: string | null = null;
  private dragOffset = { x: 0, y: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    viewport: Viewport,
    state: CanvasState,
    onChange: () => void
  ) {
    this.canvas = canvas;
    this.viewport = viewport;
    this.state = state;
    this.onChange = onChange;
    this.bindEvents();
  }

  destroy(): void {
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this.canvas.removeEventListener('dragover', this.onDragOver);
    this.canvas.removeEventListener('drop', this.onDrop);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private bindEvents(): void {
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    this.canvas.addEventListener('dragover', this.onDragOver);
    this.canvas.addEventListener('drop', this.onDrop);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private getCanvasCoords(e: MouseEvent): { sx: number; sy: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const { sx, sy } = this.getCanvasCoords(e);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    this.viewport.zoomAt(sx, sy, factor);
    this.state.project.viewport = this.viewport.toState();
  };

  private onMouseDown = (e: MouseEvent): void => {
    const { sx, sy } = this.getCanvasCoords(e);
    if (e.button === 1 || e.button === 2) {
      this.isPanning = true;
      this.panLast = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0) return;

    const world = this.viewport.screenToWorld(sx, sy);
    const pinHit = this.state.findPinAt(world.x, world.y);
    if (pinHit) {
      if (!this.state.wiringFrom) {
        this.state.wiringFrom = pinHit;
      } else {
        const created = this.state.addWire(this.state.wiringFrom, pinHit);
        this.state.wiringFrom = null;
        if (created) this.onChange();
      }
      return;
    }

    if (this.state.wiringFrom) {
      this.state.wiringFrom = null;
      return;
    }

    const comp = this.state.findComponentAt(world.x, world.y);
    if (comp) {
      this.state.selectedComponentId = comp.id;
      this.state.selectedWireId = null;
      this.draggingComponentId = comp.id;
      this.dragOffset = { x: world.x - comp.x, y: world.y - comp.y };
      return;
    }

    const wire = this.state.findWireAt(world.x, world.y);
    this.state.selectedComponentId = null;
    this.state.selectedWireId = wire ? wire.id : null;
  };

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

    if (this.draggingComponentId) {
      const comp = this.state.project.components.find(
        (c) => c.id === this.draggingComponentId
      );
      if (comp) {
        const snapped = this.viewport.snapPoint(
          world.x - this.dragOffset.x,
          world.y - this.dragOffset.y
        );
        comp.x = snapped.x;
        comp.y = snapped.y;
      }
    }
  };

  private onMouseUp = (): void => {
    if (this.isPanning) {
      this.isPanning = false;
      this.onChange();
    }
    if (this.draggingComponentId) {
      this.draggingComponentId = null;
      this.onChange();
    }
  };

  private onDragOver = (e: DragEvent): void => {
    e.preventDefault();
  };

  private onDrop = (e: DragEvent): void => {
    e.preventDefault();
    const type = e.dataTransfer?.getData('text/plain');
    if (!type) return;
    const item = PALETTE_ITEMS.find((p) => p.type === type);
    if (!item) return;

    const { sx, sy } = this.getCanvasCoords(e);
    const world = this.viewport.screenToWorld(sx, sy);
    const snapped = this.viewport.snapPoint(world.x, world.y);
    this.state.addComponent(item, snapped.x, snapped.y);
    this.onChange();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'r' || e.key === 'R') {
      if (this.state.rotateSelected()) this.onChange();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.state.deleteSelected()) this.onChange();
    } else if (e.key === 'Escape') {
      this.state.wiringFrom = null;
    } else if (e.key === '0') {
      const rect = this.canvas.getBoundingClientRect();
      this.viewport.reset(rect.width, rect.height);
      this.state.project.viewport = this.viewport.toState();
    }
  };
}
