import { drawCommonSourceOrMotor } from './symbols_common';

export function drawIecSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  pressed: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawIecNOButton(ctx, pressed);
      break;
    case 'push_button_nc':
      drawIecNCButton(ctx, pressed);
      break;
    case 'contactor_coil':
      drawIecCoil(ctx);
      break;
    case 'resistor':
      drawIecResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawIecNOButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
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
    ctx.lineTo(12, -11);
  }
  ctx.stroke();
  ctx.restore();

  drawIecPushHead(ctx, pressed ? -1 : -6);
}

function drawIecNCButton(ctx: CanvasRenderingContext2D, pressed: boolean): void {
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
    ctx.lineTo(10, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  drawIecPushHead(ctx, pressed ? -7 : -4);
}

// IEC 60617 manual pushbutton actuator with dashed link and return spring.
function drawIecPushHead(ctx: CanvasRenderingContext2D, bladeY: number): void {
  ctx.save();
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  ctx.moveTo(0, bladeY);
  ctx.lineTo(0, -19);
  ctx.stroke();
  ctx.restore();

  // Return spring zig-zag along link
  ctx.beginPath();
  ctx.moveTo(-3, -13);
  ctx.lineTo(3, -15);
  ctx.lineTo(-3, -17);
  // IEC pushbutton cap (flat top with open side wings)
  ctx.moveTo(-7, -18);
  ctx.lineTo(-7, -23);
  ctx.lineTo(7, -23);
  ctx.lineTo(7, -18);
  ctx.stroke();
}

function drawIecCoil(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-22, -14, 44, 28);
  ctx.strokeRect(-22, -14, 44, 28);
}

function drawIecResistor(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-20, -8, 40, 16);
  ctx.strokeRect(-20, -8, 40, 16);
}
