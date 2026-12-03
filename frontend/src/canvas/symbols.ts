import type { Component, SymbolStandard } from '../types/circuit';
import { drawAnsiSymbol } from './symbols_ansi';
import { drawDinSymbol } from './symbols_din';
import { drawIecSymbol } from './symbols_iec';

export { PALETTE_ITEMS } from './palette_items';

export interface LinkedTimerInfo {
  kind: 'TON' | 'TOF';
  delaySec: number;
}

export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  selected: boolean,
  standard: SymbolStandard,
  active: boolean,
  rotationDir: -1 | 0 | 1 = 0,
  timerElapsed = 0,
  linkedTimer: LinkedTimerInfo | null = null
): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);

  ctx.strokeStyle = selected ? '#38bdf8' : '#e2e8f0';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 2;

  const timerKind = linkedTimer ? linkedTimer.kind : null;
  if (standard === 'IEC') {
    drawIecSymbol(ctx, comp, active, rotationDir, timerKind);
  } else if (standard === 'DIN') {
    drawDinSymbol(ctx, comp, active, rotationDir, timerKind);
  } else {
    drawAnsiSymbol(ctx, comp, active, rotationDir, timerKind);
  }
  ctx.restore();

  drawSmartLabel(ctx, comp, selected, timerElapsed, linkedTimer);
}

function drawSmartLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  selected: boolean,
  timerElapsed: number,
  linkedTimer: LinkedTimerInfo | null
): void {
  if (
    comp.type === 'src_l1' ||
    comp.type === 'src_l2' ||
    comp.type === 'src_l3' ||
    comp.type === 'src_n'
  ) {
    return;
  }

  const isCoil =
    comp.type === 'contactor_coil' ||
    comp.type === 'timer_coil' ||
    comp.type === 'timer_tof_coil';

  ctx.save();
  ctx.fillStyle = selected ? '#38bdf8' : '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';

  if (comp.type === 'timer_coil' || comp.type === 'timer_tof_coil') {
    const raw = comp.props?.delaySec;
    const delay = typeof raw === 'number' && Number.isFinite(raw) ? raw : 3;
    const kind = comp.type === 'timer_tof_coil' ? 'TOF' : 'TON';
    const sub =
      timerElapsed > 0
        ? `${kind} • ${timerElapsed.toFixed(1)}s / ${delay}s`
        : `${kind} • ${delay}s`;
    ctx.fillStyle = timerElapsed >= delay ? '#4ade80' : '#94a3b8';
    ctx.font = '10.5px Consolas, monospace';
    ctx.fillText(sub, comp.x, comp.y + 34);
    ctx.restore();
    return;
  }

  if (isCoil) {
    ctx.restore();
    return;
  }

  const rot = ((comp.rotation % 360) + 360) % 360;
  let dx = 0;
  let dy = -28;
  let align: CanvasTextAlign = 'center';

  if (comp.type === 'src_3ph') {
    dy = -64;
  } else if (comp.type === 'contact_3no' || comp.type === 'contact_3nc') {
    dy = -60;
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

  ctx.textAlign = align;
  ctx.fillText(comp.label, comp.x + dx, comp.y + dy);

  if (linkedTimer) {
    const is3Pole = comp.type === 'contact_3no' || comp.type === 'contact_3nc';
    const isNO = comp.type === 'contact_no' || comp.type === 'contact_3no';
    const behavior =
      linkedTimer.kind === 'TON'
        ? isNO ? 'Zamanla Kapanır' : 'Zamanla Açılır'
        : isNO ? 'Gecikmeli Açılır' : 'Gecikmeli Kapanır';
    const info = `${linkedTimer.delaySec}s • ${linkedTimer.kind} (${behavior})`;
    ctx.fillStyle = '#38bdf8';
    ctx.font = '10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(info, comp.x, comp.y + (is3Pole ? 68 : 34));
  }
  ctx.restore();
}
