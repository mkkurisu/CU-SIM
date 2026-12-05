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
import {
  getGlobalClipboard,
  hasGlobalClipboard,
  setGlobalClipboard,
} from '../services/clipboard';
import { CanvasHistory } from './history';
import { buildComponentId, extractDisplayTag, extractIdPrefix, getIdPrefix } from './id_utils';
import {
  cloneClipboardToWorld,
  createInitialTickSnapshot,
  createTextComponent,
  getCompBodyRect,
  getCompBounds,
} from './state_helpers';
import { distToWire, segmentIntersectsRect } from './wire_geometry';

export { getCompBounds };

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
    muted: false,
    lowSystemOptimization: true,
  };
  selectedComponentIds = new Set<string>();
  selectedWireIds = new Set<string>();
  marqueeRect: Rect | null = null;
  hoveredPin: PinHit | null = null;
  wireStart: Point | null = null;
  pressedComponentId: string | null = null;
  mouseWorld: Point = { x: 0, y: 0 };
  isDirty = false;
  latestTick: TickSnapshot = createInitialTickSnapshot();
  history = new CanvasHistory();

  private nextId = 1;

  constructor(project: Project) {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.settings.standard = this.symbolStandard;
    this.syncIdCounter();
    this.history.init(project.components, project.wires);
  }

  setProject(project: Project): void {
    this.project = project;
    this.symbolStandard = project.meta.symbolStandard || 'ANSI';
    this.settings.standard = this.symbolStandard;
    this.isDirty = false;
    this.clearSelection();
    this.marqueeRect = null;
    this.hoveredPin = null;
    this.wireStart = null;
    this.pressedComponentId = null;
    this.syncIdCounter();
    this.history.init(project.components, project.wires);
  }

  commitHistory(): void {
    this.history.push(this.project.components, this.project.wires);
  }

  undo(): boolean {
    const snap = this.history.undo();
    if (!snap) return false;
    this.project.components = snap.components;
    this.project.wires = snap.wires;
    this.clearSelection();
    return true;
  }

  redo(): boolean {
    const snap = this.history.redo();
    if (!snap) return false;
    this.project.components = snap.components;
    this.project.wires = snap.wires;
    this.clearSelection();
    return true;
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

  // Crossing box select: any component body or wire intersecting the marquee is selected.
  selectInBox(rect: Rect): void {
    const minX = Math.min(rect.x1, rect.x2);
    const maxX = Math.max(rect.x1, rect.x2);
    const minY = Math.min(rect.y1, rect.y2);
    const maxY = Math.max(rect.y1, rect.y2);

    this.clearSelection();
    for (const c of this.project.components) {
      const b = getCompBodyRect(c);
      if (b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY) {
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
    const label = this.pickInitialLabel(item);
    const existingIds = new Set(this.project.components.map((c) => c.id));
    const id = buildComponentId(item.type, label, existingIds);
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

  addTextNote(x: number, y: number): Component {
    const existingIds = new Set(this.project.components.map((c) => c.id));
    const id = buildComponentId('text_note', 'Metin', existingIds);
    const comp = createTextComponent(id, x, y, this.settings.theme === 'light');
    this.project.components.push(comp);
    this.selectSingleComponent(comp.id);
    return comp;
  }

  private pickInitialLabel(item: PaletteItem): string {
    if (item.fixedLabel) return item.defaultLabel;
    const targetCoils = COIL_MATCH_DEFAULTS[item.type];
    if (targetCoils) {
      const existing = this.project.components.find((c) => targetCoils.includes(c.type));
      return existing ? extractDisplayTag(existing) : item.defaultLabel;
    }
    const targetPrefix = getIdPrefix(item.type);
    const prefix = item.defaultLabel.replace(/[0-9]+$/, '').toUpperCase();
    const used = new Set(
      this.project.components
        .filter((c) => extractIdPrefix(c.id, c.type) === targetPrefix)
        .map((c) => extractDisplayTag(c))
    );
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

  hasClipboard(): boolean {
    return hasGlobalClipboard();
  }

  copySelected(): void {
    const comps = this.project.components.filter((c) => this.selectedComponentIds.has(c.id));
    const wires = this.project.wires.filter((w) => this.selectedWireIds.has(w.id));
    setGlobalClipboard(this.project.meta.module || 'electromechanical', comps, wires);
  }

  pasteClipboard(targetWorld: Point): boolean {
    const clip = getGlobalClipboard();
    if (!clip) return false;
    const pasted = cloneClipboardToWorld(
      clip,
      this.project.components,
      targetWorld,
      () => this.nextId++
    );
    if (!pasted) return false;
    this.clearSelection();
    for (const c of pasted.components) {
      this.project.components.push(c);
      this.selectedComponentIds.add(c.id);
    }
    for (const w of pasted.wires) {
      this.project.wires.push(w);
      this.selectedWireIds.add(w.id);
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
    const rot = ((comp.rotation % 360) + 360) % 360;
    const rad = (rot * Math.PI) / 180;
    const isOrtho = Math.abs(rot % 90) < 1e-4;
    const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
    const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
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
      const b = getCompBodyRect(comp);
      if (wx >= b.minX && wx <= b.maxX && wy >= b.minY && wy <= b.maxY) return comp;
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
