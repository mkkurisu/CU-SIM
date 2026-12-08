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

import { getCompBodyRect, getCompBounds, type BodyRect } from './comp_bounds';

export { getCompBodyRect, getCompBounds, type BodyRect };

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
