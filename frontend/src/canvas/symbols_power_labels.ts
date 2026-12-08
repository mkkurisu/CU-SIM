import type { Component } from '../types/circuit';
import type { ExtraDrawState } from './symbols_common';

export const POWER_ANALOG_TYPES = new Set([
  'scr', 'gto', 'diac', 'triac', 'igbt',
  'transformer_1ph', 'transformer_ct', 'opamp', 'optocoupler', 'reg_78xx', 'reg_lm317',
]);

const PIN_LETTER_OFFSETS: Record<string, Array<{ lx: number; ly: number }>> = {
  scr: [{ lx: 10, ly: -30 }, { lx: 10, ly: 30 }, { lx: -30, ly: 10 }],
  gto: [{ lx: 10, ly: -30 }, { lx: 10, ly: 30 }, { lx: -30, ly: 10 }],
  triac: [{ lx: 12, ly: -30 }, { lx: 12, ly: 30 }, { lx: -30, ly: 10 }],
  igbt: [{ lx: -30, ly: -9 }, { lx: 10, ly: -30 }, { lx: 10, ly: 30 }],
  opamp: [{ lx: -30, ly: -29 }, { lx: -30, ly: 29 }, { lx: 30, ly: -10 }],
  optocoupler: [{ lx: -32, ly: -29 }, { lx: -32, ly: 29 }, { lx: 32, ly: -29 }, { lx: 32, ly: 29 }],
  reg_78xx: [{ lx: -31, ly: -9 }, { lx: 12, ly: 31 }, { lx: 31, ly: -9 }],
  reg_lm317: [{ lx: -31, ly: -9 }, { lx: 14, ly: 31 }, { lx: 31, ly: -9 }],
  transformer_1ph: [{ lx: -32, ly: -29 }, { lx: -32, ly: 29 }, { lx: 32, ly: -29 }, { lx: 32, ly: 29 }],
  transformer_ct: [
    { lx: -32, ly: -29 }, { lx: -32, ly: 29 },
    { lx: 32, ly: -49 }, { lx: 32, ly: -9 }, { lx: 32, ly: 49 },
  ],
};

export function drawPowerAnalogPinLetters(ctx: CanvasRenderingContext2D, comp: Component, isLight: boolean): void {
  const specs = PIN_LETTER_OFFSETS[comp.type];
  if (!specs) return;
  const rot = ((comp.rotation % 360) + 360) % 360;
  const rad = (rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  const fx = comp.props?.flipX ? -1 : 1;
  const fy = comp.props?.flipY ? -1 : 1;

  ctx.save();
  ctx.font = '700 9px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isLight ? '#475569' : '#94a3b8';

  for (let i = 0; i < Math.min(comp.pins.length, specs.length); i++) {
    const lbl = comp.pins[i].name;
    if (!lbl) continue;
    // OpAmp already renders crisp '-' and '+' inside its triangle body; only draw OUT externally.
    if (comp.type === 'opamp' && i < 2) continue;
    const sx = specs[i].lx * fx;
    const sy = specs[i].ly * fy;
    ctx.fillText(lbl, comp.x + sx * cos - sy * sin, comp.y + sx * sin + sy * cos);
  }
  ctx.restore();
}

export function computePowerAnalogLabelPos(
  comp: Component,
  rot: number,
  vertical: boolean,
  fx: number,
  fy: number
): { dx: number; dy: number; align: CanvasTextAlign; valX: number; valY: number; valAlign: CanvasTextAlign } | null {
  if (!POWER_ANALOG_TYPES.has(comp.type)) return null;

  if (comp.type === 'diac') {
    if (vertical) {
      return { dx: 22, dy: -5, align: 'left', valX: comp.x + 22, valY: comp.y + 10, valAlign: 'left' };
    }
    return { dx: 0, dy: -22, align: 'center', valX: comp.x, valY: comp.y + 28, valAlign: 'center' };
  }

  if (comp.type === 'igbt') {
    if (!vertical) {
      const s = (rot === 0 ? 1 : -1) * fx;
      const dx = 28 * s;
      return { dx, dy: -5, align: s > 0 ? 'left' : 'right', valX: comp.x + dx, valY: comp.y + 10, valAlign: s > 0 ? 'left' : 'right' };
    }
    const s = (rot === 90 ? 1 : -1) * fx;
    return { dx: 0, dy: s > 0 ? 36 : -40, align: 'center', valX: comp.x, valY: comp.y + (s > 0 ? 50 : -26), valAlign: 'center' };
  }

  if (comp.type === 'scr' || comp.type === 'gto' || comp.type === 'triac') {
    if (!vertical) {
      const s = (rot === 0 ? 1 : -1) * fx;
      const dx = 20 * s;
      return { dx, dy: -5, align: s > 0 ? 'left' : 'right', valX: comp.x + dx, valY: comp.y + 10, valAlign: s > 0 ? 'left' : 'right' };
    }
    const s = (rot === 90 ? 1 : -1) * fx;
    return { dx: 0, dy: s > 0 ? 32 : -36, align: 'center', valX: comp.x, valY: comp.y + (s > 0 ? 46 : -22), valAlign: 'center' };
  }

  if (comp.type === 'reg_78xx' || comp.type === 'reg_lm317') {
    const rad = (rot * Math.PI) / 180;
    const by = Math.round(fy * Math.cos(rad));
    const bx = Math.round(-fy * Math.sin(rad));
    if (Math.abs(by) >= Math.abs(bx)) {
      const dy = by > 0 ? -24 : 28;
      return { dx: 0, dy, align: 'center', valX: comp.x, valY: comp.y + dy + (by > 0 ? -13 : 14), valAlign: 'center' };
    }
    const side = bx > 0 ? -24 : 24;
    const align: CanvasTextAlign = bx > 0 ? 'right' : 'left';
    return { dx: side, dy: -5, align, valX: comp.x + side, valY: comp.y + 10, valAlign: align };
  }

  if (comp.type === 'transformer_ct') {
    if (vertical) {
      return { dx: 50, dy: -5, align: 'left', valX: comp.x + 50, valY: comp.y + 10, valAlign: 'left' };
    }
    return { dx: 0, dy: -46, align: 'center', valX: comp.x, valY: comp.y + 56, valAlign: 'center' };
  }

  // transformer_1ph, opamp, optocoupler
  if (vertical) {
    return { dx: 34, dy: -5, align: 'left', valX: comp.x + 34, valY: comp.y + 10, valAlign: 'left' };
  }
  return { dx: 0, dy: -32, align: 'center', valX: comp.x, valY: comp.y + 40, valAlign: 'center' };
}

export function drawPowerAnalogSubLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState,
  valX: number,
  valY: number,
  subCol: string
): boolean {
  const p = comp.props || {};
  const n = (k: string, fb: number) => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? (p[k] as number) : fb);
  const actCol = extra.semiOverload ? '#ef4444' : extra.simActive && extra.active ? '#22c55e' : subCol;

  switch (comp.type) {
    case 'scr':
    case 'triac':
      ctx.fillStyle = actCol;
      ctx.fillText(`Ig ${Math.round(n('triggerI', 0.01) * 1000)}mA`, valX, valY);
      return true;
    case 'gto':
      ctx.fillStyle = actCol;
      ctx.fillText(`Goff=${+n('turnOffGain', 4).toFixed(1)}`, valX, valY);
      return true;
    case 'diac':
      ctx.fillStyle = actCol;
      ctx.fillText(`Vbo ${+n('vbo', 32).toFixed(1)}V`, valX, valY);
      return true;
    case 'igbt':
      ctx.fillStyle = actCol;
      ctx.fillText(`Vt ${+n('vt', 4).toFixed(1)}V`, valX, valY);
      return true;
    case 'transformer_1ph':
    case 'transformer_ct':
      ctx.fillStyle = subCol;
      ctx.fillText(`${+n('turnsRatio', 10).toFixed(2)}:1`, valX, valY);
      return true;
    case 'opamp':
      ctx.fillStyle = extra.semiRegion?.includes('Doyum') ? '#f59e0b' : subCol;
      ctx.fillText(`${+n('vNeg', -15).toFixed(0)}/${+n('vPos', 15).toFixed(0)}V`, valX, valY);
      return true;
    case 'optocoupler':
      ctx.fillStyle = actCol;
      ctx.fillText(`CTR ${Math.round(n('ctr', 1) * 100)}%`, valX, valY);
      return true;
    case 'reg_78xx':
      ctx.fillStyle = extra.semiOverload ? '#ef4444' : extra.semiRegion === 'Dropout' ? '#f59e0b' : actCol;
      ctx.fillText(`${+n('vOut', 5).toFixed(1)}V`, valX, valY);
      return true;
    case 'reg_lm317':
      ctx.fillStyle = extra.semiOverload ? '#ef4444' : extra.semiRegion === 'Dropout' ? '#f59e0b' : actCol;
      ctx.fillText(`Vref ${+n('vRef', 1.25).toFixed(2)}V`, valX, valY);
      return true;
    default:
      return false;
  }
}
