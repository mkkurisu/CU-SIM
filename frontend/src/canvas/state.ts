import type {
  Component,
  PaletteItem,
  Pin,
  Point,
  Project,
  TickSnapshot,
  Wire,
} from '../types/circuit';

export interface PinHit {
  component: Component;
  pin: Pin;
  worldX: number;
  worldY: number;
}

export class CanvasState {
  project: Project;
  selectedComponentId: string | null = null;
  selectedWireId: string | null = null;
  hoveredPin: PinHit | null = null;
  wiringFrom: PinHit | null = null;
  mouseWorld: Point = { x: 0, y: 0 };
  latestTick: TickSnapshot = {
    status: 'idle',
    tick: 0,
    simTime: 0,
    speed: 1,
    pinStates: {},
  };

  private nextId = 1;

  constructor(project: Project) {
    this.project = project;
    this.syncIdCounter();
  }

  setProject(project: Project): void {
    this.project = project;
    this.selectedComponentId = null;
    this.selectedWireId = null;
    this.hoveredPin = null;
    this.wiringFrom = null;
    this.syncIdCounter();
  }

  private syncIdCounter(): void {
    this.nextId = this.project.components.length + this.project.wires.length + 1;
  }

  addComponent(item: PaletteItem, x: number, y: number): Component {
    const id = `cmp_${Date.now().toString(36)}_${this.nextId++}`;
    const count =
      this.project.components.filter((c) => c.type === item.type).length + 1;
    const prefix = item.defaultLabel.replace(/[0-9]+$/, '');
    const comp: Component = {
      id,
      type: item.type,
      domain: item.domain,
      label: `${prefix}${count}`,
      x,
      y,
      rotation: 0,
      props: {},
      pins: item.pins.map((p, idx) => ({
        id: p.id,
        name: p.name,
        relX: p.relX,
        relY: p.relY,
        nodeId: `n_${id}_${idx}`,
        voltage: 0,
        current: 0,
        logicState: false,
      })),
    };
    this.project.components.push(comp);
    this.selectedComponentId = comp.id;
    this.selectedWireId = null;
    return comp;
  }

  rotateSelected(): boolean {
    if (!this.selectedComponentId) return false;
    const comp = this.project.components.find(
      (c) => c.id === this.selectedComponentId
    );
    if (!comp) return false;
    comp.rotation = (comp.rotation + 90) % 360;
    return true;
  }

  deleteSelected(): boolean {
    if (this.selectedComponentId) {
      const id = this.selectedComponentId;
      this.project.components = this.project.components.filter((c) => c.id !== id);
      this.project.wires = this.project.wires.filter(
        (w) => w.fromComponent !== id && w.toComponent !== id
      );
      this.selectedComponentId = null;
      return true;
    }
    if (this.selectedWireId) {
      const wid = this.selectedWireId;
      this.project.wires = this.project.wires.filter((w) => w.id !== wid);
      this.selectedWireId = null;
      return true;
    }
    return false;
  }

  addWire(from: PinHit, to: PinHit): Wire | null {
    if (
      from.component.id === to.component.id &&
      from.pin.id === to.pin.id
    ) {
      return null;
    }
    const exists = this.project.wires.some(
      (w) =>
        (w.fromComponent === from.component.id &&
          w.fromPin === from.pin.id &&
          w.toComponent === to.component.id &&
          w.toPin === to.pin.id) ||
        (w.fromComponent === to.component.id &&
          w.fromPin === to.pin.id &&
          w.toComponent === from.component.id &&
          w.toPin === from.pin.id)
    );
    if (exists) return null;

    const wire: Wire = {
      id: `w_${Date.now().toString(36)}_${this.nextId++}`,
      fromComponent: from.component.id,
      fromPin: from.pin.id,
      toComponent: to.component.id,
      toPin: to.pin.id,
      waypoints: [],
    };
    this.project.wires.push(wire);
    this.selectedWireId = wire.id;
    this.selectedComponentId = null;
    return wire;
  }

  getPinWorldPos(comp: Component, pin: Pin): Point {
    const rad = (comp.rotation * Math.PI) / 180;
    const cos = Math.round(Math.cos(rad));
    const sin = Math.round(Math.sin(rad));
    return {
      x: comp.x + pin.relX * cos - pin.relY * sin,
      y: comp.y + pin.relX * sin + pin.relY * cos,
    };
  }

  findPinAt(wx: number, wy: number, radius = 10): PinHit | null {
    for (let i = this.project.components.length - 1; i >= 0; i--) {
      const comp = this.project.components[i];
      for (const pin of comp.pins) {
        const pos = this.getPinWorldPos(comp, pin);
        const dist = Math.hypot(wx - pos.x, wy - pos.y);
        if (dist <= radius) {
          return { component: comp, pin, worldX: pos.x, worldY: pos.y };
        }
      }
    }
    return null;
  }

  findComponentAt(wx: number, wy: number): Component | null {
    for (let i = this.project.components.length - 1; i >= 0; i--) {
      const comp = this.project.components[i];
      if (Math.abs(wx - comp.x) <= 44 && Math.abs(wy - comp.y) <= 28) {
        return comp;
      }
    }
    return null;
  }

  findWireAt(wx: number, wy: number, tolerance = 8): Wire | null {
    for (let i = this.project.wires.length - 1; i >= 0; i--) {
      const wire = this.project.wires[i];
      const pts = this.getWirePoints(wire);
      if (pts.length < 2) continue;
      for (let j = 0; j < pts.length - 1; j++) {
        if (distToSegment(wx, wy, pts[j], pts[j + 1]) <= tolerance) {
          return wire;
        }
      }
    }
    return null;
  }

  getWirePoints(wire: Wire): Point[] {
    const c1 = this.project.components.find((c) => c.id === wire.fromComponent);
    const c2 = this.project.components.find((c) => c.id === wire.toComponent);
    if (!c1 || !c2) return [];
    const p1 = c1.pins.find((p) => p.id === wire.fromPin);
    const p2 = c2.pins.find((p) => p.id === wire.toPin);
    if (!p1 || !p2) return [];

    const a = this.getPinWorldPos(c1, p1);
    const b = this.getPinWorldPos(c2, p2);
    const midX = Math.round((a.x + b.x) / 2);
    return [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b];
  }
}

function distToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - a.x, py - a.y);
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}
