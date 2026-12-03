import type { Component } from '../types/circuit';
import {
  drawCommonSourceOrMotor,
  drawThreePoleTie,
  drawTimingArc,
  drawUprightText,
} from './symbols_common';

export function drawIecSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  active: boolean,
  rotationDir: -1 | 0 | 1,
  timerKind: 'TON' | 'TOF' | null
): void {
  if (drawCommonSourceOrMotor(ctx, comp.type, comp.rotation, rotationDir)) return;

  switch (comp.type) {
    case 'push_button':
      drawIecNO(ctx, active, true, null);
      break;
    case 'push_button_nc':
      drawIecNC(ctx, active, true, null);
      break;
    case 'contact_no':
      drawIecNO(ctx, active, false, timerKind);
      break;
    case 'contact_nc':
      drawIecNC(ctx, active, false, timerKind);
      break;
    case 'contact_3no':
      drawThreePoles(ctx, () => drawIecNO(ctx, active, false, timerKind));
      break;
    case 'contact_3nc':
      drawThreePoles(ctx, () => drawIecNC(ctx, active, false, timerKind));
      break;
    case 'contactor_coil':
      drawIecCoil(ctx, comp.label, comp.rotation, active, null);
      break;
    case 'timer_coil':
      drawIecCoil(ctx, comp.label, comp.rotation, active, 'TON');
      break;
    case 'timer_tof_coil':
      drawIecCoil(ctx, comp.label, comp.rotation, active, 'TOF');
      break;
    case 'resistor':
      drawIecResistor(ctx);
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

function drawIecNO(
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

  if (isButton) drawIecPushHead(ctx, closed ? -1 : -6);
  drawTimingArc(ctx, timerKind);
}

function drawIecNC(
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
    ctx.lineTo(10, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawIecPushHead(ctx, opened ? -7 : -4);
  drawTimingArc(ctx, timerKind);
}

function drawIecPushHead(ctx: CanvasRenderingContext2D, bladeY: number): void {
  ctx.save();
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  ctx.moveTo(0, bladeY);
  ctx.lineTo(0, -19);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-3, -13);
  ctx.lineTo(3, -15);
  ctx.lineTo(-3, -17);
  ctx.moveTo(-7, -18);
  ctx.lineTo(-7, -23);
  ctx.lineTo(7, -23);
  ctx.lineTo(7, -18);
  ctx.stroke();
}

function drawIecCoil(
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

function drawIecResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-20, -8, 40, 16);
  ctx.strokeRect(-20, -8, 40, 16);
}
