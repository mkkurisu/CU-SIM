import { t } from '../i18n';
import type { Component, Language, SymbolStandard } from '../types/circuit';
import { extractDisplayTag } from './id_utils';
import { drawAnsiSymbol } from './symbols_ansi';
import type { ExtraDrawState } from './symbols_common';
import { drawDinSymbol } from './symbols_din';
import { drawElectronicsSubLabel, formatAmpShort, formatVoltShort } from './symbols_elec_label';
import { drawIecSymbol } from './symbols_iec';

export { PALETTE_ITEMS } from './palette_items';

export interface LinkedTimerInfo {
  kind: 'TON' | 'TOF';
  delaySec: number;
  remainingSec: number;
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

function drawSmartLabel(ctx: CanvasRenderingContext2D, comp: Component, opts: DrawComponentOpts): void {
  if (
    comp.type === 'src_l1' || comp.type === 'src_l2' || comp.type === 'src_l3' ||
    comp.type === 'src_n' || comp.type === 'text_note'
  ) {
    return;
  }

  ctx.save();
  const textCol = opts.selected ? opts.extra.accentColor : opts.extra.isLight ? '#0f172a' : '#cbd5e1';
  const subCol = opts.extra.isLight ? '#475569' : '#94a3b8';
  ctx.fillStyle = textCol;
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';

  const rot = ((comp.rotation % 360) + 360) % 360;
  const vertical = Math.abs(Math.sin((rot * Math.PI) / 180)) > 0.7;

  // Timer coils: dynamic countdown during simulation, placed on pin-free edge
  if (comp.type === 'timer_coil' || comp.type === 'timer_tof_coil') {
    const delay = numProp(comp, 'delaySec', 3);
    const shown = opts.extra.simActive ? opts.extra.timerRemainingSec : delay;
    ctx.fillStyle = subCol;
    ctx.font = '600 10.5px Consolas, monospace';
    if (vertical) {
      ctx.textAlign = 'left';
      ctx.fillText(`${shown.toFixed(1)}s`, comp.x + 26, comp.y + 4);
    } else {
      ctx.fillText(`${shown.toFixed(1)}s`, comp.x, comp.y + 33);
    }
    ctx.restore();
    return;
  }
  if (comp.type === 'contactor_coil') {
    ctx.restore();
    return;
  }

  let dx = 0;
  let dy = -26;
  let align: CanvasTextAlign = 'center';

  if (comp.type === 'src_3ph') {
    dy = vertical ? -62 : -34;
  } else if (comp.type === 'emergency_stop') {
    if (vertical) { dx = 28; dy = -4; align = 'left'; }
    else { dy = -31; }
  } else if (comp.type === 'contact_3no' || comp.type === 'contact_3nc' || comp.type === 'fuse_3ph' || comp.type === 'cam_switch') {
    if (vertical) {
      dx = -54;
      dy = -4;
      align = 'right';
    } else {
      dx = 0;
      dy = -56;
    }
  } else if (comp.type === 'thermal_relay') {
    if (vertical) {
      dx = rot === 90 ? 58 : -58;
      dy = 4;
      align = rot === 90 ? 'left' : 'right';
    } else {
      dx = 0;
      dy = -58;
    }
  } else if (comp.type === 'jog_4pin' || comp.type === 'jog_3pin') {
    if (vertical) {
      dx = 44;
      dy = 4;
      align = 'left';
    } else {
      dy = -44;
    }
  } else if (comp.type === 'limit_switch') {
    if (vertical) {
      dx = 44;
      dy = 4;
      align = 'left';
    } else {
      dy = -54;
    }
  } else if (comp.type === 'motor_3ph') {
    if (rot === 0) { dx = 16; dy = 48; }
    else if (rot === 180) { dx = -16; dy = 48; }
    else if (rot === 90) { dx = 48; dy = 10; align = 'left'; }
    else { dx = 48; dy = -22; align = 'left'; }
  } else if (comp.type === 'motor_3ph_6pin') {
    if (rot === 0 || rot === 270) { dx = 0; dy = 48; }
    else if (rot === 90) { dx = -46; dy = -4; align = 'right'; }
    else { dx = 0; dy = -54; }
  } else if (comp.type === 'ammeter' || comp.type === 'voltmeter') {
    if (vertical) { dx = 26; dy = -4; align = 'left'; }
    else { dy = -26; }
  } else if (comp.type === 'potentiometer') {
    if (rot === 0) { dy = 24; }
    else if (rot === 180) { dy = -22; }
    else if (rot === 90) { dx = -24; dy = -4; align = 'right'; }
    else { dx = 24; dy = -4; align = 'left'; }
  } else if (isThreePinSemi(comp.type)) {
    const fx = comp.props?.flipX ? -1 : 1;
    if (rot === 0 || rot === 180) {
      const s = (rot === 0 ? 1 : -1) * fx;
      dx = 26 * s; dy = -4; align = s > 0 ? 'left' : 'right';
    } else {
      const s = (rot === 90 ? 1 : -1) * fx;
      dx = 0; dy = s > 0 ? 34 : -28; align = 'center';
    }
  } else if (comp.type === 'ground_pe' || comp.type === 'gnd') {
    dy = rot === 180 ? -28 : 24;
  } else if (vertical) {
    dx = 22;
    dy = -4;
    align = 'left';
  }

  ctx.textAlign = align;
  ctx.fillText(extractDisplayTag(comp), comp.x + dx, comp.y + dy);

  // Value sub-labels placed strictly on pin-free edges (never over wires)
  let valX = comp.x;
  let valY = comp.y + 24;
  let valAlign: CanvasTextAlign = 'center';

  if (comp.type === 'fuse_3ph' || comp.type === 'contact_3no' || comp.type === 'contact_3nc' || comp.type === 'cam_switch') {
    if (vertical) {
      valX = comp.x - 54;
      valY = comp.y + 11;
      valAlign = 'right';
    } else {
      valX = comp.x;
      valY = comp.y + 60;
    }
  } else if (comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') {
    valX = comp.x + dx;
    valY = comp.y + dy + 14;
    valAlign = align;
  } else if (comp.type === 'ammeter' || comp.type === 'voltmeter') {
    valX = vertical ? comp.x + 26 : comp.x;
    valY = vertical ? comp.y + 11 : comp.y + 31;
    valAlign = vertical ? 'left' : 'center';
  } else if (comp.type === 'potentiometer') {
    valX = comp.x + dx;
    valY = rot === 180 ? comp.y - 35 : rot === 0 ? comp.y + 38 : comp.y + 11;
    valAlign = align;
  } else if (comp.type === 'thermal_relay') {
    valX = vertical ? comp.x + dx : comp.x;
    valY = vertical ? comp.y + 18 : comp.y - 72;
    valAlign = align;
  } else if (vertical) {
    valX = comp.x + 22;
    valY = comp.y + 11;
    valAlign = 'left';
  } else if (opts.isThermalContact || opts.linkedTimer) {
    valY = comp.y + 28;
  }

  ctx.textAlign = valAlign;
  ctx.font = '600 10.5px Consolas, monospace';
  if (comp.type === 'resistor') {
    ctx.fillStyle = subCol;
    ctx.fillText(formatOhms(numProp(comp, 'ohms', 1000)), valX, valY);
  } else if (comp.type === 'fuse' || comp.type === 'fuse_3ph') {
    const rated = numProp(comp, 'ratedCurrent', comp.type === 'fuse_3ph' ? 16 : 10);
    const curve = formatCurveForStd(String(comp.props?.curve || (comp.type === 'fuse_3ph' ? 'C' : 'B')), opts.standard);
    ctx.fillStyle = opts.extra.tripped ? '#ef4444' : subCol;
    ctx.fillText(`${rated}A • ${curve}`, valX, valY);
  } else if (comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') {
    const amp = numProp(comp, 'nominalCurrent', 4.8);
    const kw = numProp(comp, 'powerKw', 2.2);
    ctx.fillStyle = subCol;
    ctx.fillText(`${amp}A • ${kw}kW`, valX, valY);
  } else if (comp.type === 'cam_switch') {
    ctx.fillStyle = subCol;
    ctx.fillText(String(comp.props?.mode || '0-1'), valX, valY);
  } else if (comp.type === 'ammeter') {
    const val = opts.extra.simActive ? (opts.extra.meterValue ?? 0) : 0;
    ctx.fillStyle = opts.extra.simActive && Math.abs(val) > 1e-6 ? '#38bdf8' : subCol;
    ctx.fillText(formatAmpShort(val), valX, valY);
  } else if (comp.type === 'voltmeter') {
    const val = opts.extra.simActive ? (opts.extra.meterValue ?? 0) : 0;
    ctx.fillStyle = opts.extra.simActive && Math.abs(val) > 1e-6 ? '#f59e0b' : subCol;
    ctx.fillText(formatVoltShort(val), valX, valY);
  } else if (drawElectronicsSubLabel(ctx, comp, opts.extra, valX, valY, subCol)) {
    // rendered by drawElectronicsSubLabel
  } else if (comp.type === 'potentiometer') {
    valX = comp.x + dx;
    valY = rot === 180 ? comp.y - 35 : rot === 0 ? comp.y + 38 : comp.y + 11;
    valAlign = align;
  } else if (comp.type === 'thermal_relay') {
    const amp = numProp(comp, 'nominalCurrent', 4.8);
    const tc = String(comp.props?.tripClass || '10A');
    ctx.fillStyle = opts.extra.tripped ? '#ef4444' : subCol;
    ctx.fillText(`${amp}A • C${tc}`, valX, valY);
  } else if (opts.isThermalContact) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('LO', valX, valY);
  } else if (opts.linkedTimer) {
    const l = t(opts.language);
    const isNO = comp.type === 'contact_no' || comp.type === 'contact_3no' || comp.type === 'timer_contact_no';
    const code = opts.linkedTimer.kind === 'TON' ? (isNO ? l.tc : l.to) : (isNO ? l.to : l.tc);
    const shown = opts.extra.simActive ? opts.linkedTimer.remainingSec : opts.linkedTimer.delaySec;
    ctx.fillStyle = opts.extra.isLight ? '#0369a1' : '#38bdf8';
    ctx.fillText(`${shown.toFixed(1)}s • ${code}`, valX, valY);
  }
  ctx.restore();
}

const THREE_PIN_SEMI = new Set(['bjt_npn', 'bjt_pnp', 'jfet_n', 'jfet_p', 'mosfet_n', 'mosfet_p']);
function isThreePinSemi(type: string): boolean { return THREE_PIN_SEMI.has(type); }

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
