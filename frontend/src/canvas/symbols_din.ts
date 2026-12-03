import { drawCommonSourceOrMotor } from './symbols_common';

export function drawDinSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  active: boolean,
  rotationDir: -1 | 0 | 1
): void {
  if (drawCommonSourceOrMotor(ctx, type, rotationDir)) return;

  switch (type) {
    case 'push_button':
      drawDinNO(ctx, active, true, false);
      break;
    case 'push_button_nc':
      drawDinNC(ctx, active, true, false);
      break;
    case 'contact_no':
      drawDinNO(ctx, active, false, false);
      break;
    case 'contact_nc':
      drawDinNC(ctx, active, false, false);
      break;
    case 'timer_contact_no':
      drawDinNO(ctx, active, false, true);
      break;
    case 'timer_contact_nc':
      drawDinNC(ctx, active, false, true);
      break;
    case 'contactor_coil':
      drawDinCoil(ctx, active, false);
      break;
    case 'timer_coil':
      drawDinCoil(ctx, active, true);
      break;
    case 'resistor':
      drawDinResistor(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawDinNO(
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
    ctx.lineTo(12, -10);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawActuatorPlunger(ctx, closed ? -2 : -6);
  if (timed) drawTimingUmbrella(ctx);
}

function drawDinNC(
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
    ctx.lineTo(11, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(17, -7);
  }
  ctx.stroke();
  ctx.restore();

  if (isButton) drawActuatorPlunger(ctx, opened ? -7 : -5);
  if (timed) drawTimingUmbrella(ctx);
}

function drawActuatorPlunger(ctx: CanvasRenderingContext2D, baseY: number): void {
  ctx.save();
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  ctx.lineTo(0, -18);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-8, -16);
  ctx.lineTo(-8, -22);
  ctx.lineTo(8, -22);
  ctx.lineTo(8, -16);
  ctx.stroke();
}

function drawTimingUmbrella(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, 12);
  ctx.arc(0, 16, 7, Math.PI, 0, false);
  ctx.stroke();
}

function drawDinCoil(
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
  } else {
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(-16, 14);
    ctx.moveTo(16, -14);
    ctx.lineTo(16, 14);
    ctx.stroke();
  }
  ctx.restore();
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
