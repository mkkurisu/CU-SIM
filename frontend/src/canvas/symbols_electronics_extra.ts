import type { Component, SymbolStandard } from '../types/circuit';
import { drawAnalogSymbol } from './symbols_analog';
import { drawPowerSymbol } from './symbols_power';
import { drawSemiconductorSymbol } from './symbols_semiconductors';

export function drawExtraElectronicsSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
  opts: { active: boolean; isLight: boolean; halfLen: number; semiRegion?: string; semiOverload?: boolean }
): boolean {
  if (
    drawSemiconductorSymbol(ctx, comp, standard, opts) ||
    drawPowerSymbol(ctx, comp, opts) ||
    drawAnalogSymbol(ctx, comp, opts)
  ) {
    return true;
  }
  const hl = opts.halfLen;
  switch (comp.type) {
    case 'dc_current_source':
      drawDcCurrentSource(ctx, standard, opts.isLight, hl);
      return true;
    case 'pwm_source':
      drawPwmSource(ctx, comp, opts.isLight, hl);
      return true;
    case 'potentiometer':
      drawPotentiometer(ctx, comp, standard, opts.isLight);
      return true;
    default:
      return false;
  }
}

function drawDcCurrentSource(
  ctx: CanvasRenderingContext2D,
  standard: SymbolStandard,
  isLight: boolean,
  hl: number
): void {
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = isLight ? '#0284c7' : '#38bdf8';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2;

  if (standard === 'IEC' || standard === 'DIN') {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 18);
    ctx.stroke();
    // Directional arrow along top inside circle pointing toward '+' (pin 0 at -hl)
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.lineTo(-10, -7);
    ctx.stroke();
    drawLeftHead(ctx, -10, -7, 4.5);
  } else {
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-10, 0);
    ctx.stroke();
    drawLeftHead(ctx, -10, 0, 5);
  }
  ctx.restore();
}

function drawLeftHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX + size + 1, tipY - size * 0.7);
  ctx.lineTo(tipX + size + 1, tipY + size * 0.7);
  ctx.closePath();
  ctx.fill();
}

function drawPwmSource(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  isLight: boolean,
  hl: number
): void {
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const rawDuty = typeof comp.props?.dutyCycle === 'number' ? comp.props.dutyCycle : 50;
  const duty = Math.min(0.9, Math.max(0.1, rawDuty / 100));
  const hiW = 14 * duty;
  const xRise = -7;
  const xFall = xRise + hiW;

  ctx.save();
  ctx.rotate((-comp.rotation * Math.PI) / 180);
  ctx.strokeStyle = isLight ? '#d97706' : '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, 5);
  ctx.lineTo(xRise, 5);
  ctx.lineTo(xRise, -6);
  ctx.lineTo(xFall, -6);
  ctx.lineTo(xFall, 5);
  ctx.lineTo(11, 5);
  ctx.stroke();
  ctx.restore();
}

function drawPotentiometer(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
  isLight: boolean
): void {
  const xA = comp.pins[0]?.relX ?? -40;
  const yW = comp.pins[1]?.relY ?? -40;
  const xB = comp.pins[2]?.relX ?? 40;
  const rawWp = typeof comp.props?.wiperPos === 'number' ? comp.props.wiperPos : 0.5;
  const wp = Math.min(1, Math.max(0, rawWp > 1 ? rawWp / 100 : rawWp));
  const wiperX = -14 + 28 * wp;

  // End leads
  ctx.beginPath();
  ctx.moveTo(xA, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(xB, 0);
  ctx.stroke();

  // Body (ANSI zigzag vs DIN/IEC box)
  if (standard === 'ANSI') {
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-15, -8);
    ctx.lineTo(-5, 8);
    ctx.lineTo(5, -8);
    ctx.lineTo(15, 8);
    ctx.lineTo(20, 0);
    ctx.stroke();
  } else {
    ctx.fillRect(-20, -7, 40, 14);
    ctx.strokeRect(-20, -7, 40, 14);
  }

  // Wiper lead & arrow
  ctx.save();
  ctx.strokeStyle = isLight ? '#0284c7' : '#38bdf8';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(0, yW);
  ctx.lineTo(0, -18);
  ctx.lineTo(wiperX, -18);
  ctx.lineTo(wiperX, -9);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(wiperX, -7);
  ctx.lineTo(wiperX - 4, -13);
  ctx.lineTo(wiperX + 4, -13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
