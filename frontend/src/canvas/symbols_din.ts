import { drawCommonSourceOrMotor } from './symbols_common';

export function drawDinSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  pressed: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawDinNOButton(ctx, pressed);
      break;
    case 'push_button_nc':
      drawDinNCButton(ctx, pressed);
      break;
    case 'contactor_coil':
      drawDinCoil(ctx);
      break;
    case 'resistor':
      drawDinResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawDinNOButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (pressed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  if (pressed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(12, -10);
  }
  ctx.stroke();
  ctx.restore();

  drawActuatorPlunger(ctx, pressed ? -2 : -6);
}

function drawDinNCButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(14, -9);
  ctx.stroke();

  ctx.save();
  if (pressed) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  if (pressed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(11, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  drawActuatorPlunger(ctx, pressed ? -7 : -5);
}

function drawActuatorPlunger(ctx: CanvasRenderingContext2D, baseY: number): void {
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  ctx.lineTo(0, -18);
  ctx.stroke();
  ctx.restore();

  // DIN rectangular push cap
  ctx.beginPath();
  ctx.moveTo(-8, -16);
  ctx.lineTo(-8, -22);
  ctx.lineTo(8, -22);
  ctx.lineTo(8, -16);
  ctx.stroke();
}

function drawDinCoil(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-22, -14, 44, 28);
  ctx.strokeRect(-22, -14, 44, 28);

  ctx.beginPath();
  ctx.moveTo(-16, -14);
  ctx.lineTo(-16, 14);
  ctx.moveTo(16, -14);
  ctx.lineTo(16, 14);
  ctx.stroke();
}

function drawDinResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-20, -8, 40, 16);
  ctx.strokeRect(-20, -8, 40, 16);
}
