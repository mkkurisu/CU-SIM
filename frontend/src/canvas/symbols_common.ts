export function drawCommonSourceOrMotor(
  ctx: CanvasRenderingContext2D,
  type: string,
  rotationDir: -1 | 0 | 1
): boolean {
  switch (type) {
    case 'src_l1':
      drawRoundTerminal(ctx, 'L1', '#A0522D', '#29170f', '#f5cba7');
      return true;
    case 'src_l2':
      drawRoundTerminal(ctx, 'L2', '#94a3b8', '#2C2F36', '#e2e8f0');
      return true;
    case 'src_l3':
      drawRoundTerminal(ctx, 'L3', '#9E9E9E', '#1e293b', '#e5e7eb');
      return true;
    case 'src_n':
      drawRoundTerminal(ctx, 'N', '#2196F3', '#0f253d', '#93c5fd');
      return true;
    case 'src_3ph':
      draw3PhSource(ctx);
      return true;
    case 'ground_pe':
      drawGroundPE(ctx);
      return true;
    case 'motor_3ph':
      drawMotor3Ph(ctx, rotationDir);
      return true;
    default:
      return false;
  }
}

function drawRoundTerminal(
  ctx: CanvasRenderingContext2D,
  name: string,
  strokeColor: string,
  fillColor: string,
  textColor: string
): void {
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-6, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '700 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, -6, 1);
  ctx.restore();
}

function draw3PhSource(ctx: CanvasRenderingContext2D): void {
  ctx.fillRect(-28, -32, 48, 64);
  ctx.strokeRect(-28, -32, 48, 64);

  const labels = ['L1', 'L2', 'L3'];
  const ys = [-20, 0, 20];
  ctx.font = '700 10px Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < labels.length; i++) {
    ctx.beginPath();
    ctx.moveTo(20, ys[i]);
    ctx.lineTo(40, ys[i]);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(labels[i], -20, ys[i]);
  }
}

// Falstad CircuitJS1 classic 3-bar tapering ground symbol.
function drawGroundPE(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(0, -2);
  ctx.moveTo(-14, -2);
  ctx.lineTo(14, -2);
  ctx.moveTo(-9, 4);
  ctx.lineTo(9, 4);
  ctx.moveTo(-4, 10);
  ctx.lineTo(4, 10);
  ctx.stroke();
  ctx.restore();
}

function drawMotor3Ph(
  ctx: CanvasRenderingContext2D,
  rotationDir: -1 | 0 | 1
): void {
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(-10, -20);
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(-40, 20);
  ctx.lineTo(-10, 20);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(16, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M 3~', 16, 1);

  drawMotorDirIndicator(ctx, 16, -32, rotationDir);
}

function drawMotorDirIndicator(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: -1 | 0 | 1
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
  if (dir === 1) {
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = '#22c55e';
  } else if (dir === -1) {
    ctx.fillStyle = '#0c4a6e';
    ctx.strokeStyle = '#38bdf8';
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#64748b';
  }
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();

  if (dir === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#64748b';
    ctx.fill();
  } else {
    ctx.strokeStyle = dir === 1 ? '#4ade80' : '#7dd3fc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (dir === 1) {
      ctx.arc(cx, cy, 4.5, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.moveTo(cx + 4.5, cy);
      ctx.lineTo(cx + 1.5, cy - 2);
    } else {
      ctx.arc(cx, cy, 4.5, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.moveTo(cx - 4.5, cy);
      ctx.lineTo(cx - 1.5, cy - 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}
