export function drawAnsiSymbol(
  ctx: CanvasRenderingContext2D,
  type: string,
  pressed: boolean
): void {
  switch (type) {
    case 'push_button':
      drawAnsiNO(ctx, pressed);
      break;
    case 'push_button_nc':
      drawAnsiNC(ctx, pressed);
      break;
    case 'contactor_coil':
      drawAnsiCoil(ctx);
      break;
    case 'resistor':
      drawAnsiResistor(ctx);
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

function drawAnsiNO(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(-10, -12);
  ctx.lineTo(-10, 12);
  ctx.moveTo(10, -12);
  ctx.lineTo(10, 12);
  ctx.stroke();
  if (pressed) {
    ctx.save();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAnsiNC(ctx: CanvasRenderingContext2D, pressed: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(-10, -12);
  ctx.lineTo(-10, 12);
  ctx.moveTo(10, -12);
  ctx.lineTo(10, 12);
  ctx.stroke();
  if (!pressed) {
    ctx.beginPath();
    ctx.moveTo(-16, 12);
    ctx.lineTo(16, -12);
    ctx.stroke();
  }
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

export function drawMotor3Ph(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(-18, -20);
  ctx.moveTo(-40, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(-40, 20);
  ctx.lineTo(-18, 20);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(8, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M 3~', 8, 1);
}

export function drawGroundPE(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(0, 0);
  ctx.moveTo(-16, 0);
  ctx.lineTo(16, 0);
  ctx.moveTo(-10, 6);
  ctx.lineTo(10, 6);
  ctx.moveTo(-4, 12);
  ctx.lineTo(4, 12);
  ctx.stroke();
  ctx.restore();
}

export function drawSingleTerminal(
  ctx: CanvasRenderingContext2D,
  name: string,
  color: string
): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = color;
  ctx.fillRect(-16, -12, 24, 24);
  ctx.strokeRect(-16, -12, 24, 24);
  ctx.fillStyle = color;
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, -4, 1);
  ctx.restore();
}

export function draw3PhSource(ctx: CanvasRenderingContext2D): void {
  ctx.fillRect(-28, -48, 48, 96);
  ctx.strokeRect(-28, -48, 48, 96);

  const labels = ['L1', 'L2', 'L3', 'N', 'PE'];
  const ys = [-40, -20, 0, 20, 40];
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < labels.length; i++) {
    ctx.beginPath();
    ctx.moveTo(20, ys[i]);
    ctx.lineTo(40, ys[i]);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(labels[i], -22, ys[i]);
  }
}
