import { t } from '../i18n';
import type { Component, Language, SymbolStandard } from '../types/circuit';
import { drawAnsiSymbol } from './symbols_ansi';
import type { ExtraDrawState } from './symbols_common';
import { drawDinSymbol } from './symbols_din';
import { drawIecSymbol } from './symbols_iec';

export { PALETTE_ITEMS } from './palette_items';

export interface LinkedTimerInfo {
  kind: 'TON' | 'TOF';
  delaySec: number;
}

export interface DrawComponentOpts {
  selected: boolean;
  standard: SymbolStandard;
  language: Language;
  linkedTimer: LinkedTimerInfo | null;
  extra: ExtraDrawState;
}

export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  opts: DrawComponentOpts
): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);

  ctx.strokeStyle = opts.selected
    ? '#38bdf8'
    : opts.extra.isLight
    ? '#1e293b'
    : '#e2e8f0';
  ctx.fillStyle = opts.extra.isLight ? '#ffffff' : '#1e293b';
  ctx.lineWidth = 2;

  if (opts.standard === 'IEC') {
    drawIecSymbol(ctx, comp, opts.extra);
  } else if (opts.standard === 'DIN') {
    drawDinSymbol(ctx, comp, opts.extra);
  } else {
    drawAnsiSymbol(ctx, comp, opts.extra);
  }
  ctx.restore();

  drawSmartLabel(ctx, comp, opts);
}

function drawSmartLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  opts: DrawComponentOpts
): void {
  if (
    comp.type === 'src_l1' ||
    comp.type === 'src_l2' ||
    comp.type === 'src_l3' ||
    comp.type === 'src_n' ||
    comp.type === 'contactor_coil' ||
    comp.type === 'timer_coil' ||
    comp.type === 'timer_tof_coil'
  ) {
    return;
  }

  const rot = ((comp.rotation % 360) + 360) % 360;
  let dx = 0;
  let dy = -28;
  let align: CanvasTextAlign = 'center';

  if (comp.type === 'src_3ph') {
    dy = -34;
  } else if (comp.type === 'contact_3no' || comp.type === 'contact_3nc' || comp.type === 'thermal_relay') {
    if (rot === 90 || rot === 270) {
      dx = -54;
      dy = 0;
      align = 'right';
    } else {
      dx = -54;
      dy = -42;
      align = 'right';
    }
  } else if (comp.type === 'jog_4pin' || comp.type === 'jog_3pin') {
    dy = -44;
  } else if (comp.type === 'motor_3ph') {
    if (rot === 0 || rot === 180) {
      dx = rot === 0 ? 16 : -16;
      dy = 44;
    } else {
      dx = 36;
      dy = 4;
      align = 'left';
    }
  } else if (comp.type === 'ground_pe') {
    dy = rot === 180 ? -28 : 24;
  } else if (rot === 90 || rot === 270) {
    dx = 28;
    dy = 4;
    align = 'left';
  }

  ctx.save();
  ctx.fillStyle = opts.selected
    ? '#0284c7'
    : opts.extra.isLight
    ? '#0f172a'
    : '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = align;
  ctx.fillText(comp.label, comp.x + dx, comp.y + dy);

  if (opts.linkedTimer) {
    const l = t(opts.language);
    const is3Pole = comp.type === 'contact_3no' || comp.type === 'contact_3nc';
    const isNO = comp.type === 'contact_no' || comp.type === 'contact_3no';
    const code =
      opts.linkedTimer.kind === 'TON'
        ? isNO ? l.tc : l.to
        : isNO ? l.to : l.tc;
    const info = `${opts.linkedTimer.delaySec}s • ${code}`;
    ctx.fillStyle = opts.extra.isLight ? '#0369a1' : '#38bdf8';
    ctx.font = '600 10.5px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(info, comp.x, comp.y + (is3Pole ? 64 : 32));
  }
  ctx.restore();
}
