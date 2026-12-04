import type { ScenarioSnapshot } from '../types/circuit';
import { drawLimitBadge, drawMotorWheel } from './virtual_plant_draw';

export function drawGate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  timeMs: number
): void {
  const groundY = h * 0.72;
  const gateOpenW = Math.min(130, w * 0.45);
  const frameX = 24;
  const frameW = Math.max(140, w - 48);

  const lampPulse = s.lampOn && Math.floor(timeMs / 260) % 2 === 0;
  ctx.save();
  ctx.fillStyle = s.lampOn ? (lampPulse ? '#facc15' : '#ca8a04') : isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = s.lampOn ? '#fef08a' : '#64748b';
  ctx.beginPath();
  ctx.arc(36, 26, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isLight ? '#0f172a' : '#cbd5e1';
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(s.bindings.lamp || 'H1', 50, 30);
  ctx.restore();

  drawMotorWheel(ctx, w / 2, 26, 13, s.motor1Dir, s.motor1Speed, timeMs, s.bindings.motor || 'MO1', isLight);

  ctx.save();
  ctx.fillStyle = s.buzzerOn ? '#f59e0b' : isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = s.buzzerOn ? '#fde68a' : '#64748b';
  ctx.beginPath();
  ctx.arc(w - 34, 30, 9, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isLight ? '#0f172a' : '#cbd5e1';
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(s.bindings.buzzer || 'BZ1', w - 48, 30);
  ctx.restore();

  ctx.strokeStyle = isLight ? '#475569' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(frameX, groundY);
  ctx.lineTo(frameX + frameW, groundY);
  ctx.stroke();

  const leafW = gateOpenW;
  const leafH = 66;
  const closedX = w - frameX - leafW - 14;
  const openX = frameX + 6;
  const leafX = closedX - s.position * Math.max(20, closedX - openX);
  const leafY = groundY - leafH;

  ctx.fillStyle = isLight ? '#94a3b8' : '#334155';
  ctx.strokeStyle = s.motor1Dir !== 0 ? '#38bdf8' : '#64748b';
  ctx.fillRect(leafX, leafY, leafW, leafH);
  ctx.strokeRect(leafX, leafY, leafW, leafH);
  for (let bx = leafX + 12; bx < leafX + leafW - 8; bx += 14) {
    ctx.beginPath();
    ctx.moveTo(bx, leafY + 6);
    ctx.lineTo(bx, leafY + leafH - 6);
    ctx.stroke();
  }

  const beamY = groundY - 22;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = s.obstacleActive ? '#ef4444' : '#22c55e';
  ctx.beginPath();
  ctx.moveTo(closedX + 6, beamY);
  ctx.lineTo(closedX + leafW - 6, beamY);
  ctx.stroke();
  ctx.restore();
  if (s.obstacleActive) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(closedX + leafW / 2 - 11, groundY - 28, 22, 26);
  }

  drawLimitBadge(ctx, frameX + 8, groundY + 22, s.bindings.ls2 || 'LS2', 'Açık', Boolean(s.activeSensors?.ls2), isLight, 'left');
  drawLimitBadge(ctx, w / 2, groundY + 22, s.bindings.ph1 || 'PH1', 'Engel', Boolean(s.activeSensors?.ph1), isLight, 'center');
  drawLimitBadge(ctx, w - frameX - 8, groundY + 22, s.bindings.ls1 || 'LS1', 'Kapalı', Boolean(s.activeSensors?.ls1), isLight, 'right');
}

export function drawWaterTank(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  timeMs: number
): void {
  const tankW = Math.min(136, w * 0.52);
  const tankX = (w - tankW) / 2;
  const tankY = 48;
  const tankH = Math.max(110, h - 84);

  drawMotorWheel(ctx, tankX + 24, 24, 12, s.motor1Speed > 0.01 ? 1 : 0, s.motor1Speed, timeMs, s.bindings.motor1 || 'MO1', isLight);
  drawMotorWheel(ctx, tankX + tankW - 24, 24, 12, s.motor2Speed > 0.01 ? 1 : 0, s.motor2Speed, timeMs, s.bindings.motor2 || 'MO2', isLight);

  const fillH = Math.max(0, Math.min(1, s.level)) * (tankH - 6);
  const waterTop = tankY + tankH - 3 - fillH;
  if (fillH > 1) {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 165, 233, 0.55)';
    ctx.beginPath();
    ctx.moveTo(tankX + 3, tankY + tankH - 3);
    for (let x = 0; x <= tankW - 6; x += 6) {
      const wave = Math.sin(timeMs / 240 + x * 0.12) * ((s.motor1Speed + s.motor2Speed) > 0.02 ? 2.5 : 0.8);
      ctx.lineTo(tankX + 3 + x, waterTop + wave);
    }
    ctx.lineTo(tankX + tankW - 3, tankY + tankH - 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (s.motor1Speed > 0.02) drawStream(ctx, tankX + 24, 38, Math.max(tankY + 8, waterTop), timeMs);
  if (s.motor2Speed > 0.02) drawStream(ctx, tankX + tankW - 24, 38, Math.max(tankY + 8, waterTop), timeMs);

  ctx.strokeStyle = isLight ? '#334155' : '#94a3b8';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(tankX, tankY, tankW, tankH);

  ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
  ctx.font = '700 13px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`%${Math.round(s.level * 100)}`, w / 2, tankY + tankH / 2 + 4);

  const ls2Y = tankY + tankH * 0.15;
  const ls1Y = tankY + tankH * 0.82;
  drawLimitBadge(ctx, tankX - 8, ls2Y, s.bindings.ls2 || 'LS2', 'Üst', Boolean(s.activeSensors?.ls2), isLight, 'right');
  drawLimitBadge(ctx, tankX - 8, ls1Y, s.bindings.ls1 || 'LS1', 'Alt', Boolean(s.activeSensors?.ls1), isLight, 'right');

  ctx.fillStyle = s.drainRate > 0.01 ? '#f59e0b' : '#64748b';
  ctx.font = '600 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`Tahliye %${Math.round(s.drainRate * 100)}`, tankX + tankW + 8, tankY + tankH - 6);
}

function drawStream(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number, timeMs: number): void {
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.lineDashOffset = -(timeMs / 25) % 10;
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.restore();
}
