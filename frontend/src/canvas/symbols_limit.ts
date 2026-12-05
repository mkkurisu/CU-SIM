import type { Pin, SymbolStandard } from '../types/circuit';

export function drawLimitSwitch(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  standard: SymbolStandard,
  latching: boolean,
  isLight: boolean,
  pins: Pin[] = []
): void {
  // 3-pin layout matching jog_3pin: COM (-40,-20), NC (40,-20), NO (40,20)
  ctx.beginPath();
  ctx.moveTo(pins[0]?.relX ?? -40, -20);
  ctx.lineTo(-32, -20);
  ctx.lineTo(-32, 20);
  ctx.lineTo(-14, 20);
  ctx.moveTo(-32, -20);
  ctx.lineTo(-14, -20);
  ctx.moveTo(14, -20);
  ctx.lineTo(pins[1]?.relX ?? 40, -20);
  ctx.moveTo(14, 20);
  ctx.lineTo(pins[2]?.relX ?? 40, 20);
  if (standard !== 'ANSI') {
    ctx.moveTo(14, -20);
    ctx.lineTo(14, -29);
  }
  ctx.stroke();

  if (standard === 'ANSI') {
    drawAnsiTerminalsAndBars(ctx, active);
  } else {
    drawIecDinBlades(ctx, active);
  }

  // Mechanical actuator stem connecting upper/lower contacts & roller cam lever at top
  const depressY = active ? 5 : 0;
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, -34 + depressY);
  ctx.lineTo(0, 14 + depressY * 0.4);
  ctx.stroke();
  ctx.restore();

  if (latching) {
    ctx.beginPath();
    ctx.moveTo(-5, -29 + depressY);
    ctx.lineTo(0, -32 + depressY);
    ctx.lineTo(0, -34 + depressY);
    ctx.stroke();
  }

  // Roller lever arm & roller wheel (ANSI / DIN / IEC standard mechanical limit actuator)
  const leverStartX = -10;
  const leverStartY = -34 + depressY;
  const wheelX = 6;
  const wheelY = -43 + depressY;

  ctx.save();
  ctx.strokeStyle = active ? '#22c55e' : ctx.strokeStyle;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leverStartX, leverStartY);
  ctx.lineTo(wheelX, wheelY);
  ctx.stroke();

  ctx.fillStyle = active ? '#22c55e' : isLight ? '#ffffff' : '#0f172a';
  ctx.beginPath();
  ctx.arc(wheelX, wheelY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner hub dot inside the roller wheel
  ctx.fillStyle = active ? '#052e16' : isLight ? '#334155' : '#94a3b8';
  ctx.beginPath();
  ctx.arc(wheelX, wheelY, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAnsiTerminalsAndBars(ctx: CanvasRenderingContext2D, active: boolean): void {
  for (const [x, y] of [[-14, -20], [14, -20], [-14, 20], [14, 20]]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Upper NC contact bar (opens downward when actuated)
  ctx.save();
  if (active) ctx.strokeStyle = '#f59e0b';
  const ncY = active ? -8 : -17.5;
  ctx.beginPath();
  ctx.moveTo(-16, ncY);
  ctx.lineTo(16, ncY);
  ctx.moveTo(0, ncY);
  ctx.lineTo(0, ncY - 12);
  ctx.stroke();
  ctx.restore();

  // Lower NO contact bar (closes downward onto terminals when actuated)
  ctx.save();
  if (active) ctx.strokeStyle = '#22c55e';
  const noY = active ? 18 : 9;
  ctx.beginPath();
  ctx.moveTo(-16, noY);
  ctx.lineTo(16, noY);
  ctx.moveTo(0, noY);
  ctx.lineTo(0, noY - 11);
  ctx.stroke();
  ctx.restore();
}

function drawIecDinBlades(ctx: CanvasRenderingContext2D, active: boolean): void {
  // Upper NC blade
  ctx.save();
  if (active) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  if (active) {
    ctx.moveTo(-14, -20);
    ctx.lineTo(10, -34);
  } else {
    ctx.moveTo(-14, -20);
    ctx.lineTo(17, -27);
  }
  ctx.stroke();
  ctx.restore();

  // Lower NO blade
  ctx.save();
  if (active) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  if (active) {
    ctx.moveTo(-14, 20);
    ctx.lineTo(14, 17);
    ctx.lineTo(14, 20);
  } else {
    ctx.moveTo(-14, 20);
    ctx.lineTo(12, 9);
  }
  ctx.stroke();
  ctx.restore();
}
