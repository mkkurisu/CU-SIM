import { drawCommonSourceOrMotor } from './symbols_common';

export function drawAnsiSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  active: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawAnsiNOButton(ctx, active);
      break;
    case 'push_button_nc':
      drawAnsiNCButton(ctx, active);
      break;
    case 'contact_no':
      drawAnsiContactNO(ctx, active, false);
      break;
    case 'contact_nc':
      drawAnsiContactNC(ctx, active, false);
      break;
    case 'timer_contact_no':
      drawAnsiContactNO(ctx, active, true);
      break;
    case 'timer_contact_nc':
      drawAnsiContactNC(ctx, active, true);
      break;
    case 'contactor_coil':
      drawAnsiCoil(ctx, active, '');
      break;
    case 'timer_coil':
      drawAnsiCoil(ctx, active, 'TON');
      break;
    case 'resistor':
      drawAnsiResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawAnsiNOButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  drawLeads(ctx, 14);
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? -2 : -11;
  ctx.save();
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 11);
  ctx.moveTo(-7, barY - 11);
  ctx.lineTo(7, barY - 11);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiNCButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  drawLeads(ctx, 14);
  drawTerminalDot(ctx, -14, 0);
  drawTerminalDot(ctx, 14, 0);
  const barY = pressed ? 12 : 2.5;
  ctx.save();
  if (pressed) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-16, barY);
  ctx.lineTo(16, barY);
  ctx.moveTo(0, barY);
  ctx.lineTo(0, barY - 18);
  ctx.moveTo(-7, barY - 18);
  ctx.lineTo(7, barY - 18);
  ctx.stroke();
  ctx.restore();
}

function drawAnsiContactNO(
  ctx: CanvasRenderingContext2D,
  closed: boolean,
  timed: boolean
): void {
  drawLeads(ctx, 10);
  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-10, -12);
  ctx.lineTo(-10, 12);
  ctx.moveTo(10, -12);
  ctx.lineTo(10, 12);
  if (closed) {
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
  }
  ctx.stroke();
  ctx.restore();
  if (timed) drawOnDelayUmbrella(ctx);
}

function drawAnsiContactNC(
  ctx: CanvasRenderingContext2D,
  opened: boolean,
  timed: boolean
): void {
  drawLeads(ctx, 10);
  ctx.save();
  if (opened) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-10, -12);
  ctx.lineTo(-10, 12);
  ctx.moveTo(10, -12);
  ctx.lineTo(10, 12);
  if (!opened) {
    ctx.moveTo(-15, 11);
    ctx.lineTo(15, -11);
  }
  ctx.stroke();
  ctx.restore();
  if (timed) drawOnDelayUmbrella(ctx);
}

function drawOnDelayUmbrella(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, 14);
  ctx.arc(0, 18, 7, Math.PI, 0, false);
  ctx.stroke();
}

function drawAnsiCoil(
  ctx: CanvasRenderingContext2D,
  energized: boolean,
  tag: string
): void {
  drawLeads(ctx, 18);
  ctx.save();
  if (energized) {
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (tag) {
    ctx.fillStyle = energized ? '#86efac' : '#cbd5e1';
    ctx.font = '700 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, 1);
  }
  ctx.restore();
}

function drawAnsiResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.lineTo(-15, -8);
  ctx.lineTo(-5, 8);
  ctx.lineTo(5, -8);
  ctx.lineTo(15, 8);
  ctx.lineTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
}

function drawLeads(ctx: CanvasRenderingContext2D, gap: number): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-gap, 0);
  ctx.moveTo(gap, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
}

function drawTerminalDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
