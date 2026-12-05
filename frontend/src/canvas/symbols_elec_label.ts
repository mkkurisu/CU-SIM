import type { Component } from '../types/circuit';
import type { ExtraDrawState } from './symbols_common';

export function drawElectronicsSubLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState,
  valX: number,
  valY: number,
  subCol: string
): boolean {
  switch (comp.type) {
    case 'dc_source':
      ctx.fillStyle = subCol;
      ctx.fillText(`${formatVal(numProp(comp, 'voltage', 5))}V`, valX, valY);
      return true;
    case 'ac_source':
      ctx.fillStyle = subCol;
      ctx.fillText(
        `${formatVal(numProp(comp, 'voltageRms', 12))}V • ${formatVal(numProp(comp, 'frequency', 50))}Hz`,
        valX,
        valY
      );
      return true;
    case 'capacitor':
      ctx.fillStyle = subCol;
      ctx.fillText(formatCap(numProp(comp, 'capacitance', 100e-6)), valX, valY);
      return true;
    case 'inductor':
      ctx.fillStyle = subCol;
      ctx.fillText(formatInd(numProp(comp, 'inductance', 10e-3)), valX, valY);
      return true;
    case 'diode':
      ctx.fillStyle = extra.simActive && extra.active ? '#22c55e' : subCol;
      ctx.fillText(`Vf ${formatVal(numProp(comp, 'forwardVoltage', 0.7))}V`, valX, valY);
      return true;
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
      return false;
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
  const abs = Math.abs(a);
  if (abs > 0 && abs < 1e-3) return `${(a * 1e6).toFixed(1)} µA`;
  if (abs > 0 && abs < 1) return `${(a * 1e3).toFixed(2)} mA`;
  return `${a.toFixed(3)} A`;
}

export function formatVoltShort(v: number): string {
  const abs = Math.abs(v);
  if (abs > 0 && abs < 1) return `${(v * 1e3).toFixed(1)} mV`;
  return `${v.toFixed(2)} V`;
}

function numProp(comp: Component, key: string, fallback: number): number {
  const raw = comp.props?.[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function formatVal(v: number): string {
  return Number(v.toFixed(2)).toString();
}
