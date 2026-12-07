import type { Component, SymbolStandard } from '../types/circuit';
import {
  drawFuse,
  drawFuse3Ph,
  drawSignalLamp,
  drawTextNote,
  drawThermalRelay,
  drawThreePoleTie,
  drawUprightText,
} from './symbols_devices';

import { drawElectronicsSymbol } from './symbols_electronics';
import { drawLimitSwitch } from './symbols_limit';
import {
  drawBuzzer,
  drawCamSwitch,
  drawEmergencyStop,
  drawMotor3Ph6PinRound,
  drawPanelMeter,
} from './symbols_new';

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
  motorSpeed?: number;
  switchPos?: number;
  meterValue?: number;
  ledBrightness?: number;
  leadHalfLen?: number;
  semiRegion?: string;
  semiOverload?: boolean;
}

export function drawCommonElement(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  standard: SymbolStandard,
  extra: ExtraDrawState
): boolean {
  const halfLen = extra.leadHalfLen ?? 40;
  const p = comp.pins;
  switch (comp.type) {
    case 'src_l1':
      drawRoundTerminal(ctx, 'L1', '#A0522D', '#29170f', '#f5cba7', comp.rotation, p[0]?.relX ?? 20);
      return true;
    case 'src_l2':
      drawRoundTerminal(ctx, 'L2', '#94a3b8', '#2C2F36', '#e2e8f0', comp.rotation, p[0]?.relX ?? 20);
      return true;
    case 'src_l3':
      drawRoundTerminal(ctx, 'L3', '#9E9E9E', '#1e293b', '#e5e7eb', comp.rotation, p[0]?.relX ?? 20);
      return true;
    case 'src_n':
      drawRoundTerminal(ctx, 'N', '#2196F3', '#0f253d', '#93c5fd', comp.rotation, p[0]?.relX ?? 20);
      return true;
    case 'src_3ph':
      draw3PhSource(ctx, comp.rotation, extra.isLight, [p[0]?.relY ?? 40, p[1]?.relY ?? 40, p[2]?.relY ?? 40]);
      return true;
    case 'ground_pe':
      drawGroundPE(ctx, p[0]?.relY ?? -20);
      return true;
    case 'motor_3ph':
      drawMotor3Ph(ctx, comp.rotation, extra.rotationDir, extra.orbitAngle, extra.accentColor, extra.isLight, extra.motorSpeed ?? 0, [p[0]?.relX ?? -40, p[1]?.relX ?? -40, p[2]?.relX ?? -40]);
      return true;
    case 'motor_3ph_6pin':
      drawMotor3Ph6PinRound(ctx, comp.rotation, extra.rotationDir, extra.orbitAngle, extra.accentColor, extra.isLight, extra.motorMode || '', extra.motorSpeed ?? 0, p);
      return true;
    case 'emergency_stop':
      drawEmergencyStop(ctx, extra.active, standard, halfLen);
      return true;
    case 'limit_switch':
      drawLimitSwitch(ctx, extra.active, standard, comp.props?.actuationMode === 'latching', extra.isLight, p);
      return true;
    case 'buzzer':
      drawBuzzer(ctx, extra.active, extra.isLight, extra.timeMs ?? 0, halfLen);
      return true;
    case 'cam_switch':
      drawCamSwitch(ctx, String(comp.props?.mode || '0-1'), extra.switchPos ?? 0, comp.rotation, extra.accentColor, extra.isLight, p);
      return true;
    case 'ammeter':
      drawPanelMeter(ctx, 'A', comp.rotation, extra.simActive && Math.abs(extra.meterValue ?? 0) > 1e-6, extra.isLight, halfLen);
      return true;
    case 'voltmeter':
      drawPanelMeter(ctx, 'V', comp.rotation, extra.simActive && Math.abs(extra.meterValue ?? 0) > 1e-6, extra.isLight, halfLen);
      return true;
    case 'signal_lamp':
      drawSignalLamp(ctx, extra.active, String(comp.props?.color || 'green'), extra.isLight, halfLen);
      return true;
    case 'fuse':
      drawFuse(ctx, extra.tripped, standard, -halfLen, halfLen);
      return true;
    case 'fuse_3ph':
      drawFuse3Ph(ctx, extra.tripped, standard, p);
      return true;
    case 'thermal_relay':
      drawThermalRelay(ctx, extra.thermalHeat, extra.tripped, comp.rotation, standard, extra.isLight, extra.timeMs ?? 0, p);
      return true;
    case 'text_note':
      drawTextNote(ctx, comp, extra.isLight);
      return true;
    default:
      return drawElectronicsSymbol(ctx, comp, standard, {
        active: extra.active,
        isLight: extra.isLight,
        halfLen,
        ledBrightness: extra.ledBrightness ?? 0,
        pinY: p[0]?.relY ?? -20,
        semiRegion: extra.semiRegion,
        semiOverload: extra.semiOverload,
      });
  }
}

function drawRoundTerminal(
  ctx: CanvasRenderingContext2D,
  name: string,
  strokeColor: string,
  fillColor: string,
  textColor: string,
  rotationDeg: number,
  pinX = 20
): void {
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(pinX, 0);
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

function draw3PhSource(ctx: CanvasRenderingContext2D, rotationDeg: number, isLight: boolean, pinYs = [40, 40, 40]): void {
  ctx.fillRect(-54, -24, 108, 44);
  ctx.strokeRect(-54, -24, 108, 44);

  const labels = ['L1', 'L2', 'L3'];
  const xs = [-40, 0, 40];
  const txtCol = isLight ? '#0f172a' : '#e2e8f0';
  for (let i = 0; i < labels.length; i++) {
    ctx.beginPath();
    ctx.moveTo(xs[i], 20);
    ctx.lineTo(xs[i], pinYs[i]);
    ctx.stroke();
    drawUprightText(ctx, labels[i], xs[i], -2, rotationDeg, '700 11px Consolas, monospace', txtCol);
  }
}

function drawGroundPE(ctx: CanvasRenderingContext2D, pinY = -20): void {
  ctx.save();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, pinY);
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
  isLight: boolean,
  motorSpeed: number,
  pinXs = [-40, -40, -40]
): void {
  ctx.beginPath();
  ctx.moveTo(pinXs[0], -40);
  ctx.lineTo(-24, -40);
  ctx.lineTo(-2.38, -18.38);
  ctx.moveTo(pinXs[1], 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(pinXs[2], 40);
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

  // Small orbital circle revolving around the motor body when running or coasting
  const rOrbit = 34;
  const cx = 16 + rOrbit * Math.cos(orbitAngle);
  const cy = rOrbit * Math.sin(orbitAngle);
  const spinning = rotationDir !== 0 || motorSpeed > 0.001;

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
