import type { Component } from '../types/circuit';
import type { SemiDrawOpts } from './symbols_semiconductors';

export function drawPowerSymbol(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): boolean {
  switch (comp.type) {
    case 'scr':
      drawThyristor(ctx, comp, false, opts);
      return true;
    case 'gto':
      drawThyristor(ctx, comp, true, opts);
      return true;
    case 'diac':
      drawDIAC(ctx, opts);
      return true;
    case 'triac':
      drawTRIAC(ctx, comp, opts);
      return true;
    case 'igbt':
      drawIGBT(ctx, comp, opts);
      return true;
    default:
      return false;
  }
}

function semiAccent(opts: SemiDrawOpts): string | null {
  if (opts.semiOverload) return '#ef4444';
  if (opts.semiRegion === 'Doyum') return '#38bdf8';
  if (opts.active) return '#22c55e';
  return null;
}

function drawArrowHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, dx: number, dy: number, size: number): void {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - ux * size + px * size * 0.58, tipY - uy * size + py * size * 0.58);
  ctx.lineTo(tipX - ux * size - px * size * 0.58, tipY - uy * size - py * size * 0.58);
  ctx.closePath();
  ctx.fill();
}

function drawThyristor(ctx: CanvasRenderingContext2D, comp: Component, isGto: boolean, opts: SemiDrawOpts): void {
  const yA = comp.pins[0]?.relY ?? -40;
  const yK = comp.pins[1]?.relY ?? 40;
  const xG = comp.pins[2]?.relX ?? -40;
  const yG = comp.pins[2]?.relY ?? 20;

  ctx.beginPath();
  ctx.moveTo(0, yA);
  ctx.lineTo(0, -10);
  ctx.moveTo(0, 10);
  ctx.lineTo(0, yK);
  ctx.moveTo(xG, yG);
  ctx.lineTo(-16, yG);
  ctx.lineTo(-6, 10);
  ctx.stroke();

  const hi = semiAccent(opts);
  ctx.save();
  ctx.fillStyle = hi ?? (opts.isLight ? '#e2e8f0' : '#334155');
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(10, -10);
  ctx.lineTo(0, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 2.4;
  if (hi) ctx.strokeStyle = hi;
  ctx.beginPath();
  ctx.moveTo(-11, 10);
  ctx.lineTo(11, 10);
  ctx.stroke();

  if (isGto) {
    // Dual opposing arrows on the gate branch indicate turn-on and turn-off capability
    ctx.lineWidth = 1.4;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(-24, yG - 4);
    ctx.lineTo(-14, yG - 4);
    ctx.moveTo(-24, yG + 4);
    ctx.lineTo(-14, yG + 4);
    ctx.stroke();
    drawArrowHead(ctx, -13, yG - 4, 1, 0, 4);
    drawArrowHead(ctx, -25, yG + 4, -1, 0, 4);
  }
  ctx.restore();
}

function drawDIAC(ctx: CanvasRenderingContext2D, opts: SemiDrawOpts): void {
  const hl = opts.halfLen;
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  const hi = semiAccent(opts);
  ctx.save();
  ctx.fillStyle = hi ?? (opts.isLight ? '#e2e8f0' : '#334155');
  // Upper triangle pointing right
  ctx.beginPath();
  ctx.moveTo(-9, -10);
  ctx.lineTo(-9, -1);
  ctx.lineTo(9, -5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Lower triangle pointing left
  ctx.beginPath();
  ctx.moveTo(9, 1);
  ctx.lineTo(9, 10);
  ctx.lineTo(-9, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 2.2;
  if (hi) ctx.strokeStyle = hi;
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.moveTo(10, -11);
  ctx.lineTo(10, 11);
  ctx.stroke();
  ctx.restore();
}

function drawTRIAC(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const yMT2 = comp.pins[0]?.relY ?? -40;
  const yMT1 = comp.pins[1]?.relY ?? 40;
  const xG = comp.pins[2]?.relX ?? -40;
  const yG = comp.pins[2]?.relY ?? 20;

  ctx.beginPath();
  ctx.moveTo(0, yMT2);
  ctx.lineTo(0, -10);
  ctx.moveTo(0, 10);
  ctx.lineTo(0, yMT1);
  ctx.moveTo(xG, yG);
  ctx.lineTo(-18, yG);
  ctx.lineTo(-8, 10);
  ctx.stroke();

  const hi = semiAccent(opts);
  ctx.save();
  ctx.fillStyle = hi ?? (opts.isLight ? '#e2e8f0' : '#334155');
  // Left triangle pointing down
  ctx.beginPath();
  ctx.moveTo(-11, -10);
  ctx.lineTo(-1, -10);
  ctx.lineTo(-6, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right triangle pointing up
  ctx.beginPath();
  ctx.moveTo(1, 10);
  ctx.lineTo(11, 10);
  ctx.lineTo(6, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 2.4;
  if (hi) ctx.strokeStyle = hi;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.lineTo(12, -10);
  ctx.moveTo(-12, 10);
  ctx.lineTo(12, 10);
  ctx.stroke();
  ctx.restore();
}

function drawIGBT(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const pG = comp.pins[0]?.relX ?? -40;
  const pC = comp.pins[1]?.relY ?? -40;
  const pE = comp.pins[2]?.relY ?? 40;
  const cSign = pC < 0 ? -1 : 1;
  const eSign = pE < 0 ? -1 : 1;
  const hi = semiAccent(opts);

  ctx.save();
  if (hi) {
    ctx.strokeStyle = hi;
    ctx.lineWidth = 2.2;
  }
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Insulated gate plate + collector/emitter bipolar legs
  ctx.beginPath();
  ctx.moveTo(pG, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.moveTo(20, pC);
  ctx.lineTo(20, 20 * cSign);
  ctx.lineTo(8, 14 * cSign);
  ctx.lineTo(-4, 5 * cSign);
  ctx.moveTo(20, pE);
  ctx.lineTo(20, 20 * eSign);
  ctx.lineTo(8, 14 * eSign);
  ctx.lineTo(-4, 5 * eSign);
  ctx.stroke();

  ctx.save();
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-4, 12);
  ctx.stroke();

  ctx.fillStyle = hi ?? ctx.strokeStyle;
  drawArrowHead(ctx, 8, 14 * eSign, 14, 9 * eSign, 6.2);
  ctx.restore();

  if (comp.props?.bodyDiode) {
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(14, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, 3 * cSign);
    ctx.lineTo(17, 3 * cSign);
    ctx.lineTo(14, -3 * cSign);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(11, -3 * cSign);
    ctx.lineTo(17, -3 * cSign);
    ctx.stroke();
    ctx.restore();
  }
}
