import type { Component, Point, TickSnapshot, Wire } from '../types/circuit';

export const FIXED_LABELS = new Set(['src_l1', 'src_l2', 'src_l3', 'src_n', 'ground_pe']);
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

export function getCompBounds(compOrType: Component | string): { halfW: number; halfH: number } {
  const type = typeof compOrType === 'string' ? compOrType : compOrType.type;
  const rot = typeof compOrType === 'string' ? 0 : ((compOrType.rotation % 360) + 360) % 360;

  if (type === 'text_note' && typeof compOrType !== 'string') {
    const rawText = String(compOrType.props?.text ?? compOrType.label ?? 'Metin');
    const rawSize = Number(compOrType.props?.fontSize ?? 18);
    const fontSize = Math.min(48, Math.max(10, Number.isFinite(rawSize) ? rawSize : 18));
    const lines = rawText.split(/\r?\n/);
    const maxChars = Math.max(4, ...lines.map((l) => l.length));
    const halfW = Math.max(24, Math.ceil((maxChars * fontSize * 0.62) / 2) + 8);
    const halfH = Math.max(14, Math.ceil((lines.length * fontSize * 1.25) / 2) + 6);
    return { halfW, halfH };
  }

  let halfW = 44;
  let halfH = 28;
  if (type === 'src_3ph') {
    halfW = 56;
    halfH = 42;
  } else if (
    type === 'contact_3no' ||
    type === 'contact_3nc' ||
    type === 'motor_3ph' ||
    type === 'thermal_relay' ||
    type === 'fuse_3ph' ||
    type === 'cam_switch'
  ) {
    halfW = 44;
    halfH = 54;
  } else if (type === 'motor_3ph_6pin') {
    halfW = 62;
    halfH = 62;
  } else if (type === 'jog_4pin' || type === 'jog_3pin') {
    halfW = 44;
    halfH = 34;
  } else if (type === 'scope_probe' || type === 'scope_gnd') {
    halfW = 20;
    halfH = 24;
  }

  if (rot === 90 || rot === 270) {
    return { halfW: halfH, halfH: halfW };
  }
  return { halfW, halfH };
}

export function createInitialTickSnapshot(): TickSnapshot {
  return {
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
    wireCurrents: {},
    wireVoltages: {},
    meterValues: {},
    switchPositions: {},
    shortCircuit: null,
  };
}

export function nextUniqueLabel(baseLabel: string, used: Set<string>): string {
  const match = /^(.*?)(\d+)$/.exec(baseLabel.trim());
  const prefix = match ? match[1] : baseLabel.trim() || 'X';
  let num = match ? parseInt(match[2], 10) + 1 : 2;
  while (used.has(`${prefix}${num}`)) {
    num++;
  }
  return `${prefix}${num}`;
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

  const usedLabels = new Set(existingComponents.map((c) => c.label));
  const labelRemap = new Map<string, string>();
  const clones: Component[] = [];

  for (const src of clipboard.components) {
    const clone = structuredClone(src);
    clone.id = `cmp_${Date.now().toString(36)}_${allocId()}`;
    clone.x += dx;
    clone.y += dy;
    clone.pins = clone.pins.map((p, idx) => ({ ...p, nodeId: `n_${clone.id}_${idx}` }));
    if (!CONTACT_TYPES.has(clone.type) && !FIXED_LABELS.has(clone.type) && clone.type !== 'text_note') {
      const nextLbl = nextUniqueLabel(src.label, usedLabels);
      usedLabels.add(nextLbl);
      if (COIL_AND_THERMAL_TYPES.has(clone.type)) labelRemap.set(src.label, nextLbl);
      clone.label = nextLbl;
    }
    clones.push(clone);
  }

  for (const clone of clones) {
    if (CONTACT_TYPES.has(clone.type)) {
      const mapped = labelRemap.get(clone.label);
      if (mapped) clone.label = mapped;
    }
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
