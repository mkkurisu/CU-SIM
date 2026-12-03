import { drawCommonSourceOrMotor } from './symbols_common';

export function drawAnsiSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  pressed: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawAnsiNOButton(ctx, pressed);
      break;
    case 'push_button_nc':
      drawAnsiNCButton(ctx, pressed);
      break;
    case 'contactor_coil':
      drawAnsiCoil(ctx);
      break;
    case 'resistor':
      drawAnsiResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

// ANSI/NEMA Start (NO) pushbutton: bridging bar above terminals with top push stem.
function drawAnsiNOButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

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

// ANSI/NEMA Stop (NC) pushbutton: bridging bar below terminals touching when unpressed.
function drawAnsiNCButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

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

function drawTerminalDot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawAnsiCoil(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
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
