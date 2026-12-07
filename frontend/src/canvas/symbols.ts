import type { Component } from '../types/circuit';
import { drawAnsiSymbol } from './symbols_ansi';
import { drawDinSymbol } from './symbols_din';
import { drawIecSymbol } from './symbols_iec';
import { drawSmartLabel, type DrawComponentOpts, type LinkedTimerInfo } from './symbols_labels';

export { PALETTE_ITEMS } from './palette_items';
export type { DrawComponentOpts, LinkedTimerInfo };

export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  opts: DrawComponentOpts
): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);
  const fx = comp.props?.flipX ? -1 : 1;
  const fy = comp.props?.flipY ? -1 : 1;
  if (fx !== 1 || fy !== 1) ctx.scale(fx, fy);

  ctx.strokeStyle = opts.selected ? opts.extra.accentColor : opts.extra.isLight ? '#1e293b' : '#e2e8f0';
  ctx.fillStyle = opts.extra.isLight ? '#ffffff' : '#1e293b';
  ctx.lineWidth = 2;

  const leadHalfLen =
    comp.pins.length === 2
      ? Math.max(14, Math.hypot(comp.pins[1].relX - comp.pins[0].relX, comp.pins[1].relY - comp.pins[0].relY) / 2)
      : 40;
  const drawExtra = { ...opts.extra, leadHalfLen };

  if (opts.standard === 'IEC') drawIecSymbol(ctx, comp, drawExtra);
  else if (opts.standard === 'DIN') drawDinSymbol(ctx, comp, drawExtra);
  else drawAnsiSymbol(ctx, comp, drawExtra);
  ctx.restore();

  drawSmartLabel(ctx, comp, opts);
}
