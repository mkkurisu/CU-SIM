import type { Component } from '../types/circuit';
import {
  drawFuse,
  drawSignalLamp,
  drawThermalRelay,
  drawThreePoleTie,
  drawUprightText,
} from './symbols_devices';

export { drawThreePoleTie, drawUprightText };

export interface ExtraDrawState {
  active: boolean;
  rotationDir: -1 | 0 | 1;
  timerRatio: number;
  thermalHeat: number;
  tripped: boolean;
  isLight: boolean;
}

export function drawCommonElement(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  extra: ExtraDrawState
): boolean {
  switch (comp.type) {
    case 'src_l1':
      drawRoundTerminal(ctx, 'L1', '#A0522D', '#29170f', '#f5cba7', comp.rotation);
      return true;
    case 'src_l2':
      drawRoundTerminal(ctx, 'L2', '#94a3b8', '#2C2F36', '#e2e8f0', comp.rotation);
      return true;
    case 'src_l3':
      drawRoundTerminal(ctx, 'L3', '#9E9E9E', '#1e293b', '#e5e7eb', comp.rotation);
      return true;
    case 'src_n':
      drawRoundTerminal(ctx, 'N', '#2196F3', '#0f253d', '#93c5fd', comp.rotation);
      return true;
    case 'src_3ph':
      draw3PhSource(ctx, comp.rotation, extra.isLight);
      return true;
    case 'ground_pe':
      drawGroundPE(ctx);
      return true;
    case 'motor_3ph':
      drawMotor3Ph(ctx, comp.rotation, extra.rotationDir, extra.isLight);
      return true;
    case 'signal_lamp':
      drawSignalLamp(ctx, extra.active, String(comp.props?.color || 'green'), extra.isLight);
      return true;
    case 'fuse':
      drawFuse(ctx, extra.tripped);
      return true;
    case 'thermal_relay':
      drawThermalRelay(ctx, extra.thermalHeat, extra.tripped, comp.rotation);
      return true;
    default:
      return false;
  }
}

function drawRoundTerminal(
  ctx: CanvasRenderingContext2D,
  name: string,
  strokeColor: string,
  fillColor: string,
  textColor: string,
  rotationDeg: number
): void {
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-6, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  drawUprightText(ctx, name, -6, 0, rotationDeg, '700 11px "Segoe UI", sans-serif', textColor);
}

function draw3PhSource(ctx: CanvasRenderingContext2D, rotationDeg: number, isLight: boolean): void {
  ctx.fillRect(-54, -24, 108, 44);
  ctx.strokeRect(-54, -24, 108, 44);

  const labels = ['L1', 'L2', 'L3'];
  const xs = [-40, 0, 40];
  const txtCol = isLight ? '#0f172a' : '#e2e8f0';
  for (let i = 0; i < labels.length; i++) {
    ctx.beginPath();
    ctx.moveTo(xs[i], 20);
    ctx.lineTo(xs[i], 40);
    ctx.stroke();
    drawUprightText(ctx, labels[i], xs[i], -2, rotationDeg, '700 11px Consolas, monospace', txtCol);
  }
}

function drawGroundPE(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(0, -2);
  ctx.moveTo(-14, -2);
  ctx.lineTo(14, -2);
  ctx.moveTo(-9, 4);
  ctx.lineTo(9, 4);
  ctx.moveTo(-4, 10);
  ctx.lineTo(4, 10);
  ctx.stroke();
  ctx.restore();
}

function drawMotor3Ph(
  ctx: CanvasRenderingContext2D,
  rotationDeg: number,
  rotationDir: -1 | 0 | 1,
  isLight: boolean
): void {
  ctx.beginPath();
  ctx.moveTo(-40, -40);
  ctx.lineTo(-24, -40);
  ctx.lineTo(-2.38, -18.38);
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(-40, 40);
  ctx.lineTo(-24, 40);
  ctx.lineTo(-2.38, 18.38);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(16, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawUprightText(
    ctx,
    'M 3~',
    16,
    0,
    rotationDeg,
    '700 13px "Segoe UI", sans-serif',
    isLight ? '#0f172a' : '#e2e8f0'
  );
  drawMotorDirIndicator(ctx, 16, -36, rotationDir);
}

function drawMotorDirIndicator(ctx: CanvasRenderingContext2D, cx: number, cy: number, dir: -1 | 0 | 1): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = dir === 1 ? '#14532d' : dir === -1 ? '#0c4a6e' : '#1e293b';
  ctx.strokeStyle = dir === 1 ? '#22c55e' : dir === -1 ? '#38bdf8' : '#64748b';
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();

  if (dir === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#64748b';
    ctx.fill();
  } else {
    ctx.strokeStyle = dir === 1 ? '#4ade80' : '#7dd3fc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (dir === 1) {
      ctx.arc(cx, cy, 4.5, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.moveTo(cx + 4.5, cy);
      ctx.lineTo(cx + 1.5, cy - 2);
    } else {
      ctx.arc(cx, cy, 4.5, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.moveTo(cx - 4.5, cy);
      ctx.lineTo(cx - 1.5, cy - 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}
