import type { Component } from '../types/circuit';
import {
  drawCommonSourceOrMotor,
  drawThreePoleTie,
  drawTimingArc,
  drawUprightText,
} from './symbols_common';

export function drawAnsiSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  active: boolean,
  rotationDir: -1 | 0 | 1,
  timerKind: 'TON' | 'TOF' | null
): void {
  if (drawCommonSourceOrMotor(ctx, comp.type, comp.rotation, rotationDir)) return;

  switch (comp.type) {
    case 'push_button':
      drawAnsiNOButton(ctx, active);
      break;
    case 'push_button_nc':
      drawAnsiNCButton(ctx, active);
      break;
    case 'contact_no':
      drawAnsiContactNO(ctx, active, timerKind);
      break;
    case 'contact_nc':
      drawAnsiContactNC(ctx, active, timerKind);
      break;
    case 'contact_3no':
      drawThreePoles(ctx, () => drawAnsiContactNO(ctx, active, timerKind));
      break;
    case 'contact_3nc':
      drawThreePoles(ctx, () => drawAnsiContactNC(ctx, active, timerKind));
      break;
    case 'contactor_coil':
      drawAnsiCoil(ctx, comp.label, comp.rotation, active, null);
      break;
    case 'timer_coil':
      drawAnsiCoil(ctx, comp.label, comp.rotation, active, 'TON');
      break;
    case 'timer_tof_coil':
      drawAnsiCoil(ctx, comp.label, comp.rotation, active, 'TOF');
      break;
    case 'resistor':
      drawAnsiResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawThreePoles(ctx: CanvasRenderingContext2D, drawOne: () => void): void {
  for (const yOff of [-40, 0, 40]) {
    ctx.save();
    ctx.translate(0, yOff);
    drawOne();
    ctx.restore();
  }
  drawThreePoleTie(ctx);
}

function drawAnsiNOButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  drawLeads(ctx, 14);
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? -2 : -11;
  ctx.save();
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 11);
  ctx.moveTo(-7, barY - 11);
  ctx.lineTo(7, barY - 11);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiNCButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  drawLeads(ctx, 14);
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
  ctx.moveTo(-7, barY - 18);
  ctx.lineTo(7, barY - 18);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiContactNO(
  ctx: CanvasRenderingContext2D,
  closed: boolean,
  timerKind: 'TON' | 'TOF' | null
): void {
  drawLeads(ctx, 10);
  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.moveTo(10, -11);
  ctx.lineTo(10, 11);
  if (closed) {
    // Diagonal closing line when NO contact closes
    ctx.moveTo(-13, 10);
    ctx.lineTo(13, -10);
  }
  ctx.stroke();
  ctx.restore();
  drawTimingArc(ctx, timerKind);
}

function drawAnsiContactNC(
  ctx: CanvasRenderingContext2D,
  opened: boolean,
  timerKind: 'TON' | 'TOF' | null
): void {
  drawLeads(ctx, 10);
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
  drawTimingArc(ctx, timerKind);
}

function drawAnsiCoil(
  ctx: CanvasRenderingContext2D,
  label: string,
  rotationDeg: number,
  energized: boolean,
  timerKind: 'TON' | 'TOF' | null
): void {
  drawLeads(ctx, 19);
  ctx.save();
  if (energized) {
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (timerKind === 'TON') {
    ctx.strokeStyle = energized ? '#4ade80' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, 15, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.stroke();
  } else if (timerKind === 'TOF') {
    ctx.strokeStyle = energized ? '#4ade80' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0, 15, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }
  ctx.restore();

  drawUprightText(
    ctx,
    label,
    0,
    0,
    rotationDeg,
    '700 12px "Segoe UI", sans-serif',
    energized ? '#86efac' : '#f1f5f9'
  );
}

function drawAnsiResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.lineTo(-15, -8);
  ctx.lineTo(-5, 8);
  ctx.lineTo(5, -8);
  ctx.lineTo(15, 8);
  ctx.lineTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
}

function drawLeads(ctx: CanvasRenderingContext2D, gap: number): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-gap, 0);
  ctx.moveTo(gap, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
}

function drawTerminalDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
