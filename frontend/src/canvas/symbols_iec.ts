import { drawCommonSourceOrMotor } from './symbols_common';

export function drawIecSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  active: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawIecNO(ctx, active, true, false);
      break;
    case 'push_button_nc':
      drawIecNC(ctx, active, true, false);
      break;
    case 'contact_no':
      drawIecNO(ctx, active, false, false);
      break;
    case 'contact_nc':
      drawIecNC(ctx, active, false, false);
      break;
    case 'timer_contact_no':
      drawIecNO(ctx, active, false, true);
      break;
    case 'timer_contact_nc':
      drawIecNC(ctx, active, false, true);
      break;
    case 'contactor_coil':
      drawIecCoil(ctx, active, false);
      break;
    case 'timer_coil':
      drawIecCoil(ctx, active, true);
      break;
    case 'resistor':
      drawIecResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawIecNO(
  ctx: CanvasRenderingContext2D,
  closed: boolean,
  isButton: boolean,
  timed: boolean
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (closed) ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  if (closed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(12, -11);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawIecPushHead(ctx, closed ? -1 : -6);
  if (timed) drawIecTimingUmbrella(ctx);
}

function drawIecNC(
  ctx: CanvasRenderingContext2D,
  opened: boolean,
  isButton: boolean,
  timed: boolean
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(14, -9);
  ctx.stroke();

  ctx.save();
  if (opened) ctx.strokeStyle = '#f59e0b';
  ctx.beginPath();
  if (opened) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(10, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawIecPushHead(ctx, opened ? -7 : -4);
  if (timed) drawIecTimingUmbrella(ctx);
}

function drawIecPushHead(ctx: CanvasRenderingContext2D, bladeY: number): void {
  ctx.save();
  ctx.setLineDash([2.5, 2.5]);
  ctx.beginPath();
  ctx.moveTo(0, bladeY);
  ctx.lineTo(0, -19);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-3, -13);
  ctx.lineTo(3, -15);
  ctx.lineTo(-3, -17);
  ctx.moveTo(-7, -18);
  ctx.lineTo(-7, -23);
  ctx.lineTo(7, -23);
  ctx.lineTo(7, -18);
  ctx.stroke();
}

function drawIecTimingUmbrella(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, 12);
  ctx.arc(0, 16, 7, Math.PI, 0, false);
  ctx.stroke();
}

function drawIecCoil(
  ctx: CanvasRenderingContext2D,
  energized: boolean,
  isTimer: boolean
): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (energized) {
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#22c55e';
  }
  ctx.fillRect(-22, -14, 44, 28);
  ctx.strokeRect(-22, -14, 44, 28);

  if (isTimer) {
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.lineTo(-10, 14);
    ctx.moveTo(-22, -14);
    ctx.lineTo(-10, 14);
    ctx.moveTo(-22, 14);
    ctx.lineTo(-10, -14);
    ctx.stroke();
  }
  ctx.restore();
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
