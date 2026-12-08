import type { Component } from '../types/circuit';
import { drawUprightText } from './symbols_devices';
import type { SemiDrawOpts } from './symbols_semiconductors';

export function drawAnalogSymbol(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): boolean {
  switch (comp.type) {
    case 'transformer_1ph':
      drawTransformer1Ph(ctx, comp, opts);
      return true;
    case 'transformer_ct':
      drawTransformerCT(ctx, comp, opts);
      return true;
    case 'opamp':
      drawOpAmp(ctx, comp, opts);
      return true;
    case 'optocoupler':
      drawOptocoupler(ctx, comp, opts);
      return true;
    case 'reg_78xx':
    case 'reg_lm317':
      drawLinearRegulator(ctx, comp, opts);
      return true;
    default:
      return false;
  }
}

function drawCoilArcs(ctx: CanvasRenderingContext2D, x: number, yStart: number, count: number, r: number, bulgeRight: boolean): void {
  const step = 2 * r;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const cy = yStart + r + i * step;
    if (bulgeRight) {
      ctx.arc(x, cy, r, -Math.PI / 2, Math.PI / 2, false);
    } else {
      ctx.arc(x, cy, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    }
  }
  ctx.stroke();
}

function drawTransformer1Ph(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const p1X = comp.pins[0]?.relX ?? -40;
  const p2X = comp.pins[1]?.relX ?? -40;
  const s1X = comp.pins[2]?.relX ?? 40;
  const s2X = comp.pins[3]?.relX ?? 40;

  ctx.beginPath();
  ctx.moveTo(p1X, -20); ctx.lineTo(-18, -20);
  ctx.moveTo(p2X, 20); ctx.lineTo(-18, 20);
  ctx.moveTo(18, -20); ctx.lineTo(s1X, -20);
  ctx.moveTo(18, 20); ctx.lineTo(s2X, 20);
  ctx.stroke();

  drawCoilArcs(ctx, -18, -20, 4, 5, true);
  drawCoilArcs(ctx, 18, -20, 4, 5, false);

  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-3, -22); ctx.lineTo(-3, 22);
  ctx.moveTo(3, -22); ctx.lineTo(3, 22);
  ctx.stroke();

  // Polarity dots on P1 and S1
  ctx.fillStyle = opts.isLight ? '#0f172a' : '#e2e8f0';
  ctx.beginPath();
  ctx.arc(-22, -15, 2.2, 0, Math.PI * 2);
  ctx.arc(22, -15, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTransformerCT(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const p1X = comp.pins[0]?.relX ?? -40;
  const p2X = comp.pins[1]?.relX ?? -40;
  const s1X = comp.pins[2]?.relX ?? 40;
  const ctX = comp.pins[3]?.relX ?? 40;
  const s2X = comp.pins[4]?.relX ?? 40;

  ctx.beginPath();
  ctx.moveTo(p1X, -20); ctx.lineTo(-18, -20);
  ctx.moveTo(p2X, 20); ctx.lineTo(-18, 20);
  ctx.moveTo(18, -40); ctx.lineTo(s1X, -40);
  ctx.moveTo(18, 0); ctx.lineTo(ctX, 0);
  ctx.moveTo(18, 40); ctx.lineTo(s2X, 40);
  ctx.stroke();

  drawCoilArcs(ctx, -18, -20, 4, 5, true);
  drawCoilArcs(ctx, 18, -40, 4, 5, false);
  drawCoilArcs(ctx, 18, 0, 4, 5, false);

  ctx.save();
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-3, -38); ctx.lineTo(-3, 38);
  ctx.moveTo(3, -38); ctx.lineTo(3, 38);
  ctx.stroke();

  ctx.fillStyle = opts.isLight ? '#0f172a' : '#e2e8f0';
  ctx.beginPath();
  ctx.arc(-22, -15, 2.2, 0, Math.PI * 2);
  ctx.arc(22, -35, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOpAmp(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const nX = comp.pins[0]?.relX ?? -40;
  const pX = comp.pins[1]?.relX ?? -40;
  const oX = comp.pins[2]?.relX ?? 40;

  ctx.beginPath();
  ctx.moveTo(nX, -20); ctx.lineTo(-18, -20);
  ctx.moveTo(pX, 20); ctx.lineTo(-18, 20);
  ctx.moveTo(18, 0); ctx.lineTo(oX, 0);
  ctx.stroke();

  ctx.save();
  if (opts.semiRegion === 'Pozitif Doyum' || opts.semiRegion === 'Negatif Doyum') {
    ctx.strokeStyle = '#f59e0b';
  }
  ctx.beginPath();
  ctx.moveTo(-18, -26);
  ctx.lineTo(-18, 26);
  ctx.lineTo(18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const fx = Boolean(comp.props?.flipX);
  const fy = Boolean(comp.props?.flipY);
  drawUprightText(ctx, '−', -11, -12, comp.rotation, '700 12px Consolas, monospace', '#f87171', 'center', fx, fy);
  drawUprightText(ctx, '+', -11, 12, comp.rotation, '700 12px Consolas, monospace', '#4ade80', 'center', fx, fy);
}

function drawOptocoupler(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const aX = comp.pins[0]?.relX ?? -40;
  const kX = comp.pins[1]?.relX ?? -40;
  const cX = comp.pins[2]?.relX ?? 40;
  const eX = comp.pins[3]?.relX ?? 40;

  ctx.beginPath();
  ctx.moveTo(aX, -20); ctx.lineTo(-12, -20); ctx.lineTo(-12, -8);
  ctx.moveTo(-12, 5); ctx.lineTo(-12, 20); ctx.lineTo(kX, 20);
  ctx.moveTo(cX, -20); ctx.lineTo(14, -20); ctx.lineTo(14, -12);
  ctx.moveTo(14, 12); ctx.lineTo(14, 20); ctx.lineTo(eX, 20);
  ctx.stroke();

  ctx.save();
  if (opts.active) ctx.strokeStyle = '#22c55e';
  ctx.fillRect(-22, -24, 44, 48);
  ctx.strokeRect(-22, -24, 44, 48);
  ctx.restore();

  // Internal LED
  ctx.save();
  ctx.fillStyle = opts.active ? '#22c55e' : opts.isLight ? '#cbd5e1' : '#334155';
  ctx.beginPath();
  ctx.moveTo(-18, -8); ctx.lineTo(-6, -8); ctx.lineTo(-12, 5); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-18, 5); ctx.lineTo(-6, 5);
  ctx.stroke();

  // Optical coupling arrows
  ctx.strokeStyle = opts.active ? '#facc15' : opts.isLight ? '#64748b' : '#94a3b8';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 1.3;
  for (const ay of [-4, 3]) {
    ctx.beginPath(); ctx.moveTo(-4, ay); ctx.lineTo(4, ay - 3); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, ay - 3); ctx.lineTo(0, ay - 3.5); ctx.lineTo(2, ay);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Internal phototransistor
  ctx.beginPath();
  ctx.moveTo(7, -8); ctx.lineTo(7, 8);
  ctx.moveTo(7, -4); ctx.lineTo(14, -12);
  ctx.moveTo(7, 4); ctx.lineTo(14, 12);
  ctx.stroke();
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(14, 12); ctx.lineTo(9, 10); ctx.lineTo(12, 6.5); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLinearRegulator(ctx: CanvasRenderingContext2D, comp: Component, opts: SemiDrawOpts): void {
  const inX = comp.pins[0]?.relX ?? -40;
  const refY = comp.pins[1]?.relY ?? 40;
  const outX = comp.pins[2]?.relX ?? 40;

  ctx.beginPath();
  ctx.moveTo(inX, 0); ctx.lineTo(-20, 0);
  ctx.moveTo(0, 16); ctx.lineTo(0, refY);
  ctx.moveTo(20, 0); ctx.lineTo(outX, 0);
  ctx.stroke();

  ctx.save();
  if (opts.semiOverload) ctx.strokeStyle = '#ef4444';
  else if (opts.semiRegion === 'Dropout') ctx.strokeStyle = '#f59e0b';
  else if (opts.active) ctx.strokeStyle = '#22c55e';
  ctx.fillRect(-20, -16, 40, 32);
  ctx.strokeRect(-20, -16, 40, 32);
  ctx.restore();

  const vOut = typeof comp.props?.vOut === 'number' && Number.isFinite(comp.props.vOut) ? comp.props.vOut : 5;
  const chipTxt = comp.type === 'reg_lm317' ? 'LM317' : `78${String(Math.round(vOut)).padStart(2, '0')}`;
  const fx = Boolean(comp.props?.flipX);
  const fy = Boolean(comp.props?.flipY);
  drawUprightText(
    ctx,
    chipTxt,
    0,
    0,
    comp.rotation,
    '700 10px Consolas, monospace',
    opts.isLight ? '#0f172a' : '#e2e8f0',
    'center',
    fx,
    fy
  );
}
