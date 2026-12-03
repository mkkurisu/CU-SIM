import type { Component } from '../types/circuit';
import {
  drawCommonSourceOrMotor,
  drawThreePoleTie,
  drawTimingArc,
  drawUprightText,
} from './symbols_common';

export function drawDinSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  active: boolean,
  rotationDir: -1 | 0 | 1,
  timerKind: 'TON' | 'TOF' | null
): void {
  if (drawCommonSourceOrMotor(ctx, comp.type, comp.rotation, rotationDir)) return;

  switch (comp.type) {
    case 'push_button':
      drawDinNO(ctx, active, true, null);
      break;
    case 'push_button_nc':
      drawDinNC(ctx, active, true, null);
      break;
    case 'contact_no':
      drawDinNO(ctx, active, false, timerKind);
      break;
    case 'contact_nc':
      drawDinNC(ctx, active, false, timerKind);
      break;
    case 'contact_3no':
      drawThreePoles(ctx, () => drawDinNO(ctx, active, false, timerKind));
      break;
    case 'contact_3nc':
      drawThreePoles(ctx, () => drawDinNC(ctx, active, false, timerKind));
      break;
    case 'contactor_coil':
      drawDinCoil(ctx, comp.label, comp.rotation, active, null);
      break;
    case 'timer_coil':
      drawDinCoil(ctx, comp.label, comp.rotation, active, 'TON');
      break;
    case 'timer_tof_coil':
      drawDinCoil(ctx, comp.label, comp.rotation, active, 'TOF');
      break;
    case 'resistor':
      drawDinResistor(ctx);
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

function drawDinNO(
  ctx: CanvasRenderingContext2D,
  closed: boolean,
  isButton: boolean,
  timerKind: 'TON' | 'TOF' | null
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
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
  drawTimingArc(ctx, timerKind);
}

function drawDinNC(
  ctx: CanvasRenderingContext2D,
  opened: boolean,
  isButton: boolean,
  timerKind: 'TON' | 'TOF' | null
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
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
  drawTimingArc(ctx, timerKind);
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
  timerKind: 'TON' | 'TOF' | null
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (energized) {
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.fillRect(-24, -14, 48, 28);
  ctx.strokeRect(-24, -14, 48, 28);

  if (timerKind === 'TON') {
    ctx.beginPath();
    ctx.moveTo(-13, -14);
    ctx.lineTo(-13, 14);
    ctx.moveTo(-24, -14);
    ctx.lineTo(-13, 14);
    ctx.moveTo(-24, 14);
    ctx.lineTo(-13, -14);
    ctx.stroke();
  } else if (timerKind === 'TOF') {
    ctx.fillStyle = energized ? '#22c55e' : '#475569';
    ctx.fillRect(-24, -14, 11, 28);
    ctx.strokeRect(-24, -14, 11, 28);
  }
  ctx.restore();

  drawUprightText(
    ctx,
    label,
    timerKind ? 6 : 0,
    0,
    rotationDeg,
    '700 12px "Segoe UI", sans-serif',
    energized ? '#86efac' : '#f1f5f9'
  );
}

function drawDinResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-20, -8, 40, 16);
  ctx.strokeRect(-20, -8, 40, 16);
}
