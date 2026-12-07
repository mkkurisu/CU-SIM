import type { Component, PaletteItem, Point, TickSnapshot, Wire } from '../types/circuit';
import {
  buildComponentId,
  extractDisplayTag,
  extractIdPrefix,
  getIdPrefix,
  nextUniqueLabelForPrefix,
} from './id_utils';

const COIL_MATCH_DEFAULTS: Record<string, string[]> = {
  contact_no: ['contactor_coil', 'timer_coil', 'timer_tof_coil', 'thermal_relay'],
  contact_nc: ['contactor_coil', 'timer_coil', 'timer_tof_coil', 'thermal_relay'],
  contact_3no: ['contactor_coil', 'timer_coil', 'timer_tof_coil'],
  contact_3nc: ['contactor_coil', 'timer_coil', 'timer_tof_coil'],
};

export function pickInitialComponentLabel(item: PaletteItem, existing: Component[]): string {
  if (item.fixedLabel) return item.defaultLabel;
  const targetCoils = COIL_MATCH_DEFAULTS[item.type];
  if (targetCoils) {
    const match = existing.find((c) => targetCoils.includes(c.type));
    return match ? extractDisplayTag(match) : item.defaultLabel;
  }
  const targetPrefix = getIdPrefix(item.type);
  const prefix = item.defaultLabel.replace(/[0-9]+$/, '').toUpperCase();
  const used = new Set(
    existing
      .filter((c) => extractIdPrefix(c.id, c.type) === targetPrefix)
      .map((c) => extractDisplayTag(c))
  );
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export const FIXED_LABELS = new Set(['src_l1', 'src_l2', 'src_l3', 'src_n', 'ground_pe', 'gnd']);
export const COIL_AND_THERMAL_TYPES = new Set([
  'contactor_coil',
  'timer_coil',
  'timer_tof_coil',
  'thermal_relay',
]);
export const CONTACT_TYPES = new Set([
  'contact_no',
  'contact_nc',
  'contact_3no',
  'contact_3nc',
  'timer_contact_no',
  'timer_contact_nc',
]);

export interface BodyRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function getLocalBodyBox(compOrType: Component | string): { cx: number; cy: number; halfW: number; halfH: number } {
  const type = typeof compOrType === 'string' ? compOrType : compOrType.type;
  if (type === 'text_note' && typeof compOrType !== 'string') {
    const rawText = String(compOrType.props?.text ?? compOrType.label ?? 'Metin');
    const rawSize = Number(compOrType.props?.fontSize ?? 18);
    const fontSize = Math.min(48, Math.max(10, Number.isFinite(rawSize) ? rawSize : 18));
    const lines = rawText.split(/\r?\n/);
    const maxChars = Math.max(4, ...lines.map((l) => l.length));
    const halfW = Math.max(20, Math.ceil((maxChars * fontSize * 0.6) / 2) + 6);
    const halfH = Math.max(12, Math.ceil((lines.length * fontSize * 1.2) / 2) + 4);
    return { cx: 0, cy: 0, halfW, halfH };
  }

  switch (type) {
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_n':
      return { cx: -6, cy: 0, halfW: 15, halfH: 15 };
    case 'src_3ph':
      return { cx: 0, cy: -2, halfW: 54, halfH: 22 };
    case 'ground_pe':
    case 'gnd':
      return { cx: 0, cy: 4, halfW: 15, halfH: 10 };
    case 'dc_source':
    case 'dc_current_source':
    case 'ac_source':
    case 'pwm_source':
      return { cx: 0, cy: 0, halfW: 19, halfH: 19 };
    case 'potentiometer':
      return { cx: 0, cy: -3, halfW: 22, halfH: 18 };
    case 'capacitor':
      return { cx: 0, cy: 0, halfW: 12, halfH: 16 };
    case 'inductor':
      return { cx: 0, cy: 0, halfW: 21, halfH: 12 };
    case 'diode':
    case 'zener_diode':
    case 'led':
      return { cx: 0, cy: 0, halfW: 15, halfH: 14 };
    case 'bjt_npn':
    case 'bjt_pnp':
    case 'jfet_n':
    case 'jfet_p':
    case 'mosfet_n':
    case 'mosfet_p':
      return { cx: 0, cy: 0, halfW: 21, halfH: 21 };
    case 'switch_spst':
      return { cx: 0, cy: 0, halfW: 16, halfH: 14 };
    case 'motor_3ph':
      return { cx: 16, cy: 0, halfW: 26, halfH: 26 };
    case 'motor_3ph_6pin':
      return { cx: 0, cy: 0, halfW: 27, halfH: 27 };
    case 'contactor_coil':
    case 'timer_coil':
    case 'timer_tof_coil':
      return { cx: 0, cy: 0, halfW: 21, halfH: 19 };
    case 'ammeter':
    case 'voltmeter':
      return { cx: 0, cy: 0, halfW: 21, halfH: 21 };
    case 'signal_lamp':
      return { cx: 0, cy: 0, halfW: 18, halfH: 18 };
    case 'buzzer':
      return { cx: 0, cy: -2, halfW: 16, halfH: 16 };
    case 'fuse':
    case 'resistor':
      return { cx: 0, cy: 0, halfW: 20, halfH: 11 };
    case 'emergency_stop':
      return { cx: 0, cy: -6, halfW: 18, halfH: 20 };
    case 'jog_4pin':
    case 'jog_3pin':
      return { cx: 0, cy: 0, halfW: 20, halfH: 32 };
    case 'limit_switch':
      return { cx: 0, cy: -5, halfW: 22, halfH: 40 };
    case 'contact_3no':
    case 'contact_3nc':
    case 'fuse_3ph':
      return { cx: 0, cy: 0, halfW: 20, halfH: 48 };
    case 'thermal_relay':
      return { cx: 0, cy: 0, halfW: 26, halfH: 52 };
    case 'cam_switch':
      return { cx: 0, cy: 0, halfW: 23, halfH: 48 };
    default:
      return { cx: 0, cy: 0, halfW: 18, halfH: 16 };
  }
}

export function getCompBodyRect(comp: Component): BodyRect {
  const rot = ((comp.rotation % 360) + 360) % 360;
  const box = getLocalBodyBox(comp);
  const cx = comp.props?.flipX ? -box.cx : box.cx;
  const cy = comp.props?.flipY ? -box.cy : box.cy;
  const { halfW, halfH } = box;
  const rad = (rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  const rcx = cx * cos - cy * sin;
  const rcy = cx * sin + cy * cos;
  const rw = halfW * Math.abs(cos) + halfH * Math.abs(sin);
  const rh = halfW * Math.abs(sin) + halfH * Math.abs(cos);
  return {
    minX: comp.x + rcx - rw, minY: comp.y + rcy - rh,
    maxX: comp.x + rcx + rw, maxY: comp.y + rcy + rh,
  };
}

export function getCompBounds(compOrType: Component | string): { halfW: number; halfH: number } {
  const rot = typeof compOrType === 'string' ? 0 : ((compOrType.rotation % 360) + 360) % 360;
  const { halfW, halfH } = getLocalBodyBox(compOrType);
  const rad = (rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  return {
    halfW: halfW * Math.abs(cos) + halfH * Math.abs(sin),
    halfH: halfW * Math.abs(sin) + halfH * Math.abs(cos),
  };
}

export function createInitialTickSnapshot(): TickSnapshot {
  return {
    status: 'idle',
    tick: 0,
    simTime: 0,
    speed: 1,
    pinStates: {},
    wireTypes: {},
    wireNodeIds: {},
    pinNodeIds: {},
    componentStates: {},
    motorDirections: {},
    timerProgress: {},
    thermalHeat: {},
    trippedDevices: {},
    activeWires: {},
    wireCurrents: {},
    wireVoltages: {},
    meterValues: {},
    switchPositions: {},
    shortCircuit: null,
  };
}

export function createTextComponent(id: string, x: number, y: number, isLight: boolean): Component {
  return {
    id,
    type: 'text_note',
    domain: 'annotation',
    label: 'Metin',
    x,
    y,
    rotation: 0,
    props: {
      text: 'Metin',
      fontSize: 18,
      color: isLight ? '#0f172a' : '#f1f5f9',
    },
    pins: [],
  };
}

export function cloneClipboardToWorld(
  clipboard: { components: Component[]; wires: Wire[] },
  existingComponents: Component[],
  targetWorld: Point,
  allocId: () => number
): { components: Component[]; wires: Wire[] } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of clipboard.components) { xs.push(c.x); ys.push(c.y); }
  for (const w of clipboard.wires) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); }
  if (xs.length === 0) return null;

  const centerX = Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) / 20) * 20;
  const centerY = Math.round(((Math.min(...ys) + Math.max(...ys)) / 2) / 20) * 20;
  const dx = targetWorld.x - centerX;
  const dy = targetWorld.y - centerY;

  const existingIds = new Set(existingComponents.map((c) => c.id));
  const extraUsedByPrefix = new Map<string, Set<string>>();
  const labelRemap = new Map<string, string>();
  const clones: Component[] = [];

  for (const src of clipboard.components) {
    const clone = structuredClone(src);
    clone.domain = src.domain || 'electromechanical';
    clone.x += dx;
    clone.y += dy;

    if (!CONTACT_TYPES.has(clone.type) && !FIXED_LABELS.has(clone.type) && clone.type !== 'text_note') {
      const prefix = getIdPrefix(clone.type);
      let extraSet = extraUsedByPrefix.get(prefix);
      if (!extraSet) {
        extraSet = new Set<string>();
        extraUsedByPrefix.set(prefix, extraSet);
      }
      const srcTag = extractDisplayTag(src);
      const nextLbl = nextUniqueLabelForPrefix(srcTag, clone.type, existingComponents, extraSet);
      extraSet.add(nextLbl);
      if (COIL_AND_THERMAL_TYPES.has(clone.type)) labelRemap.set(srcTag, nextLbl);
      clone.label = nextLbl;
    }
    if (clone.type === 'potentiometer') {
      clone.props = clone.props || {};
      const curSliders = Array.isArray(clone.props.sliders) ? clone.props.sliders : [];
      const hasWiper = curSliders.some(
        (s) => s === 'wiperPos' || (s && typeof s === 'object' && (s as { key?: string }).key === 'wiperPos')
      );
      if (!hasWiper) {
        clone.props.sliders = [...curSliders, { key: 'wiperPos', min: 0, max: 100 }];
      }
    }
    clones.push(clone);
  }

  for (const clone of clones) {
    if (CONTACT_TYPES.has(clone.type)) {
      const tag = extractDisplayTag(clone);
      clone.label = labelRemap.get(tag) || tag;
    }
    clone.id = buildComponentId(clone.type, clone.label, existingIds);
    existingIds.add(clone.id);
    clone.pins = clone.pins.map((p, idx) => ({ ...p, nodeId: `n_${clone.id}_${idx}` }));
  }

  const wires = clipboard.wires.map((srcW) => ({
    id: `w_${Date.now().toString(36)}_${allocId()}`,
    x1: srcW.x1 + dx,
    y1: srcW.y1 + dy,
    x2: srcW.x2 + dx,
    y2: srcW.y2 + dy,
  }));

  return { components: clones, wires };
}
