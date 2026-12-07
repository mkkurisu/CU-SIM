import type { Component, SymbolStandard } from '../types/circuit';
import { drawUprightText } from './symbols_devices';
import { drawExtraElectronicsSymbol } from './symbols_electronics_extra';

const LED_PALETTE: Record<string, string> = {
  red: '#ef4444',
  green: '#22c55e',
  yellow: '#facc15',
  blue: '#38bdf8',
  white: '#f8fafc',
};

export function drawElectronicsSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
  opts: {
    active: boolean;
    isLight: boolean;
    halfLen: number;
    ledBrightness: number;
    pinY?: number;
    semiRegion?: string;
    semiOverload?: boolean;
  }
): boolean {
  const hl = opts.halfLen;
  switch (comp.type) {
    case 'dc_source':
      drawDcSource(ctx, comp, standard, opts.isLight, hl);
      return true;
    case 'ac_source':
      drawAcSource(ctx, comp.rotation, opts.isLight, hl);
      return true;
    case 'gnd':
      drawGndSymbol(ctx, standard, opts.pinY ?? -20);
      return true;
    case 'capacitor':
      drawCapacitor(ctx, standard, hl);
      return true;
    case 'inductor':
      drawInductor(ctx, standard, hl);
      return true;
    case 'diode':
      drawDiode(ctx, standard, opts.active, opts.isLight, hl, false, 0, '');
      return true;
    case 'led':
      drawDiode(
        ctx,
        standard,
        opts.active,
        opts.isLight,
        hl,
        true,
        opts.ledBrightness,
        String(comp.props?.color || 'red')
      );
      return true;
    case 'switch_spst':
      drawSpstSwitch(ctx, standard, opts.active, hl);
      return true;
    default:
      return drawExtraElectronicsSymbol(ctx, comp, standard, opts);
  }
}

function drawDcSource(
  ctx: CanvasRenderingContext2D,
  comp: Component,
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

  const plusCol = '#ef4444';
  const minCol = isLight ? '#334155' : '#94a3b8';
  if (standard === 'DIN') {
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(-6, 9);
    ctx.moveTo(5, -5);
    ctx.lineTo(5, 5);
    ctx.stroke();
  }
  const fx = Boolean(comp.props?.flipX);
  const fy = Boolean(comp.props?.flipY);
  drawUprightText(ctx, '+', -9, -7, comp.rotation, '700 12px Consolas, monospace', plusCol, 'center', fx, fy);
  drawUprightText(ctx, '−', 9, -7, comp.rotation, '700 12px Consolas, monospace', minCol, 'center', fx, fy);
}

function drawAcSource(ctx: CanvasRenderingContext2D, rot: number, isLight: boolean, hl: number): void {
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
  ctx.rotate((-rot * Math.PI) / 180);
  ctx.strokeStyle = isLight ? '#0284c7' : '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.bezierCurveTo(-6, -9, -2, -9, 0, 0);
  ctx.bezierCurveTo(2, 9, 6, 9, 10, 0);
  ctx.stroke();
  ctx.restore();
}

function drawGndSymbol(ctx: CanvasRenderingContext2D, standard: SymbolStandard, pinY: number): void {
  ctx.save();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, pinY);
  ctx.lineTo(0, -2);
  ctx.moveTo(-14, -2);
  ctx.lineTo(14, -2);
  if (standard === 'DIN') {
    ctx.lineWidth = 3;
    ctx.moveTo(-11, 3);
    ctx.lineTo(11, 3);
  } else {
    ctx.moveTo(-9, 4);
    ctx.lineTo(9, 4);
    ctx.moveTo(-4, 10);
    ctx.lineTo(4, 10);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCapacitor(ctx: CanvasRenderingContext2D, standard: SymbolStandard, hl: number): void {
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-5, 0);
  ctx.moveTo(5, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-5, -14);
  ctx.lineTo(-5, 14);
  if (standard === 'ANSI') {
    ctx.moveTo(8, -14);
    ctx.quadraticCurveTo(2, 0, 8, 14);
  } else {
    ctx.moveTo(5, -14);
    ctx.lineTo(5, 14);
  }
  ctx.stroke();
  ctx.restore();
}

function drawInductor(ctx: CanvasRenderingContext2D, standard: SymbolStandard, hl: number): void {
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const cx = -15 + i * 10;
    ctx.arc(cx, 0, 5, Math.PI, 0, false);
  }
  ctx.stroke();

  if (standard === 'DIN') {
    ctx.beginPath();
    ctx.moveTo(-20, -9);
    ctx.lineTo(20, -9);
    ctx.stroke();
  }
}

function drawDiode(
  ctx: CanvasRenderingContext2D,
  standard: SymbolStandard,
  active: boolean,
  isLight: boolean,
  hl: number,
  isLed: boolean,
  brightness: number,
  ledColorName: string
): void {
  const glow = LED_PALETTE[ledColorName] || LED_PALETTE.red;
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.save();
  if (isLed && brightness > 0.01) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8 + brightness * 20;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 14 + brightness * 14);
    grad.addColorStop(0, glow);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + brightness * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = isLed && brightness > 0.01 ? glow : active ? '#22c55e' : isLight ? '#e2e8f0' : '#334155';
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
  ctx.beginPath();
  ctx.moveTo(10, -11);
  ctx.lineTo(10, 11);
  ctx.stroke();

  if (isLed) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = brightness > 0.05 ? glow : isLight ? '#475569' : '#94a3b8';
    drawArrow(ctx, 2, -13, 9, -20);
    drawArrow(ctx, 8, -11, 15, -18);
  }
  ctx.restore();
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.moveTo(x2 - 4, y2);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2, y2 + 4);
  ctx.stroke();
}

function drawSpstSwitch(ctx: CanvasRenderingContext2D, standard: SymbolStandard, closed: boolean, hl: number): void {
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(hl, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-14, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(14, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  if (closed) {
    ctx.lineTo(14, standard === 'ANSI' ? 0 : -2);
  } else {
    ctx.lineTo(11, -12);
  }
  ctx.stroke();
  ctx.restore();
}
