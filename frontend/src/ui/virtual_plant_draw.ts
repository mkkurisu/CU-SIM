import type { ScenarioSnapshot } from '../types/circuit';
import { drawGate, drawWaterTank } from './virtual_plant_draw_extra';

export function drawVirtualPlantScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  snap: ScenarioSnapshot,
  isLight: boolean,
  timeMs: number
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = isLight ? '#f1f5f9' : '#0b1120';
  ctx.fillRect(0, 0, w, h);

  switch (snap.type) {
    case 'elevator':
      drawElevator(ctx, w, h, snap, isLight, timeMs);
      break;
    case 'conveyor':
      drawConveyor(ctx, w, h, snap, isLight, timeMs);
      break;
    case 'gate':
      drawGate(ctx, w, h, snap, isLight, timeMs);
      break;
    case 'water_tank':
      drawWaterTank(ctx, w, h, snap, isLight, timeMs);
      break;
  }
}

function drawElevator(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  timeMs: number
): void {
  const shaftW = Math.min(110, w * 0.44);
  const shaftX = (w - shaftW) / 2;
  const topY = 44;
  const botY = h - 24;
  const travelTop = topY + 14;
  const travelBot = botY - 46;
  const cabY = travelBot - s.position * (travelBot - travelTop);

  drawMotorWheel(ctx, w / 2, 22, 14, s.motor1Dir, s.motor1Speed, timeMs, s.bindings.motor || 'MO1', isLight);

  ctx.strokeStyle = isLight ? '#94a3b8' : '#334155';
  ctx.fillStyle = isLight ? '#e2e8f0' : '#0f172a';
  ctx.lineWidth = 2;
  ctx.fillRect(shaftX, topY, shaftW, botY - topY);
  ctx.strokeRect(shaftX, topY, shaftW, botY - topY);

  const floors: Array<[number, string, string, boolean]> = [
    [travelBot + 21, s.bindings.ls1 || 'LS1', 'Zemin', Boolean(s.activeSensors?.ls1)],
    [(travelTop + travelBot) / 2 + 21, s.bindings.ls2 || 'LS2', 'Orta', Boolean(s.activeSensors?.ls2)],
    [travelTop + 21, s.bindings.ls3 || 'LS3', 'Üst', Boolean(s.activeSensors?.ls3)],
  ];
  for (const [fy, lbl, floorName, active] of floors) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = active ? '#22c55e' : isLight ? '#cbd5e1' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(shaftX, fy);
    ctx.lineTo(shaftX + shaftW, fy);
    ctx.stroke();
    ctx.restore();
    drawLimitBadge(ctx, shaftX + shaftW + 10, fy, lbl, floorName, active, isLight, 'left');
  }

  ctx.strokeStyle = isLight ? '#475569' : '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 36);
  ctx.lineTo(w / 2, cabY);
  ctx.stroke();

  const cabW = shaftW - 22;
  const cabX = (w - cabW) / 2;
  ctx.fillStyle = isLight ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = s.motor1Dir !== 0 ? '#38bdf8' : isLight ? '#334155' : '#64748b';
  ctx.lineWidth = 2;
  ctx.fillRect(cabX, cabY, cabW, 42);
  ctx.strokeRect(cabX, cabY, cabW, 42);

  ctx.fillStyle = isLight ? '#cbd5e1' : '#0b1120';
  ctx.fillRect(cabX + 10, cabY + 8, cabW - 20, 26);
  ctx.fillStyle = isLight ? '#0f172a' : '#38bdf8';
  ctx.font = '700 10.5px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(s.position * 100)}%`, w / 2, cabY + 25);
}

function drawConveyor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  timeMs: number
): void {
  const beltX = 28;
  const beltW = Math.max(120, w - 56);
  const beltY = h * 0.58;
  const beltH = 26;

  drawMotorWheel(ctx, w / 2, 34, 15, s.motor1Dir, s.motor1Speed, timeMs, s.bindings.motor || 'MO1', isLight);

  ctx.fillStyle = isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = isLight ? '#475569' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(beltX, beltY, beltW, beltH, 13);
  ctx.fill();
  ctx.stroke();

  const phase = s.motor1Dir !== 0 ? ((timeMs / 1000) * s.motor1Dir * s.motor1Speed * 60) % 24 : 0;
  ctx.save();
  ctx.strokeStyle = s.motor1Dir !== 0 ? '#38bdf8' : isLight ? '#64748b' : '#475569';
  ctx.lineWidth = 1.6;
  for (let x = beltX + 18 + ((phase + 24) % 24); x < beltX + beltW - 14; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x - 4, beltY + 8);
    ctx.lineTo(x + 2, beltY + beltH / 2);
    ctx.lineTo(x - 4, beltY + beltH - 8);
    ctx.stroke();
  }
  ctx.restore();

  for (const rx of [beltX + 13, beltX + beltW - 13]) {
    ctx.fillStyle = isLight ? '#475569' : '#0f172a';
    ctx.beginPath();
    ctx.arc(rx, beltY + beltH / 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const boxW = 34;
  const boxH = 30;
  const travelW = beltW - 24 - boxW;
  const boxX = beltX + 12 + s.position * Math.max(10, travelW);
  const boxY = beltY - boxH - 1;
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.beginPath();
  ctx.moveTo(boxX + 6, boxY + 10);
  ctx.lineTo(boxX + boxW - 6, boxY + 10);
  ctx.stroke();

  drawLimitBadge(ctx, beltX + 8, beltY + beltH + 20, s.bindings.ls1 || 'LS1', 'Sol', Boolean(s.activeSensors?.ls1), isLight, 'left');
  drawLimitBadge(ctx, beltX + beltW - 8, beltY + beltH + 20, s.bindings.ls2 || 'LS2', 'Sağ', Boolean(s.activeSensors?.ls2), isLight, 'right');
}

export function drawMotorWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  dir: number,
  spd: number,
  timeMs: number,
  label: string,
  isLight: boolean
): void {
  const active = spd > 0.01;
  ctx.save();
  ctx.fillStyle = isLight ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = active ? '#22c55e' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const ang = active ? ((timeMs / 1000) * (dir || 1) * spd * 8) : 0;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ang) * (r - 3), cy + Math.sin(ang) * (r - 3));
  ctx.lineTo(cx - Math.cos(ang) * (r - 3), cy - Math.sin(ang) * (r - 3));
  ctx.stroke();

  ctx.fillStyle = active ? '#22c55e' : isLight ? '#334155' : '#94a3b8';
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, cx + r + 6, cy + 4);
  ctx.restore();
}

export function drawLimitBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  sub: string,
  active: boolean,
  isLight: boolean,
  align: CanvasTextAlign
): void {
  ctx.save();
  ctx.fillStyle = active ? '#22c55e' : isLight ? '#475569' : '#94a3b8';
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = align;
  ctx.fillText(`${active ? '●' : '○'} ${label}`, x, y);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 9px "Segoe UI", sans-serif';
  ctx.fillText(sub, x, y + 11);
  ctx.restore();
}
