import type { Component, Pin } from '../types/circuit';
import { extractDisplayTag } from './id_utils';
import {
  drawCommonElement,
  drawThreePoleTie,
  drawUprightText,
  type ExtraDrawState,
} from './symbols_common';

export function drawAnsiSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState
): void {
  if (drawCommonElement(ctx, comp, 'ANSI', extra)) return;
  const active = extra.active;
  const hl = extra.leadHalfLen ?? 40;
  const tag = extractDisplayTag(comp);

  const p = comp.pins;
  switch (comp.type) {
    case 'push_button':
      drawAnsiNOButton(ctx, active, -hl, hl);
      break;
    case 'push_button_nc':
      drawAnsiNCButton(ctx, active, -hl, hl);
      break;
    case 'jog_4pin':
      drawAnsiJog4(ctx, active, p);
      break;
    case 'jog_3pin':
      drawAnsiJog3(ctx, active, p);
      break;
    case 'contact_no':
      drawAnsiContactNO(ctx, active, -hl, hl);
      break;
    case 'contact_nc':
      drawAnsiContactNC(ctx, active, -hl, hl);
      break;
    case 'contact_3no':
      drawThreePoles(ctx, p, (lx, rx) => drawAnsiContactNO(ctx, active, lx, rx));
      break;
    case 'contact_3nc':
      drawThreePoles(ctx, p, (lx, rx) => drawAnsiContactNC(ctx, active, lx, rx));
      break;
    case 'contactor_coil':
      drawAnsiCoil(ctx, tag, comp.rotation, active, null, 0, extra.isLight, hl);
      break;
    case 'timer_coil':
      drawAnsiCoil(ctx, tag, comp.rotation, active, 'TON', extra.timerRatio, extra.isLight, hl);
      break;
    case 'timer_tof_coil':
      drawAnsiCoil(ctx, tag, comp.rotation, active, 'TOF', extra.timerRatio, extra.isLight, hl);
      break;
    case 'resistor':
      drawAnsiResistor(ctx, hl);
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

// Vertical plunger only (top T horizontal bar removed per Faz 2 Final spec).
function drawAnsiNOButton(ctx: CanvasRenderingContext2D, pressed: boolean, leftX = -40, rightX = 40): void {
  drawLeads(ctx, 14, leftX, rightX);
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? -2 : -11;
  ctx.save();
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 12);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiNCButton(ctx: CanvasRenderingContext2D, pressed: boolean, leftX = -40, rightX = 40): void {
  drawLeads(ctx, 14, leftX, rightX);
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? 12 : 2.5;
  ctx.save();
  if (pressed) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 18);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiJog4(ctx: CanvasRenderingContext2D, pressed: boolean, pins: Pin[] = []): void {
  ctx.save();
  ctx.translate(0, -20);
  drawAnsiNCButton(ctx, pressed, pins[0]?.relX ?? -40, pins[1]?.relX ?? 40);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 20);
  drawAnsiNOButton(ctx, pressed, pins[2]?.relX ?? -40, pins[3]?.relX ?? 40);
  ctx.restore();
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 12);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiJog3(ctx: CanvasRenderingContext2D, pressed: boolean, pins: Pin[] = []): void {
  // Same vertical dual-contact body as JOG 4-pin, with internal left bridge & only 1 left COM pin (-40,-20)
  ctx.save();
  ctx.translate(0, -20);
  drawAnsiNCButton(ctx, pressed, pins[0]?.relX ?? -40, pins[1]?.relX ?? 40);
  ctx.restore();

  ctx.save();
  ctx.translate(0, 20);
  // Draw lower NO contact without extending left terminal pin past x=-32
  ctx.beginPath();
  ctx.moveTo(-32, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(pins[2]?.relX ?? 40, 0);
  ctx.stroke();
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? -2 : -11;
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 12);
  ctx.stroke();
  ctx.restore();

  // Internal left bridge & dashed vertical actuator tie
  ctx.beginPath();
  ctx.moveTo(-32, -20);
  ctx.lineTo(-32, 20);
  ctx.stroke();
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 12);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiContactNO(ctx: CanvasRenderingContext2D, closed: boolean, leftX = -40, rightX = 40): void {
  drawLeads(ctx, 10, leftX, rightX);
  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.moveTo(10, -11);
  ctx.lineTo(10, 11);
  if (closed) {
    ctx.moveTo(-13, 10);
    ctx.lineTo(13, -10);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAnsiContactNC(ctx: CanvasRenderingContext2D, opened: boolean, leftX = -40, rightX = 40): void {
  drawLeads(ctx, 10, leftX, rightX);
  ctx.save();
  if (opened) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.moveTo(10, -11);
  ctx.lineTo(10, 11);
  if (!opened) {
    ctx.moveTo(-14, 10);
    ctx.lineTo(14, -10);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAnsiCoil(
  ctx: CanvasRenderingContext2D,
  label: string,
  rotationDeg: number,
  energized: boolean,
  timerKind: 'TON' | 'TOF' | null,
  timerRatio: number,
  isLight: boolean,
  halfLen = 40
): void {
  drawLeads(ctx, 19, -halfLen, halfLen);
  ctx.save();
  if (energized) {
    ctx.fillStyle = isLight ? '#bbf7d0' : '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (timerKind) {
    const ratio = Math.min(1, Math.max(0, timerRatio));
    const start = timerKind === 'TON' ? -Math.PI : 0;
    const span = Math.PI + ratio * Math.PI;
    ctx.strokeStyle = ratio >= 1 ? '#22c55e' : timerKind === 'TON' ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, start, start + span);
    ctx.stroke();
  }
  ctx.restore();

  const textCol = energized
    ? isLight ? '#14532d' : '#86efac'
    : isLight ? '#0f172a' : '#f1f5f9';
  drawUprightText(ctx, label, 0, 0, rotationDeg, '700 12px "Segoe UI", sans-serif', textCol);
}

function drawAnsiResistor(ctx: CanvasRenderingContext2D, halfLen = 40): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-20, 0);
  ctx.lineTo(-15, -8);
  ctx.lineTo(-5, 8);
  ctx.lineTo(5, -8);
  ctx.lineTo(15, 8);
  ctx.lineTo(20, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();
}

function drawLeads(ctx: CanvasRenderingContext2D, gap: number, leftX = -40, rightX = 40): void {
  ctx.beginPath();
  ctx.moveTo(leftX, 0);
  ctx.lineTo(-gap, 0);
  ctx.moveTo(gap, 0);
  ctx.lineTo(rightX, 0);
  ctx.stroke();
}

function drawTerminalDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
