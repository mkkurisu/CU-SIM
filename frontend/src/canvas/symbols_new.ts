import type { Pin, SymbolStandard } from '../types/circuit';
import { drawUprightText } from './symbols_devices';

export function drawMotor3Ph6PinRound(
  ctx: CanvasRenderingContext2D,
  rotationDeg: number,
  rotationDir: -1 | 0 | 1,
  orbitAngle: number,
  accentColor: string,
  isLight: boolean,
  motorMode: string,
  motorSpeed: number,
  pins: Pin[] = []
): void {
  const txtCol = isLight ? '#0f172a' : '#e2e8f0';
  const pinLabelCol = isLight ? '#475569' : '#94a3b8';

  // Top 3 terminals (U1, V1, W1) with 45-degree side arms & vertical middle arm
  ctx.beginPath();
  ctx.moveTo(-40, pins[0]?.relY ?? -60);
  ctx.lineTo(-40, -52);
  ctx.lineTo(-11.38, -23.38);
  ctx.moveTo(0, pins[1]?.relY ?? -60);
  ctx.lineTo(0, -26);
  ctx.moveTo(40, pins[2]?.relY ?? -60);
  ctx.lineTo(40, -52);
  ctx.lineTo(11.38, -23.38);

  // Right 3 terminals (W2, U2, V2) aligned with 3-pole contact spacing (-40, 0, +40)
  ctx.moveTo(pins[3]?.relX ?? 60, -40);
  ctx.lineTo(52, -40);
  ctx.lineTo(23.38, -11.38);
  ctx.moveTo(pins[4]?.relX ?? 60, 0);
  ctx.lineTo(26, 0);
  ctx.moveTo(pins[5]?.relX ?? 60, 40);
  ctx.lineTo(52, 40);
  ctx.lineTo(23.38, 11.38);
  ctx.stroke();

  drawUprightText(ctx, 'U1', -50, -52, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);
  drawUprightText(ctx, 'V1', -11, -49, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);
  drawUprightText(ctx, 'W1', 28, -52, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);
  drawUprightText(ctx, 'W2', 52, -51, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);
  drawUprightText(ctx, 'U2', 46, -10, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);
  drawUprightText(ctx, 'V2', 52, 51, rotationDeg, '700 9px Consolas, monospace', pinLabelCol);

  // Round motor body (same 26px radius as 3-pin motor)
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawUprightText(ctx, 'M 3~', 0, -6, rotationDeg, '700 12px "Segoe UI", sans-serif', txtCol);
  const badgeText =
    motorMode === 'D' ? 'Δ' : motorMode === 'Y' ? 'Y' : motorMode === 'STALL' ? '1~!' : 'Y/Δ';
  const badgeCol = motorMode === 'STALL' ? '#ef4444' : motorMode ? accentColor : pinLabelCol;
  drawUprightText(ctx, badgeText, 0, 11, rotationDeg, '700 11px "Segoe UI", sans-serif', badgeCol);

  const spinning = rotationDir !== 0 || motorSpeed > 0.001;
  const rOrbit = 33;
  const cx = rOrbit * Math.cos(orbitAngle);
  const cy = rOrbit * Math.sin(orbitAngle);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = spinning ? accentColor : isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = spinning ? '#ffffff' : '#64748b';
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawEmergencyStop(
  ctx: CanvasRenderingContext2D,
  latched: boolean,
  standard: SymbolStandard,
  halfLen = 40
): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(halfLen, 0);
  if (standard !== 'ANSI') {
    ctx.moveTo(14, 0);
    ctx.lineTo(14, -9);
  }
  ctx.stroke();

  ctx.save();
  if (latched) ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  if (standard === 'ANSI') {
    const barY = latched ? 11 : 2.5;
    ctx.moveTo(-16, barY);
    ctx.lineTo(16, barY);
    ctx.moveTo(0, barY);
    ctx.lineTo(0, barY - 17);
  } else {
    if (latched) {
      ctx.moveTo(-14, 0);
      ctx.lineTo(10, -14);
    } else {
      ctx.moveTo(-14, 0);
      ctx.lineTo(17, -7);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Latching stem & red mushroom dome head
  const headY = latched ? -11 : -15;
  ctx.save();
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  ctx.moveTo(0, latched ? -3 : -5);
  ctx.lineTo(0, headY);
  ctx.stroke();
  ctx.restore();

  // Latching notch
  ctx.beginPath();
  ctx.moveTo(-4, headY + 4);
  ctx.lineTo(0, headY + 2);
  ctx.lineTo(0, headY);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = latched ? '#ef4444' : '#dc2626';
  ctx.strokeStyle = latched ? '#fecaca' : '#991b1b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, headY, 11, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawBuzzer(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  isLight: boolean,
  timeMs: number,
  halfLen = 40
): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();

  ctx.save();
  if (active) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fef3c7';
  } else {
    ctx.fillStyle = isLight ? '#e2e8f0' : '#1e293b';
  }
  ctx.beginPath();
  ctx.arc(0, 5, 14, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (active) {
    const phase = (timeMs % 700) / 700;
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const p = (phase + i * 0.5) % 1;
      const r = 13 + p * 12;
      ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - p) * 0.9})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -3, r, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawCamSwitch(
  ctx: CanvasRenderingContext2D,
  mode: string,
  pos: number,
  rotationDeg: number,
  accentColor: string,
  isLight: boolean,
  pins: Pin[] = []
): void {
  const ys = [-40, 0, 40];
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i];
    ctx.beginPath();
    ctx.moveTo(pins[i * 2]?.relX ?? -40, y);
    ctx.lineTo(-22, y);
    ctx.moveTo(22, y);
    ctx.lineTo(pins[i * 2 + 1]?.relX ?? 40, y);
    ctx.stroke();
  }

  ctx.save();
  ctx.fillStyle = isLight ? '#f8fafc' : '#0f172a';
  ctx.strokeStyle = pos > 0 ? accentColor : isLight ? '#475569' : '#64748b';
  ctx.lineWidth = 1.8;
  ctx.fillRect(-22, -48, 44, 96);
  ctx.strokeRect(-22, -48, 44, 96);

  // Internal switching connections per position
  ctx.lineWidth = 2;
  if (pos === 1) {
    ctx.strokeStyle = '#22c55e';
    for (const y of ys) {
      ctx.beginPath();
      ctx.moveTo(-22, y);
      ctx.lineTo(22, y);
      ctx.stroke();
    }
  } else if (pos === 2 && mode === '1-0-2') {
    ctx.strokeStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-22, -40);
    ctx.lineTo(22, -40);
    ctx.moveTo(-22, 0);
    ctx.lineTo(22, 40);
    ctx.moveTo(-22, 40);
    ctx.lineTo(22, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Center rotary knob dial showing active position (0, 1, or 2)
  ctx.save();
  ctx.fillStyle = pos === 0 ? (isLight ? '#e2e8f0' : '#1e293b') : pos === 1 ? '#14532d' : '#78350f';
  ctx.strokeStyle = pos === 0 ? '#64748b' : pos === 1 ? '#22c55e' : '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const dialCol = pos === 0 ? (isLight ? '#0f172a' : '#e2e8f0') : '#ffffff';
  drawUprightText(ctx, String(pos), 0, 0, rotationDeg, '700 12px Consolas, monospace', dialCol);
}

export function drawPanelMeter(
  ctx: CanvasRenderingContext2D,
  kind: 'A' | 'V',
  rotationDeg: number,
  active: boolean,
  isLight: boolean,
  halfLen = 40
): void {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();

  const ringCol = active ? (kind === 'A' ? '#38bdf8' : '#f59e0b') : isLight ? '#1e293b' : '#cbd5e1';
  ctx.save();
  ctx.fillStyle = isLight ? '#ffffff' : '#0f172a';
  ctx.strokeStyle = ringCol;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawUprightText(ctx, kind, 0, 0, rotationDeg, '700 15px "Segoe UI", sans-serif', ringCol);
}
