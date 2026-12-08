import type { Component, SymbolStandard } from '../types/circuit';

export interface SemiDrawOpts {
  active: boolean;
  isLight: boolean;
  halfLen: number;
  semiRegion?: string;
  semiOverload?: boolean;
}

export function drawSemiconductorSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
  opts: SemiDrawOpts
): boolean {
  switch (comp.type) {
    case 'zener_diode':
      drawZenerDiode(ctx, standard, opts);
      return true;
    case 'bjt_npn':
      drawBJT(ctx, comp, true, opts);
      return true;
    case 'bjt_pnp':
      drawBJT(ctx, comp, false, opts);
      return true;
    case 'jfet_n':
      drawJFET(ctx, comp, true, opts);
      return true;
    case 'jfet_p':
      drawJFET(ctx, comp, false, opts);
      return true;
    case 'mosfet_n':
      drawMOSFET(ctx, comp, true, opts);
      return true;
    case 'mosfet_p':
      drawMOSFET(ctx, comp, false, opts);
      return true;
    default:
      return false;
  }
}

function activeColor(opts: SemiDrawOpts): string | null {
  if (opts.semiOverload) return '#ef4444';
  if (opts.semiRegion === 'Zener Regülasyon') return '#f59e0b';
  if (opts.semiRegion === 'Doyum') return '#38bdf8';
  if (opts.active) return '#22c55e';
  return null;
}

function drawZenerDiode(ctx: CanvasRenderingContext2D, standard: SymbolStandard, opts: SemiDrawOpts): void {
  const hl = opts.halfLen;
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.save();
  const hi = activeColor(opts);
  ctx.fillStyle = hi ?? (opts.isLight ? '#e2e8f0' : '#334155');
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(-10, 10);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (standard === 'IEC') {
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
  }

  ctx.lineWidth = 2.4;
  if (opts.semiRegion === 'Zener Regülasyon') ctx.strokeStyle = '#f59e0b';
  else if (opts.semiOverload) ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(6, -13);
  ctx.lineTo(10, -10);
  ctx.lineTo(10, 10);
  ctx.lineTo(14, 13);
  ctx.stroke();
  ctx.restore();
}

function drawTransistorCircle(ctx: CanvasRenderingContext2D, opts: SemiDrawOpts): void {
  const hi = activeColor(opts);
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
}

function drawArrowHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, dirX: number, dirY: number, size: number): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  const px = -uy;
  const py = ux;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - ux * size + px * size * 0.58, tipY - uy * size + py * size * 0.58);
  ctx.lineTo(tipX - ux * size - px * size * 0.58, tipY - uy * size - py * size * 0.58);
  ctx.closePath();
  ctx.fill();
}

function drawBJT(ctx: CanvasRenderingContext2D, comp: Component, isNpn: boolean, opts: SemiDrawOpts): void {
  const pB = comp.pins[0]?.relX ?? -40;
  const pC = comp.pins[1]?.relY ?? (isNpn ? -40 : 40);
  const pE = comp.pins[2]?.relY ?? (isNpn ? 40 : -40);
  const cSign = pC < 0 ? -1 : 1;
  const eSign = pE < 0 ? -1 : 1;

  drawTransistorCircle(ctx, opts);
  ctx.beginPath();
  ctx.moveTo(pB, 0);
  ctx.lineTo(-7, 0);
  ctx.moveTo(20, pC);
  ctx.lineTo(20, 20 * cSign);
  ctx.lineTo(8, 14 * cSign);
  ctx.lineTo(-7, 5 * cSign);
  ctx.moveTo(20, pE);
  ctx.lineTo(20, 20 * eSign);
  ctx.lineTo(8, 14 * eSign);
  ctx.lineTo(-7, 5 * eSign);
  ctx.stroke();

  ctx.save();
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(-7, -12);
  ctx.lineTo(-7, 12);
  ctx.stroke();

  const hi = activeColor(opts);
  ctx.fillStyle = hi ?? ctx.strokeStyle;
  if (isNpn) {
    drawArrowHead(ctx, 8, 14 * eSign, 15, 9 * eSign, 6.5);
  } else {
    drawArrowHead(ctx, -5, 6 * eSign, -15, -9 * eSign, 6.5);
  }
  ctx.restore();
}

function drawJFET(ctx: CanvasRenderingContext2D, comp: Component, isNCh: boolean, opts: SemiDrawOpts): void {
  const pG = comp.pins[0]?.relX ?? -40;
  const pD = comp.pins[1]?.relY ?? -40;
  const pS = comp.pins[2]?.relY ?? 40;

  drawTransistorCircle(ctx, opts);
  ctx.beginPath();
  ctx.moveTo(pG, 0);
  ctx.lineTo(-4, 0);
  ctx.moveTo(20, pD);
  ctx.lineTo(20, -12);
  ctx.lineTo(-4, -12);
  ctx.moveTo(20, pS);
  ctx.lineTo(20, 12);
  ctx.lineTo(-4, 12);
  ctx.stroke();

  ctx.save();
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-4, -14);
  ctx.lineTo(-4, 14);
  ctx.stroke();

  const hi = activeColor(opts);
  ctx.fillStyle = hi ?? ctx.strokeStyle;
  if (isNCh) {
    drawArrowHead(ctx, -4, 0, 1, 0, 6);
  } else {
    drawArrowHead(ctx, -15, 0, -1, 0, 6);
  }
  ctx.restore();
}

function drawMOSFET(ctx: CanvasRenderingContext2D, comp: Component, isNCh: boolean, opts: SemiDrawOpts): void {
  const pG = comp.pins[0]?.relX ?? -40;
  const pD = comp.pins[1]?.relY ?? (isNCh ? -40 : 40);
  const pS = comp.pins[2]?.relY ?? (isNCh ? 40 : -40);
  const dSign = pD < 0 ? -1 : 1;
  const sSign = pS < 0 ? -1 : 1;
  const isEnh = String(comp.props?.mosfetMode || 'enhancement') !== 'depletion';
  const hasBodyDiode = Boolean(comp.props?.bodyDiode);

  drawTransistorCircle(ctx, opts);

  // Insulated Gate L-plate
  ctx.beginPath();
  ctx.moveTo(pG, 0);
  ctx.lineTo(-9, 0);
  ctx.moveTo(-9, -11);
  ctx.lineTo(-9, 11);
  ctx.stroke();

  // Channel bar: dashed (3 segments) for E-MOSFET, solid for D-MOSFET
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (isEnh) {
    for (const cy of [-10, 0, 10]) {
      ctx.moveTo(-3, cy - 3);
      ctx.lineTo(-3, cy + 3);
    }
  } else {
    ctx.moveTo(-3, -13);
    ctx.lineTo(-3, 13);
  }
  ctx.stroke();
  ctx.restore();

  // Drain, Source, and Substrate tie to Source
  ctx.beginPath();
  ctx.moveTo(20, pD);
  ctx.lineTo(20, 10 * dSign);
  ctx.lineTo(-3, 10 * dSign);
  ctx.moveTo(20, pS);
  ctx.lineTo(20, 10 * sSign);
  ctx.lineTo(-3, 10 * sSign);
  ctx.moveTo(-3, 0);
  ctx.lineTo(8, 0);
  ctx.lineTo(8, 10 * sSign);
  ctx.stroke();

  ctx.save();
  const hi = activeColor(opts);
  ctx.fillStyle = hi ?? ctx.strokeStyle;
  if (isNCh) {
    drawArrowHead(ctx, -2, 0, -1, 0, 5.5);
  } else {
    drawArrowHead(ctx, 8, 0, 1, 0, 5.5);
  }
  ctx.restore();

  if (hasBodyDiode) {
    const dirY = isNCh ? dSign : sSign;
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(14, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, -3 * dirY);
    ctx.lineTo(17, -3 * dirY);
    ctx.lineTo(14, 3 * dirY);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(11, 3 * dirY);
    ctx.lineTo(17, 3 * dirY);
    ctx.stroke();
    ctx.restore();
  }
}
