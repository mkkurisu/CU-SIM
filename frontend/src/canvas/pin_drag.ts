import type { Component, Point } from '../types/circuit';

export interface PinDragState {
  mode: 'two_pin' | 'axial';
  comp: Component;
  draggedIdx: number;
  fixedWorld?: Point;
  moved: boolean;
}

export interface PinExitSpec {
  axis: 'x' | 'y';
  sign: -1 | 1;
  minDist: number;
  bodyEdge: number;
}

export function minTwoPinSpan(type: string): number {
  switch (type) {
    case 'contactor_coil':
    case 'timer_coil':
    case 'timer_tof_coil':
    case 'ammeter':
    case 'voltmeter':
    case 'dc_source':
    case 'dc_current_source':
    case 'ac_source':
    case 'pwm_source':
      return 60;
    default:
      return 40;
  }
}

export function snapAngleNearOrtho(deg: number): number {
  const norm = ((deg % 360) + 360) % 360;
  for (const q of [0, 90, 180, 270, 360]) {
    if (Math.abs(norm - q) < 1e-4) return q === 360 ? 0 : q;
  }
  return norm;
}

export function getPinExitSpec(comp: Component, pinIdx: number): PinExitSpec | null {
  if (pinIdx < 0 || pinIdx >= comp.pins.length) return null;
  switch (comp.type) {
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_n':
      return { axis: 'x', sign: 1, minDist: 20, bodyEdge: 8 };
    case 'ground_pe':
    case 'gnd':
      return { axis: 'y', sign: -1, minDist: 20, bodyEdge: 2 };
    case 'src_3ph':
      return { axis: 'y', sign: 1, minDist: 40, bodyEdge: 20 };
    case 'motor_3ph':
      return { axis: 'x', sign: -1, minDist: 40, bodyEdge: pinIdx === 1 ? 10 : 24 };
    case 'motor_3ph_6pin':
      if (pinIdx < 3) return { axis: 'y', sign: -1, minDist: 60, bodyEdge: pinIdx === 1 ? 26 : 52 };
      return { axis: 'x', sign: 1, minDist: 60, bodyEdge: pinIdx === 4 ? 26 : 52 };
    case 'contact_3no':
    case 'contact_3nc':
      return { axis: 'x', sign: pinIdx % 2 === 0 ? -1 : 1, minDist: 20, bodyEdge: 14 };
    case 'fuse_3ph':
      return { axis: 'x', sign: pinIdx % 2 === 0 ? -1 : 1, minDist: 20, bodyEdge: 18 };
    case 'thermal_relay':
      return { axis: 'x', sign: pinIdx % 2 === 0 ? -1 : 1, minDist: 40, bodyEdge: 14 };
    case 'cam_switch':
      return { axis: 'x', sign: pinIdx % 2 === 0 ? -1 : 1, minDist: 40, bodyEdge: 22 };
    case 'jog_4pin':
      return { axis: 'x', sign: pinIdx % 2 === 0 ? -1 : 1, minDist: 20, bodyEdge: 14 };
    case 'jog_3pin':
    case 'limit_switch':
      return pinIdx === 0
        ? { axis: 'x', sign: -1, minDist: 40, bodyEdge: 32 }
        : { axis: 'x', sign: 1, minDist: 20, bodyEdge: 14 };
    case 'potentiometer':
      return pinIdx === 0
        ? { axis: 'x', sign: -1, minDist: 40, bodyEdge: 20 }
        : pinIdx === 1
        ? { axis: 'y', sign: -1, minDist: 20, bodyEdge: 14 }
        : { axis: 'x', sign: 1, minDist: 40, bodyEdge: 20 };
    case 'bjt_npn':
    case 'bjt_pnp':
    case 'jfet_n':
    case 'jfet_p':
    case 'mosfet_n':
    case 'mosfet_p':
    case 'igbt': {
      if (pinIdx === 0) return { axis: 'x', sign: -1, minDist: 20, bodyEdge: 16 };
      const relY = comp.pins[pinIdx]?.relY ?? 0;
      const isP = comp.type === 'bjt_pnp' || comp.type === 'mosfet_p';
      const sign: -1 | 1 = relY < 0 ? -1 : relY > 0 ? 1 : pinIdx === 1 ? (isP ? 1 : -1) : (isP ? -1 : 1);
      return { axis: 'y', sign, minDist: 40, bodyEdge: 20 };
    }
    case 'scr':
    case 'gto':
    case 'triac': {
      const p = comp.pins[pinIdx];
      if (!p) return null;
      if (Math.abs(p.relX) >= Math.abs(p.relY)) {
        return { axis: 'x', sign: p.relX < 0 ? -1 : 1, minDist: 40, bodyEdge: 18 };
      }
      return { axis: 'y', sign: p.relY < 0 ? -1 : 1, minDist: 20, bodyEdge: 16 };
    }
    case 'opamp': {
      const p = comp.pins[pinIdx];
      if (!p) return null;
      return { axis: 'x', sign: p.relX < 0 ? -1 : 1, minDist: 40, bodyEdge: 18 };
    }
    case 'reg_78xx':
    case 'reg_lm317': {
      const p = comp.pins[pinIdx];
      if (!p) return null;
      if (Math.abs(p.relX) >= Math.abs(p.relY)) {
        return { axis: 'x', sign: p.relX < 0 ? -1 : 1, minDist: 40, bodyEdge: 20 };
      }
      return { axis: 'y', sign: p.relY < 0 ? -1 : 1, minDist: 20, bodyEdge: 16 };
    }
    case 'optocoupler': {
      const p = comp.pins[pinIdx];
      if (!p) return null;
      return { axis: 'x', sign: p.relX < 0 ? -1 : 1, minDist: 40, bodyEdge: 22 };
    }
    case 'transformer_1ph':
    case 'transformer_ct': {
      const p = comp.pins[pinIdx];
      if (!p) return null;
      return { axis: 'x', sign: p.relX < 0 ? -1 : 1, minDist: 40, bodyEdge: 18 };
    }
    default: {
      if (comp.pins.length !== 2) return null;
      const bodyEdge =
        comp.type === 'contactor_coil' || comp.type === 'timer_coil' || comp.type === 'timer_tof_coil'
          ? 21
          : comp.type === 'ammeter' || comp.type === 'voltmeter' || comp.type === 'resistor' || comp.type === 'inductor'
          ? 20
          : comp.type === 'fuse' ||
            comp.type === 'dc_source' ||
            comp.type === 'dc_current_source' ||
            comp.type === 'ac_source' ||
            comp.type === 'pwm_source'
          ? 18
          : comp.type === 'signal_lamp'
          ? 16
          : comp.type === 'push_button' || comp.type === 'push_button_nc' || comp.type === 'emergency_stop' || comp.type === 'buzzer' || comp.type === 'switch_spst'
          ? 14
          : comp.type === 'capacitor'
          ? 5
          : 12;
      return { axis: 'x', sign: pinIdx === 0 ? -1 : 1, minDist: 20, bodyEdge };
    }
  }
}

export function applyTwoPinDrag(
  comp: Component,
  draggedIdx: number,
  fixedWorld: Point,
  snappedWorld: Point
): boolean {
  if (comp.pins.length !== 2) return false;
  const dist = Math.hypot(snappedWorld.x - fixedWorld.x, snappedWorld.y - fixedWorld.y);
  if (dist < minTwoPinSpan(comp.type)) return false;

  const p0 = draggedIdx === 0 ? snappedWorld : fixedWorld;
  const p1 = draggedIdx === 1 ? snappedWorld : fixedWorld;
  comp.x = (p0.x + p1.x) / 2;
  comp.y = (p0.y + p1.y) / 2;
  comp.rotation = snapAngleNearOrtho((Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI);
  if (comp.props) {
    delete comp.props.flipX;
    delete comp.props.flipY;
  }
  comp.pins[0].relX = -dist / 2;
  comp.pins[0].relY = 0;
  comp.pins[1].relX = dist / 2;
  comp.pins[1].relY = 0;
  return true;
}

export function applyAxialPinDrag(
  comp: Component,
  pinIdx: number,
  snappedWorld: Point,
  gridSize = 20
): boolean {
  const spec = getPinExitSpec(comp, pinIdx);
  if (!spec) return false;

  const rot = ((comp.rotation % 360) + 360) % 360;
  const rad = (-rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  const dx = snappedWorld.x - comp.x;
  const dy = snappedWorld.y - comp.y;
  const localX0 = dx * cos - dy * sin;
  const localY0 = dx * sin + dy * cos;
  const localX = comp.props?.flipX ? -localX0 : localX0;
  const localY = comp.props?.flipY ? -localY0 : localY0;

  const pin = comp.pins[pinIdx];
  const raw = spec.axis === 'x' ? localX : localY;
  const snappedAxis = Math.round(raw / gridSize) * gridSize;
  const clamped =
    spec.sign > 0
      ? Math.max(spec.minDist, snappedAxis)
      : Math.min(-spec.minDist, snappedAxis);

  if (spec.axis === 'x') {
    if (pin.relX === clamped) return false;
    pin.relX = clamped;
    return true;
  }
  if (pin.relY === clamped) return false;
  pin.relY = clamped;
  return true;
}
