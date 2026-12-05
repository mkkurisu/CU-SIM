import type { Component, Pin } from '../types/circuit';
import { extractDisplayTag } from './id_utils';
import {
  drawCommonElement,
  drawThreePoleTie,
  drawUprightText,
  type ExtraDrawState,
} from './symbols_common';

export function drawDinSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState
): void {
  if (drawCommonElement(ctx, comp, 'DIN', extra)) return;
  const active = extra.active;
  const hl = extra.leadHalfLen ?? 40;
  const tag = extractDisplayTag(comp);

  const p = comp.pins;
  switch (comp.type) {
    case 'push_button':
      drawDinNO(ctx, active, true, -hl, hl);
      break;
    case 'push_button_nc':
      drawDinNC(ctx, active, true, -hl, hl);
      break;
    case 'jog_4pin':
      drawDinJog4(ctx, active, p);
      break;
    case 'jog_3pin':
      drawDinJog3(ctx, active, p);
      break;
    case 'contact_no':
      drawDinNO(ctx, active, false, -hl, hl);
      break;
    case 'contact_nc':
      drawDinNC(ctx, active, false, -hl, hl);
      break;
    case 'contact_3no':
      drawThreePoles(ctx, p, (lx, rx) => drawDinNO(ctx, active, false, lx, rx));
      break;
    case 'contact_3nc':
      drawThreePoles(ctx, p, (lx, rx) => drawDinNC(ctx, active, false, lx, rx));
      break;
    case 'contactor_coil':
      drawDinCoil(ctx, tag, comp.rotation, active, null, 0, extra.isLight, hl);
      break;
    case 'timer_coil':
      drawDinCoil(ctx, tag, comp.rotation, active, 'TON', extra.timerRatio, extra.isLight, hl);
      break;
    case 'timer_tof_coil':
      drawDinCoil(ctx, tag, comp.rotation, active, 'TOF', extra.timerRatio, extra.isLight, hl);
      break;
    case 'resistor':
      drawDinResistor(ctx, hl);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawThreePoles(ctx: CanvasRenderingContext2D, pins: Pin[], drawOne: (lx: number, rx: number) => void): void {
  const ys = [-40, 0, 40];
  for (let i = 0; i < ys.length; i++) {
    ctx.save();
    ctx.translate(0, ys[i]);
    drawOne(pins[i * 2]?.relX ?? -40, pins[i * 2 + 1]?.relX ?? 40);
    ctx.restore();
  }
  drawThreePoleTie(ctx);
}

function drawDinNO(ctx: CanvasRenderingContext2D, closed: boolean, isButton: boolean, leftX = -40, rightX = 40): void {
  ctx.beginPath();
  ctx.moveTo(leftX, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(rightX, 0);
  ctx.stroke();

  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  if (closed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, -4);
    ctx.lineTo(14, 0);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(12, -11);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawActuatorPlunger(ctx, closed ? -2 : -6);
}

function drawDinNC(ctx: CanvasRenderingContext2D, opened: boolean, isButton: boolean, leftX = -40, rightX = 40): void {
  ctx.beginPath();
  ctx.moveTo(leftX, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(rightX, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(14, -9);
  ctx.stroke();

  ctx.save();
  if (opened) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  if (opened) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(11, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawActuatorPlunger(ctx, opened ? -7 : -5);
}

function drawDinJog4(ctx: CanvasRenderingContext2D, pressed: boolean, pins: Pin[] = []): void {
  ctx.save();
  ctx.translate(0, -20);
  drawDinNC(ctx, pressed, true, pins[0]?.relX ?? -40, pins[1]?.relX ?? 40);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 20);
  drawDinNO(ctx, pressed, false, pins[2]?.relX ?? -40, pins[3]?.relX ?? 40);
  ctx.restore();
}

function drawDinJog3(ctx: CanvasRenderingContext2D, pressed: boolean, pins: Pin[] = []): void {
  ctx.save();
  ctx.translate(0, -20);
  drawDinNC(ctx, pressed, true, pins[0]?.relX ?? -40, pins[1]?.relX ?? 40);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 20);
  ctx.beginPath();
  ctx.moveTo(-32, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(pins[2]?.relX ?? 40, 0);
  ctx.stroke();
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  if (pressed) { ctx.moveTo(-14, 0); ctx.lineTo(14, 0); }
  else { ctx.moveTo(-14, 0); ctx.lineTo(12, -11); }
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-32, -20);
  ctx.lineTo(-32, 20);
  ctx.stroke();
}

function drawActuatorPlunger(ctx: CanvasRenderingContext2D, baseY: number): void {
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  ctx.lineTo(0, -18);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-8, -16);
  ctx.lineTo(-8, -22);
  ctx.lineTo(8, -22);
  ctx.lineTo(8, -16);
  ctx.stroke();
}

function drawDinCoil(
  ctx: CanvasRenderingContext2D,
  label: string,
  rotationDeg: number,
  energized: boolean,
  timerKind: 'TON' | 'TOF' | null,
  timerRatio: number,
  isLight: boolean,
  halfLen = 40
): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();

  ctx.save();
  if (energized) {
    ctx.fillStyle = isLight ? '#bbf7d0' : '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.fillRect(-24, -14, 48, 28);
  ctx.strokeRect(-24, -14, 48, 28);

  if (timerKind) {
    const ratio = Math.min(1, Math.max(0, timerRatio));
    const start = timerKind === 'TON' ? -Math.PI : 0;
    const span = Math.PI + ratio * Math.PI;
    ctx.strokeStyle = ratio >= 1 ? '#22c55e' : timerKind === 'TON' ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-14, 0, 7, start, start + span);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-17, -14);
    ctx.lineTo(-17, 14);
    ctx.moveTo(17, -14);
    ctx.lineTo(17, 14);
    ctx.stroke();
  }
  ctx.restore();

  const textCol = energized
    ? isLight ? '#14532d' : '#86efac'
    : isLight ? '#0f172a' : '#f1f5f9';
  drawUprightText(ctx, label, timerKind ? 7 : 0, 0, rotationDeg, '700 12px "Segoe UI", sans-serif', textCol);
}

function drawDinResistor(ctx: CanvasRenderingContext2D, halfLen = 40): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();
  ctx.fillRect(-20, -8, 40, 16);
  ctx.strokeRect(-20, -8, 40, 16);
}
