import type { Component } from '../types/circuit';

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
    case 'diac':
      return { cx: 0, cy: 0, halfW: 15, halfH: 14 };
    case 'scr':
    case 'gto':
    case 'triac':
      return { cx: 0, cy: 0, halfW: 18, halfH: 18 };
    case 'bjt_npn':
    case 'bjt_pnp':
    case 'jfet_n':
    case 'jfet_p':
    case 'mosfet_n':
    case 'mosfet_p':
    case 'igbt':
      return { cx: 0, cy: 0, halfW: 21, halfH: 21 };
    case 'opamp':
      return { cx: 0, cy: 0, halfW: 20, halfH: 27 };
    case 'optocoupler':
      return { cx: 0, cy: 0, halfW: 23, halfH: 25 };
    case 'reg_78xx':
    case 'reg_lm317':
      return { cx: 0, cy: 0, halfW: 21, halfH: 17 };
    case 'transformer_1ph':
      return { cx: 0, cy: 0, halfW: 20, halfH: 24 };
    case 'transformer_ct':
      return { cx: 0, cy: 0, halfW: 20, halfH: 42 };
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
