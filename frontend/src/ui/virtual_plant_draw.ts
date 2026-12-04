import type { ScenarioSnapshot } from '../types/circuit';
import { drawGate, drawWaterTank } from './virtual_plant_draw_extra';

export interface PlantAnimState {
  animTime: number;
  m1Angle: number;
  m2Angle: number;
  m3Angle: number;
  beltPhase: number;
}

export function drawVirtualPlantScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  snap: ScenarioSnapshot,
  isLight: boolean,
  anim: PlantAnimState
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = isLight ? '#f1f5f9' : '#0b1120';
  ctx.fillRect(0, 0, w, h);

  switch (snap.type) {
    case 'elevator':
      drawElevator(ctx, w, h, snap, isLight, anim);
      break;
    case 'conveyor':
      drawConveyor(ctx, w, h, snap, isLight, anim);
      break;
    case 'gate':
      drawGate(ctx, w, h, snap, isLight, anim);
      break;
    case 'water_tank':
      drawWaterTank(ctx, w, h, snap, isLight, anim);
      break;
  }
}

function drawElevator(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: ScenarioSnapshot,
  isLight: boolean,
  anim: PlantAnimState
): void {
  const shaftW = Math.min(110, w * 0.44);
  const shaftX = (w - shaftW) / 2;
  const topY = 44;
  const botY = h - 24;
  const travelTop = topY + 14;
  const travelBot = botY - 46;
  const cabY = travelBot - s.position * (travelBot - travelTop);

  drawMotorWheel(ctx, w / 2, 22, 14, s.motor1Speed, anim.m1Angle, s.bindings.motor || 'MO1', isLight);

  ctx.strokeStyle = s.faultActive ? '#ef4444' : isLight ? '#94a3b8' : '#334155';
  ctx.fillStyle = isLight ? '#e2e8f0' : '#0f172a';
  ctx.lineWidth = 2;
  ctx.fillRect(shaftX, topY, shaftW, botY - topY);
  ctx.strokeRect(shaftX, topY, shaftW, botY - topY);

  const floorY = (pos: number) => travelBot - pos * (travelBot - travelTop) + 21;
  const floors: Array<[number, string, string, boolean]> = [
    [floorY(0.05), s.bindings.ls1 || 'LS1', 'Zemin (%5)', Boolean(s.activeSensors?.ls1)],
    [floorY(0.5), s.bindings.ls2 || 'LS2', 'Orta (%50)', Boolean(s.activeSensors?.ls2)],
    [floorY(0.95), s.bindings.ls3 || 'LS3', 'Üst (%95)', Boolean(s.activeSensors?.ls3)],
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
  ctx.fillStyle = s.faultActive ? '#7f1d1d' : isLight ? '#ffffff' : '#1e293b';
  ctx.strokeStyle = s.faultActive ? '#ef4444' : s.motor1Dir !== 0 ? '#38bdf8' : isLight ? '#334155' : '#64748b';
  ctx.lineWidth = 2;
  ctx.fillRect(cabX, cabY, cabW, 42);
  ctx.strokeRect(cabX, cabY, cabW, 42);

  ctx.fillStyle = isLight ? '#cbd5e1' : '#0b1120';
  ctx.fillRect(cabX + 10, cabY + 8, cabW - 20, 26);
  ctx.fillStyle = s.faultActive ? '#fca5a5' : isLight ? '#0f172a' : '#38bdf8';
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
  anim: PlantAnimState
): void {
  const beltX = 28;
  const beltW = Math.max(120, w - 56);
  const beltY = h * 0.62;
  const beltH = 26;

  drawMotorWheel(ctx, s.pressEnabled ? w * 0.28 : w / 2, 26, 14, s.motor1Speed, anim.m1Angle, s.bindings.motor || 'MO1', isLight);

  ctx.fillStyle = isLight ? '#cbd5e1' : '#1e293b';
  ctx.strokeStyle = isLight ? '#475569' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(beltX, beltY, beltW, beltH, 13);
  ctx.fill();
  ctx.stroke();

  const shift = ((anim.beltPhase % 24) + 24) % 24;
  ctx.save();
  ctx.strokeStyle = s.motor1Dir !== 0 ? '#38bdf8' : isLight ? '#64748b' : '#475569';
  ctx.lineWidth = 1.6;
  for (let x = beltX + 18 + shift; x < beltX + beltW - 14; x += 24) {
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

  const boxW = 32;
  const boxH = s.faultKind === 'box_crushed' ? 14 : 28;
  const travelW = beltW - 24 - boxW;
  const fell = s.faultKind === 'box_fell_left' || s.faultKind === 'box_fell_right';
  const boxX = s.faultKind === 'box_fell_left' ? beltX - 24 : s.faultKind === 'box_fell_right' ? beltX + beltW - 8 : beltX + 12 + s.position * Math.max(10, travelW);
  const boxY = fell ? beltY + beltH + 14 : beltY - boxH - 1;

  if (s.pressEnabled) {
    const pressCx = beltX + 12 + 0.9 * Math.max(10, travelW) + boxW / 2;
    drawMotorWheel(ctx, w * 0.72, 26, 13, s.motor2Speed, anim.m2Angle, s.bindings.motor2 || 'MO2', isLight);
    const pistonTop = 50;
    const maxStroke = beltY - 10 - pistonTop;
    const headY = pistonTop + 14 + s.pressPos * Math.max(20, maxStroke - 24);
    ctx.fillStyle = isLight ? '#64748b' : '#475569';
    ctx.fillRect(pressCx - 4, pistonTop, 8, headY - pistonTop);
    ctx.fillStyle = s.faultKind === 'box_crushed' ? '#ef4444' : '#94a3b8';
    ctx.fillRect(pressCx - 18, headY, 36, 9);
    drawLimitBadge(ctx, pressCx + 24, pistonTop + maxStroke * 0.68, s.bindings.ls3 || 'LS3', 'Pres', Boolean(s.activeSensors?.ls3), isLight, 'left');
  }

  ctx.save();
  if (fell) {
    ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
    ctx.rotate(s.faultKind === 'box_fell_left' ? -0.45 : 0.45);
    ctx.translate(-(boxX + boxW / 2), -(boxY + boxH / 2));
  }
  ctx.fillStyle = s.faultActive ? '#dc2626' : '#d97706';
  ctx.strokeStyle = s.faultActive ? '#fca5a5' : '#fbbf24';
  ctx.lineWidth = 2;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.restore();

  const ls1X = beltX + 12 + 0.1 * Math.max(10, travelW);
  const ls2X = beltX + 12 + 0.9 * Math.max(10, travelW) + boxW;
  drawLimitBadge(ctx, ls1X, beltY + beltH + 20, s.bindings.ls1 || 'LS1', 'Sol %10', Boolean(s.activeSensors?.ls1), isLight, 'center');
  drawLimitBadge(ctx, ls2X, beltY + beltH + 20, s.bindings.ls2 || 'LS2', 'Sağ %90', Boolean(s.activeSensors?.ls2), isLight, 'center');
}

export function drawMotorWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  spd: number,
  angle: number,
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

  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(angle) * (r - 3), cy + Math.sin(angle) * (r - 3));
  ctx.lineTo(cx - Math.cos(angle) * (r - 3), cy - Math.sin(angle) * (r - 3));
  ctx.stroke();

  ctx.fillStyle = active ? '#22c55e' : isLight ? '#334155' : '#94a3b8';
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, cx + r + 5, cy + 4);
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
