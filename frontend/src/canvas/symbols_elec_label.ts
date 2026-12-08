import type { Component } from '../types/circuit';
import type { ExtraDrawState } from './symbols_common';
import { drawPowerAnalogSubLabel } from './symbols_power_labels';

export function drawElectronicsSubLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState,
  valX: number,
  valY: number,
  subCol: string
): boolean {
  switch (comp.type) {
    case 'dc_source': {
      const v = formatVal(numProp(comp, 'voltage', 5));
      const rInt = numProp(comp, 'rInt', 0);
      ctx.fillStyle = subCol;
      ctx.fillText(rInt > 0 ? `${v}V • ${formatVal(rInt)}Ω` : `${v}V`, valX, valY);
      return true;
    }
    case 'dc_current_source':
      ctx.fillStyle = subCol;
      ctx.fillText(formatAmpShort(numProp(comp, 'current', 0.01)), valX, valY);
      return true;
    case 'ac_source':
      ctx.fillStyle = subCol;
      ctx.fillText(
        `${formatVal(numProp(comp, 'voltageRms', 12))}V • ${formatVal(numProp(comp, 'frequency', 50))}Hz`,
        valX,
        valY
      );
      return true;
    case 'pwm_source': {
      const vh = formatVal(numProp(comp, 'vHigh', 5));
      const freq = formatVal(numProp(comp, 'frequency', 100));
      const duty = Math.round(numProp(comp, 'dutyCycle', 50));
      ctx.fillStyle = subCol;
      ctx.fillText(`${vh}V • ${freq}Hz • %${duty}`, valX, valY);
      return true;
    }
    case 'potentiometer': {
      const ohms = numProp(comp, 'ohms', 10000);
      ctx.fillStyle = subCol;
      ctx.fillText(formatOhmsShort(ohms), valX, valY);
      return true;
    }
    case 'capacitor':
      ctx.fillStyle = subCol;
      ctx.fillText(formatCap(numProp(comp, 'capacitance', 100e-6)), valX, valY);
      return true;
    case 'inductor':
      ctx.fillStyle = subCol;
      ctx.fillText(formatInd(numProp(comp, 'inductance', 10e-3)), valX, valY);
      return true;
    case 'diode': {
      const m = String(comp.props?.diodeModel || 'shockley');
      ctx.fillStyle = extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(m === 'ideal' ? 'İdeal' : `Vf ${formatVal(numProp(comp, 'forwardVoltage', 0.7))}V`, valX, valY);
      return true;
    }
    case 'zener_diode': {
      const vz = formatVal(numProp(comp, 'zenerVoltage', 5.1));
      ctx.fillStyle = extra.semiOverload ? '#ef4444' : extra.semiRegion === 'Zener Regülasyon' ? '#f59e0b' : extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(`${vz}V`, valX, valY);
      return true;
    }
    case 'bjt_npn':
    case 'bjt_pnp': {
      const beta = Math.round(numProp(comp, 'beta', 100));
      ctx.fillStyle = extra.semiOverload ? '#ef4444' : extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(`β=${beta}`, valX, valY);
      return true;
    }
    case 'jfet_n':
    case 'jfet_p': {
      const idssMa = formatVal(numProp(comp, 'idss', 0.008) * 1000);
      ctx.fillStyle = extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(`${idssMa}mA`, valX, valY);
      return true;
    }
    case 'mosfet_n':
    case 'mosfet_p': {
      const isDep = String(comp.props?.mosfetMode || 'enhancement') === 'depletion';
      ctx.fillStyle = extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(isDep ? 'D-MOS' : 'E-MOS', valX, valY);
      return true;
    }
    case 'led': {
      const br = Math.round((extra.ledBrightness ?? 0) * 100);
      ctx.fillStyle = extra.simActive && br > 0 ? '#22c55e' : subCol;
      ctx.fillText(extra.simActive ? `%${br}` : `Vf ${formatVal(numProp(comp, 'forwardVoltage', 2.0))}V`, valX, valY);
      return true;
    }
    case 'switch_spst': {
      const closed = extra.simActive ? extra.active : Boolean(comp.props?.closed);
      ctx.fillStyle = closed ? '#22c55e' : subCol;
      ctx.fillText(closed ? 'KAPALI' : 'AÇIK', valX, valY);
      return true;
    }
    default:
      return drawPowerAnalogSubLabel(ctx, comp, extra, valX, valY, subCol);
  }
}

export function formatCap(f: number): string {
  if (f >= 1e-3) return `${formatVal(f * 1e3)}mF`;
  if (f >= 1e-6) return `${formatVal(f * 1e6)}µF`;
  if (f >= 1e-9) return `${formatVal(f * 1e9)}nF`;
  return `${formatVal(f * 1e12)}pF`;
}

export function formatInd(h: number): string {
  if (h >= 1) return `${formatVal(h)}H`;
  if (h >= 1e-3) return `${formatVal(h * 1e3)}mH`;
  return `${formatVal(h * 1e6)}µH`;
}

export function formatAmpShort(a: number): string {
  const n = Math.abs(a) < 1e-12 ? 0 : a;
  const abs = Math.abs(n);
  if (abs >= 1e3) return `${cleanFixed(n / 1e3, 2)} kA`;
  if (abs > 0 && abs < 1e-3) return `${cleanFixed(n * 1e6, 1)} µA`;
  if (abs > 0 && abs < 1) return `${cleanFixed(n * 1e3, 2)} mA`;
  return `${cleanFixed(n, 3)} A`;
}

export function formatVoltShort(v: number): string {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${cleanFixed(n / 1e6, 2)} MV`;
  if (abs >= 1e3) return `${cleanFixed(n / 1e3, 2)} kV`;
  if (abs > 0 && abs < 1) return `${cleanFixed(n * 1e3, 1)} mV`;
  return `${cleanFixed(n, 2)} V`;
}

export function formatPowerShort(w: number): string {
  const n = Math.abs(w) < 1e-12 ? 0 : w;
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${cleanFixed(n / 1e6, 2)} MW`;
  if (abs >= 1e3) return `${cleanFixed(n / 1e3, 2)} kW`;
  if (abs > 0 && abs < 1e-3) return `${cleanFixed(n * 1e6, 1)} µW`;
  if (abs > 0 && abs < 1) return `${cleanFixed(n * 1e3, 2)} mW`;
  return `${cleanFixed(n, 2)} W`;
}

export function formatOhmsShort(ohms: number): string {
  if (ohms >= 1_000_000) return `${formatVal(ohms / 1_000_000)}MΩ`;
  if (ohms >= 1_000) return `${formatVal(ohms / 1_000)}kΩ`;
  if (ohms < 1) return `${formatVal(ohms * 1000)}mΩ`;
  return `${formatVal(ohms)}Ω`;
}

function numProp(comp: Component, key: string, fallback: number): number {
  const raw = comp.props?.[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function cleanFixed(v: number, dec: number): string {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const s = n.toFixed(dec);
  return /^-[0.]+$/.test(s) ? s.slice(1) : s;
}

function formatVal(v: number): string {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const out = Number(n.toFixed(2));
  return (Object.is(out, -0) ? 0 : out).toString();
}

export function drawSemiPinLetters(ctx: CanvasRenderingContext2D, comp: Component, isLight: boolean): void {
  if (comp.pins.length < 3) return;
  const isBjt = comp.type === 'bjt_npn' || comp.type === 'bjt_pnp';
  const fallback = isBjt ? ['B', 'C', 'E'] : ['G', 'D', 'S'];
  const rot = ((comp.rotation % 360) + 360) % 360;
  const rad = (rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  const fx = comp.props?.flipX ? -1 : 1;
  const fy = comp.props?.flipY ? -1 : 1;

  ctx.save();
  ctx.font = '700 9.5px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isLight ? '#475569' : '#94a3b8';

  for (let i = 0; i < 3; i++) {
    const pin = comp.pins[i];
    const lbl = pin.name || fallback[i];
    const lx = i === 0 ? Math.min(-26, Math.max((pin.relX ?? -40) + 10, -32)) : 10;
    const sign = (pin.relY ?? 0) < 0 ? -1 : 1;
    const ly = i === 0 ? -9 : sign * 30;
    const sx = lx * fx;
    const sy = ly * fy;
    ctx.fillText(lbl, comp.x + sx * cos - sy * sin, comp.y + sx * sin + sy * cos);
  }
  ctx.restore();
}
