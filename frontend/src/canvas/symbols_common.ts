import type { Component, SymbolStandard } from '../types/circuit';
import {
  drawFuse,
  drawFuse3Ph,
  drawScopeProbe,
  drawSignalLamp,
  drawTextNote,
  drawThermalRelay,
  drawThreePoleTie,
  drawUprightText,
} from './symbols_devices';

export { drawThreePoleTie, drawUprightText };

export interface ExtraDrawState {
  active: boolean;
  rotationDir: -1 | 0 | 1;
  orbitAngle: number;
  accentColor: string;
  timerRatio: number;
  timerRemainingSec: number;
  simActive: boolean;
  thermalHeat: number;
  tripped: boolean;
  isLight: boolean;
  timeMs?: number;
  motorMode?: string;
}

export function drawCommonElement(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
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
      drawMotor3Ph(ctx, comp.rotation, extra.rotationDir, extra.orbitAngle, extra.accentColor, extra.isLight);
      return true;
    case 'motor_3ph_6pin':
      drawMotor3Ph6Pin(ctx, comp.rotation, extra.rotationDir, extra.orbitAngle, extra.accentColor, extra.isLight, extra.motorMode || '');
      return true;
    case 'signal_lamp':
      drawSignalLamp(ctx, extra.active, String(comp.props?.color || 'green'), extra.isLight);
      return true;
    case 'fuse':
      drawFuse(ctx, extra.tripped, standard);
      return true;
    case 'fuse_3ph':
      drawFuse3Ph(ctx, extra.tripped, standard);
      return true;
    case 'thermal_relay':
      drawThermalRelay(ctx, extra.thermalHeat, extra.tripped, comp.rotation, standard, extra.isLight, extra.timeMs ?? 0);
      return true;
    case 'scope_probe':
      drawScopeProbe(ctx, false, comp.label, comp.rotation);
      return true;
    case 'scope_gnd':
      drawScopeProbe(ctx, true, comp.label, comp.rotation);
      return true;
    case 'text_note':
      drawTextNote(ctx, comp, extra.isLight);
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
  orbitAngle: number,
  accentColor: string,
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

  // Small orbital circle revolving around the motor body when running
  const rOrbit = 34;
  const cx = 16 + rOrbit * Math.cos(orbitAngle);
  const cy = rOrbit * Math.sin(orbitAngle);
  const spinning = rotationDir !== 0;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fillStyle = spinning ? accentColor : isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = spinning ? '#ffffff' : '#64748b';
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMotor3Ph6Pin(
  ctx: CanvasRenderingContext2D,
  rotationDeg: number,
  rotationDir: -1 | 0 | 1,
  orbitAngle: number,
  accentColor: string,
  isLight: boolean,
  motorMode: string
): void {
  const xs = [-40, 0, 40];
  const topNames = ['U1', 'V1', 'W1'];
  const botNames = ['W2', 'U2', 'V2'];
  const txtCol = isLight ? '#0f172a' : '#e2e8f0';

  ctx.strokeRect(-48, -32, 96, 64);
  ctx.fillRect(-48, -32, 96, 64);
  ctx.strokeRect(-48, -32, 96, 64);

  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(xs[i], -40);
    ctx.lineTo(xs[i], -32);
    ctx.moveTo(xs[i], 32);
    ctx.lineTo(xs[i], 40);
    ctx.stroke();
    drawUprightText(ctx, topNames[i], xs[i], -22, rotationDeg, '700 9.5px Consolas, monospace', txtCol);
    drawUprightText(ctx, botNames[i], xs[i], 22, rotationDeg, '700 9.5px Consolas, monospace', txtCol);
  }

  ctx.beginPath();
  ctx.arc(-8, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  drawUprightText(ctx, 'M 3~', -8, 0, rotationDeg, '700 10px "Segoe UI", sans-serif', txtCol);

  const badgeText = motorMode === 'D' ? 'Δ' : motorMode === 'Y' ? 'Y' : 'Y/Δ';
  const badgeCol = motorMode ? accentColor : isLight ? '#64748b' : '#94a3b8';
  drawUprightText(ctx, badgeText, 24, 0, rotationDeg, '700 12px "Segoe UI", sans-serif', badgeCol);

  const spinning = rotationDir !== 0;
  const cx = -8 + 19 * Math.cos(orbitAngle);
  const cy = 19 * Math.sin(orbitAngle);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = spinning ? accentColor : isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = spinning ? '#ffffff' : '#64748b';
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
