import {
  draw3PhSource,
  drawGroundPE,
  drawMotor3Ph,
  drawSingleTerminal,
} from './symbols_ansi';

export function drawIecSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  pressed: boolean
): void {
  switch (type) {
    case 'push_button':
      drawIecNO(ctx, pressed);
      break;
    case 'push_button_nc':
      drawIecNC(ctx, pressed);
      break;
    case 'contactor_coil':
      drawIecCoil(ctx);
      break;
    case 'resistor':
      drawIecResistor(ctx);
      break;
    case 'motor_3ph':
      drawMotor3Ph(ctx);
      break;
    case 'ground_pe':
      drawGroundPE(ctx);
      break;
    case 'src_l1':
      drawSingleTerminal(ctx, 'L1', '#A0522D');
      break;
    case 'src_l2':
      drawSingleTerminal(ctx, 'L2', '#94a3b8');
      break;
    case 'src_l3':
      drawSingleTerminal(ctx, 'L3', '#9E9E9E');
      break;
    case 'src_n':
      drawSingleTerminal(ctx, 'N', '#2196F3');
      break;
    case 'src_3ph':
      draw3PhSource(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
  }
}

function drawIecNO(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  if (pressed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(12, -12);
  }
  ctx.moveTo(0, -6);
  ctx.lineTo(0, -18);
  ctx.moveTo(-7, -18);
  ctx.lineTo(7, -18);
  ctx.stroke();
}

function drawIecNC(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(14, -10);
  if (pressed) {
    ctx.moveTo(-14, 0);
    ctx.lineTo(10, -14);
  } else {
    ctx.moveTo(-14, 0);
    ctx.lineTo(16, -8);
  }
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
