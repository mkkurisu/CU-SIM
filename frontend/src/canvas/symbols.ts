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
  isThermalContact: boolean;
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

  ctx.strokeStyle = opts.selected ? opts.extra.accentColor : opts.extra.isLight ? '#1e293b' : '#e2e8f0';
  ctx.fillStyle = opts.extra.isLight ? '#ffffff' : '#1e293b';
  ctx.lineWidth = 2;

  if (opts.standard === 'IEC') drawIecSymbol(ctx, comp, opts.extra);
  else if (opts.standard === 'DIN') drawDinSymbol(ctx, comp, opts.extra);
  else drawAnsiSymbol(ctx, comp, opts.extra);
  ctx.restore();

  drawSmartLabel(ctx, comp, opts);
}

function drawSmartLabel(ctx: CanvasRenderingContext2D, comp: Component, opts: DrawComponentOpts): void {
  if (
    comp.type === 'src_l1' || comp.type === 'src_l2' || comp.type === 'src_l3' ||
    comp.type === 'src_n' || comp.type === 'scope_probe' || comp.type === 'scope_gnd'
  ) {
    return;
  }

  ctx.save();
  const textCol = opts.selected ? opts.extra.accentColor : opts.extra.isLight ? '#0f172a' : '#cbd5e1';
  const subCol = opts.extra.isLight ? '#475569' : '#94a3b8';
  ctx.fillStyle = textCol;
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';

  // Timer coils: only show duration cleanly below coil (no TON/TOF text)
  if (comp.type === 'timer_coil' || comp.type === 'timer_tof_coil') {
    const delay = numProp(comp, 'delaySec', 3);
    ctx.fillStyle = subCol;
    ctx.font = '600 10.5px Consolas, monospace';
    ctx.fillText(`${delay}s`, comp.x, comp.y + 33);
    ctx.restore();
    return;
  }
  if (comp.type === 'contactor_coil') {
    ctx.restore();
    return;
  }

  const rot = ((comp.rotation % 360) + 360) % 360;
  let dx = 0;
  let dy = -28;
  let align: CanvasTextAlign = 'center';

  if (comp.type === 'src_3ph') {
    dy = -34;
  } else if (comp.type === 'contact_3no' || comp.type === 'contact_3nc' || comp.type === 'fuse_3ph') {
    dx = -54;
    dy = rot === 90 || rot === 270 ? 0 : -42;
    align = 'right';
  } else if (comp.type === 'thermal_relay') {
    dx = -54;
    dy = -38;
    align = 'right';
  } else if (comp.type === 'jog_4pin' || comp.type === 'jog_3pin') {
    dy = -44;
  } else if (comp.type === 'motor_3ph') {
    if (rot === 0 || rot === 180) { dx = rot === 0 ? 16 : -16; dy = 44; }
    else { dx = 36; dy = 4; align = 'left'; }
  } else if (comp.type === 'ground_pe') {
    dy = rot === 180 ? -28 : 24;
  } else if (rot === 90 || rot === 270) {
    dx = 28; dy = 4; align = 'left';
  }

  ctx.textAlign = align;
  ctx.fillText(comp.label, comp.x + dx, comp.y + dy);

  // Dynamic value sub-labels under resistors, fuses, motors, and linked contacts
  ctx.textAlign = 'center';
  ctx.font = '600 10.5px Consolas, monospace';
  if (comp.type === 'resistor') {
    ctx.fillStyle = subCol;
    ctx.fillText(formatOhms(numProp(comp, 'ohms', 1000)), comp.x, comp.y + 24);
  } else if (comp.type === 'fuse' || comp.type === 'fuse_3ph') {
    const rated = numProp(comp, 'ratedCurrent', comp.type === 'fuse_3ph' ? 16 : 10);
    const curve = formatCurveForStd(String(comp.props?.curve || (comp.type === 'fuse_3ph' ? 'C' : 'B')), opts.standard);
    ctx.fillStyle = opts.extra.tripped ? '#ef4444' : subCol;
    ctx.fillText(`${rated}A • ${curve}`, comp.x, comp.y + (comp.type === 'fuse_3ph' ? 62 : 24));
  } else if (comp.type === 'motor_3ph') {
    const amp = numProp(comp, 'nominalCurrent', 4.5);
    const kw = numProp(comp, 'powerKw', 2.2);
    ctx.fillStyle = subCol;
    ctx.fillText(`${amp}A • ${kw}kW`, comp.x + 16, comp.y + 58);
  } else if (opts.isThermalContact) {
    const is3 = comp.type === 'contact_3no' || comp.type === 'contact_3nc';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('LO', comp.x, comp.y + (is3 ? 64 : 30));
  } else if (opts.linkedTimer) {
    const l = t(opts.language);
    const is3 = comp.type === 'contact_3no' || comp.type === 'contact_3nc';
    const isNO = comp.type === 'contact_no' || comp.type === 'contact_3no';
    const code = opts.linkedTimer.kind === 'TON' ? (isNO ? l.tc : l.to) : (isNO ? l.to : l.tc);
    ctx.fillStyle = opts.extra.isLight ? '#0369a1' : '#38bdf8';
    ctx.fillText(`${opts.linkedTimer.delaySec}s • ${code}`, comp.x, comp.y + (is3 ? 64 : 30));
  }
  ctx.restore();
}

function numProp(comp: Component, key: string, fallback: number): number {
  const raw = comp.props?.[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function formatOhms(ohms: number): string {
  if (ohms >= 1_000_000) return `${+(ohms / 1_000_000).toFixed(2)}M`;
  if (ohms >= 1_000) return `${+(ohms / 1_000).toFixed(2)}k`;
  if (ohms < 1) return `${+(ohms * 1000).toFixed(1)}mΩ`;
  return `${ohms}Ω`;
}

function formatCurveForStd(curve: string, std: SymbolStandard): string {
  if (std === 'DIN') return curve === 'C' || curve === 'G' ? 'G' : 'L';
  return curve === 'G' || curve === 'C' ? 'C' : 'B';
}
