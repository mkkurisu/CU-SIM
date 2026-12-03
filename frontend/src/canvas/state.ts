import type {
  Component,
  PaletteItem,
  Pin,
  Point,
  Project,
  SymbolStandard,
  TickSnapshot,
  ToolMode,
  Wire,
} from '../types/circuit';
import { distToWire } from './wire_geometry';

export interface PinHit {
  component: Component;
  pin: Pin;
  worldX: number;
  worldY: number;
}

export class CanvasState {
  project: Project;
  tool: ToolMode = 'select';
  symbolStandard: SymbolStandard = 'ANSI';
  selectedComponentId: string | null = null;
  selectedWireId: string | null = null;
  hoveredPin: PinHit | null = null;
  wireStart: Point | null = null;
  pressedComponentId: string | null = null;
  mouseWorld: Point = { x: 0, y: 0 };
  latestTick: TickSnapshot = {
    status: 'idle',
    tick: 0,
    simTime: 0,
    speed: 1,
    pinStates: {},
    wireTypes: {},
    componentStates: {},
    shortCircuit: null,
  };

  private nextId = 1;

  constructor(project: Project) {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.syncIdCounter();
  }

  setProject(project: Project): void {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.selectedComponentId = null;
    this.selectedWireId = null;
    this.hoveredPin = null;
    this.wireStart = null;
    this.pressedComponentId = null;
    this.syncIdCounter();
  }

  private syncIdCounter(): void {
    this.nextId = this.project.components.length + this.project.wires.length + 1;
  }

  addComponent(item: PaletteItem, x: number, y: number): Component {
    const id = `cmp_${Date.now().toString(36)}_${this.nextId++}`;
    let label = item.defaultLabel;
    if (!item.fixedLabel) {
      const prefix = item.defaultLabel.replace(/[0-9]+$/, '');
      const used = new Set(this.project.components.map((c) => c.label));
      let n = 1;
      while (used.has(`${prefix}${n}`)) n++;
      label = `${prefix}${n}`;
    }
    const comp: Component = {
      id,
      type: item.type,
      domain: item.domain,
      label,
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

  addWireSegment(x1: number, y1: number, x2: number, y2: number): Wire | null {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) return null;
    const exists = this.project.wires.some(
      (w) =>
        (w.x1 === x1 && w.y1 === y1 && w.x2 === x2 && w.y2 === y2) ||
        (w.x1 === x2 && w.y1 === y2 && w.x2 === x1 && w.y2 === y1)
    );
    if (exists) return null;

    const wire: Wire = {
      id: `w_${Date.now().toString(36)}_${this.nextId++}`,
      x1,
      y1,
      x2,
      y2,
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
        if (Math.hypot(wx - pos.x, wy - pos.y) <= radius) {
          return { component: comp, pin, worldX: pos.x, worldY: pos.y };
        }
      }
    }
    return null;
  }

  findComponentAt(wx: number, wy: number): Component | null {
    for (let i = this.project.components.length - 1; i >= 0; i--) {
      const comp = this.project.components[i];
      const halfH = comp.type === 'src_3ph' ? 34 : 28;
      if (Math.abs(wx - comp.x) <= 44 && Math.abs(wy - comp.y) <= halfH) {
        return comp;
      }
    }
    return null;
  }

  findWireAt(wx: number, wy: number, tolerance = 8): Wire | null {
    for (let i = this.project.wires.length - 1; i >= 0; i--) {
      const wire = this.project.wires[i];
      if (distToWire(wx, wy, wire) <= tolerance) return wire;
    }
    return null;
  }
}
