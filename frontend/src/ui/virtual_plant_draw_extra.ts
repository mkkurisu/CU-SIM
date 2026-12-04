import type { ScenarioSnapshot } from '../types/circuit';
import { drawLimitBadge, drawMotorWheel, type PlantAnimState } from './virtual_plant_draw';

export function drawGate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  anim: PlantAnimState
): void {
  const groundY = h * 0.72;
  const gateOpenW = Math.min(130, w * 0.45);
  const frameX = 24;
  const frameW = Math.max(140, w - 48);

  const lampPulse = s.lampOn && Math.floor(anim.animTime * 4) % 2 === 0;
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

  drawMotorWheel(ctx, w / 2, 26, 13, s.motor1Speed, anim.m1Angle, s.bindings.motor || 'MO1', isLight);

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

  ctx.fillStyle = s.faultActive ? '#7f1d1d' : isLight ? '#94a3b8' : '#334155';
  ctx.strokeStyle = s.faultActive ? '#ef4444' : s.motor1Dir !== 0 ? '#38bdf8' : '#64748b';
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
  ctx.strokeStyle = s.obstacleActive ? '#ef4444' : s.position <= 0.02 ? '#64748b' : '#22c55e';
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
  anim: PlantAnimState
): void {
  const tankW = Math.min(130, w * 0.48);
  const tankX = (w - tankW) / 2;
  const tankY = 48;
  const tankH = Math.max(110, h - 84);

  drawMotorWheel(ctx, tankX + 24, 24, 12, s.motor1Speed, anim.m1Angle, s.bindings.motor1 || 'MO1', isLight);
  drawMotorWheel(ctx, tankX + tankW - 24, 24, 12, s.motor2Speed, anim.m2Angle, s.bindings.motor2 || 'MO2', isLight);

  const fillH = Math.max(0, Math.min(1, s.level)) * (tankH - 6);
  const waterTop = tankY + tankH - 3 - fillH;
  if (fillH > 1) {
    ctx.save();
    ctx.fillStyle = s.faultKind === 'tank_overflow' ? 'rgba(239, 68, 68, 0.55)' : 'rgba(14, 165, 233, 0.55)';
    ctx.beginPath();
    ctx.moveTo(tankX + 3, tankY + tankH - 3);
    for (let x = 0; x <= tankW - 6; x += 6) {
      const amp = (s.motor1Speed + s.motor2Speed) > 0.02 ? 2.5 : 0.7;
      const wave = Math.sin(anim.animTime * 4.2 + x * 0.12) * amp;
      ctx.lineTo(tankX + 3 + x, waterTop + wave);
    }
    ctx.lineTo(tankX + tankW - 3, tankY + tankH - 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (s.motor1Speed > 0.02) drawStream(ctx, tankX + 24, 38, Math.max(tankY + 8, waterTop), anim.animTime);
  if (s.motor2Speed > 0.02) drawStream(ctx, tankX + tankW - 24, 38, Math.max(tankY + 8, waterTop), anim.animTime);
  if (s.faultKind === 'tank_overflow') {
    drawStream(ctx, tankX - 6, tankY, tankY + tankH + 14, anim.animTime, '#ef4444');
    drawStream(ctx, tankX + tankW + 6, tankY, tankY + tankH + 14, anim.animTime, '#ef4444');
  }

  ctx.strokeStyle = s.faultActive ? '#ef4444' : isLight ? '#334155' : '#94a3b8';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(tankX, tankY, tankW, tankH);

  ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
  ctx.font = '700 13px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`%${Math.round(s.level * 100)}`, w / 2, tankY + tankH / 2 + 4);

  const ls2Y = tankY + tankH * 0.15;
  const ls1Y = tankY + tankH * 0.85;
  drawLimitBadge(ctx, tankX - 8, ls2Y, s.bindings.ls2 || 'LS2', 'Üst %85', Boolean(s.activeSensors?.ls2), isLight, 'right');
  drawLimitBadge(ctx, tankX - 8, ls1Y, s.bindings.ls1 || 'LS1', 'Alt %15', Boolean(s.activeSensors?.ls1), isLight, 'right');

  if (s.useDrainPump) {
    drawMotorWheel(ctx, tankX + tankW + 24, tankY + tankH - 18, 11, s.motor3Speed, anim.m3Angle, s.bindings.motor3 || 'MO3', isLight);
    if (s.motor3Speed > 0.02) {
      drawStream(ctx, tankX + tankW + 24, tankY + tankH - 5, tankY + tankH + 18, anim.animTime);
    }
  } else {
    ctx.fillStyle = s.drainRate > 0.01 ? '#f59e0b' : '#64748b';
    ctx.font = '600 10px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Tahliye %${Math.round(s.drainRate * 100)}`, tankX + tankW + 8, tankY + tankH - 6);
  }
}

function drawStream(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number, animTime: number, color = '#38bdf8'): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.lineDashOffset = -(animTime * 40) % 10;
  ctx.beginPath();
  ctx.moveTo(x, y1);
  ctx.lineTo(x, y2);
  ctx.stroke();
  ctx.restore();
}
