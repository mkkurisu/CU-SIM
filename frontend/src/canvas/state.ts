import type {
  AppSettings,
  Component,
  PaletteItem,
  Pin,
  Point,
  Project,
  Rect,
  SymbolStandard,
  TickSnapshot,
  ToolMode,
  Wire,
} from '../types/circuit';
import { distToWire, segmentIntersectsRect } from './wire_geometry';

export interface PinHit {
  component: Component;
  pin: Pin;
  worldX: number;
  worldY: number;
}

const COIL_MATCH_DEFAULTS: Record<string, string[]> = {
  contact_no: ['contactor_coil', 'timer_coil', 'timer_tof_coil', 'thermal_relay'],
  contact_nc: ['contactor_coil', 'timer_coil', 'timer_tof_coil', 'thermal_relay'],
  contact_3no: ['contactor_coil', 'timer_coil', 'timer_tof_coil'],
  contact_3nc: ['contactor_coil', 'timer_coil', 'timer_tof_coil'],
};

export class CanvasState {
  project: Project;
  tool: ToolMode = 'select';
  symbolStandard: SymbolStandard = 'ANSI';
  settings: AppSettings = {
    standard: 'ANSI',
    language: 'tr',
    theme: 'dark',
    accent: '#38bdf8',
    showCurrentFlow: false,
  };
  selectedComponentIds = new Set<string>();
  selectedWireIds = new Set<string>();
  marqueeRect: Rect | null = null;
  hoveredPin: PinHit | null = null;
  wireStart: Point | null = null;
  pressedComponentId: string | null = null;
  mouseWorld: Point = { x: 0, y: 0 };
  clipboard: { components: Component[]; wires: Wire[] } | null = null;
  latestTick: TickSnapshot = {
    status: 'idle',
    tick: 0,
    simTime: 0,
    speed: 1,
    pinStates: {},
    wireTypes: {},
    componentStates: {},
    motorDirections: {},
    timerProgress: {},
    thermalHeat: {},
    trippedDevices: {},
    activeWires: {},
    shortCircuit: null,
  };

  private nextId = 1;

  constructor(project: Project) {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.settings.standard = this.symbolStandard;
    this.syncIdCounter();
  }

  setProject(project: Project): void {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.settings.standard = this.symbolStandard;
    this.clearSelection();
    this.marqueeRect = null;
    this.hoveredPin = null;
    this.wireStart = null;
    this.pressedComponentId = null;
    this.syncIdCounter();
  }

  private syncIdCounter(): void {
    this.nextId = this.project.components.length + this.project.wires.length + 1;
  }

  clearSelection(): void {
    this.selectedComponentIds.clear();
    this.selectedWireIds.clear();
  }

  selectSingleComponent(id: string): void {
    this.selectedComponentIds = new Set([id]);
    this.selectedWireIds.clear();
  }

  selectSingleWire(id: string): void {
    this.selectedComponentIds.clear();
    this.selectedWireIds = new Set([id]);
  }

  // Crossing box select: any component or wire intersecting the marquee is selected.
  selectInBox(rect: Rect): void {
    const minX = Math.min(rect.x1, rect.x2);
    const maxX = Math.max(rect.x1, rect.x2);
    const minY = Math.min(rect.y1, rect.y2);
    const maxY = Math.max(rect.y1, rect.y2);

    this.clearSelection();
    for (const c of this.project.components) {
      const { halfW, halfH } = getCompBounds(c.type);
      if (
        c.x + halfW >= minX &&
        c.x - halfW <= maxX &&
        c.y + halfH >= minY &&
        c.y - halfH <= maxY
      ) {
        this.selectedComponentIds.add(c.id);
      }
    }
    for (const w of this.project.wires) {
      if (segmentIntersectsRect(w, minX, minY, maxX, maxY)) {
        this.selectedWireIds.add(w.id);
      }
    }
  }

  addComponent(item: PaletteItem, x: number, y: number): Component {
    const id = `cmp_${Date.now().toString(36)}_${this.nextId++}`;
    const label = this.pickInitialLabel(item);
    const props = { ...(item.defaultProps || {}) };
    if (item.type === 'resistor' && this.project.meta.module === 'electronics') {
      props.powerW = 0.25;
    }
    const comp: Component = {
      id,
      type: item.type,
      domain: item.domain,
      label,
      x,
      y,
      rotation: 0,
      props,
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
    this.selectSingleComponent(comp.id);
    return comp;
  }

  private pickInitialLabel(item: PaletteItem): string {
    if (item.fixedLabel) return item.defaultLabel;
    const targetCoils = COIL_MATCH_DEFAULTS[item.type];
    if (targetCoils) {
      const existing = this.project.components.find((c) => targetCoils.includes(c.type));
      return existing ? existing.label : item.defaultLabel;
    }
    const prefix = item.defaultLabel.replace(/[0-9]+$/, '');
    const used = new Set(this.project.components.map((c) => c.label));
    let n = 1;
    while (used.has(`${prefix}${n}`)) n++;
    return `${prefix}${n}`;
  }

  rotateSelected(): boolean {
    if (this.selectedComponentIds.size === 0) return false;
    for (const c of this.project.components) {
      if (this.selectedComponentIds.has(c.id)) {
        c.rotation = (c.rotation + 90) % 360;
      }
    }
    return true;
  }

  deleteSelected(): boolean {
    if (this.selectedComponentIds.size === 0 && this.selectedWireIds.size === 0) return false;
    this.project.components = this.project.components.filter((c) => !this.selectedComponentIds.has(c.id));
    this.project.wires = this.project.wires.filter((w) => !this.selectedWireIds.has(w.id));
    this.clearSelection();
    return true;
  }

  copySelected(): void {
    const comps = this.project.components.filter((c) => this.selectedComponentIds.has(c.id)).map((c) => structuredClone(c));
    const wires = this.project.wires.filter((w) => this.selectedWireIds.has(w.id)).map((w) => structuredClone(w));
    if (comps.length === 0 && wires.length === 0) return;
    this.clipboard = { components: comps, wires };
  }

  pasteClipboard(targetWorld: Point): boolean {
    if (!this.clipboard) return false;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const c of this.clipboard.components) { xs.push(c.x); ys.push(c.y); }
    for (const w of this.clipboard.wires) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); }
    if (xs.length === 0) return false;

    const centerX = Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) / 20) * 20;
    const centerY = Math.round(((Math.min(...ys) + Math.max(...ys)) / 2) / 20) * 20;
    const dx = targetWorld.x - centerX;
    const dy = targetWorld.y - centerY;

    this.clearSelection();
    for (const src of this.clipboard.components) {
      const clone = structuredClone(src);
      clone.id = `cmp_${Date.now().toString(36)}_${this.nextId++}`;
      clone.x += dx;
      clone.y += dy;
      clone.pins = clone.pins.map((p, idx) => ({ ...p, nodeId: `n_${clone.id}_${idx}` }));
      this.project.components.push(clone);
      this.selectedComponentIds.add(clone.id);
    }
    for (const srcW of this.clipboard.wires) {
      const wClone: Wire = {
        id: `w_${Date.now().toString(36)}_${this.nextId++}`,
        x1: srcW.x1 + dx, y1: srcW.y1 + dy, x2: srcW.x2 + dx, y2: srcW.y2 + dy,
      };
      this.project.wires.push(wClone);
      this.selectedWireIds.add(wClone.id);
    }
    return true;
  }

  addWireSegment(x1: number, y1: number, x2: number, y2: number): Wire | null {
    if (Math.hypot(x2 - x1, y2 - y1) < 1) return null;
    const exists = this.project.wires.some(
      (w) =>
        (w.x1 === x1 && w.y1 === y1 && w.x2 === x2 && w.y2 === y2) ||
        (w.x1 === x2 && w.y1 === y2 && w.x2 === x1 && w.y2 === y1)
    );
    if (exists) return null;
    const wire: Wire = { id: `w_${Date.now().toString(36)}_${this.nextId++}`, x1, y1, x2, y2 };
    this.project.wires.push(wire);
    this.selectSingleWire(wire.id);
    return wire;
  }

  getPinWorldPos(comp: Component, pin: Pin): Point {
    const rad = (comp.rotation * Math.PI) / 180;
    const cos = Math.round(Math.cos(rad));
    const sin = Math.round(Math.sin(rad));
    return { x: comp.x + pin.relX * cos - pin.relY * sin, y: comp.y + pin.relX * sin + pin.relY * cos };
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
      const { halfW, halfH } = getCompBounds(comp.type);
      if (Math.abs(wx - comp.x) <= halfW && Math.abs(wy - comp.y) <= halfH) return comp;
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

export function getCompBounds(type: string): { halfW: number; halfH: number } {
  if (type === 'src_3ph') return { halfW: 56, halfH: 42 };
  if (type === 'contact_3no' || type === 'contact_3nc' || type === 'motor_3ph' || type === 'thermal_relay' || type === 'fuse_3ph') {
    return { halfW: 44, halfH: 54 };
  }
  if (type === 'jog_4pin' || type === 'jog_3pin') return { halfW: 44, halfH: 34 };
  if (type === 'scope_probe' || type === 'scope_gnd') return { halfW: 20, halfH: 24 };
  return { halfW: 44, halfH: 28 };
}
