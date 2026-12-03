export function drawCommonSourceOrMotor(
  ctx: CanvasRenderingContext2D,
  type: string,
  rotationDeg: number,
  rotationDir: -1 | 0 | 1
): boolean {
  switch (type) {
    case 'src_l1':
      drawRoundTerminal(ctx, 'L1', '#A0522D', '#29170f', '#f5cba7', rotationDeg);
      return true;
    case 'src_l2':
      drawRoundTerminal(ctx, 'L2', '#94a3b8', '#2C2F36', '#e2e8f0', rotationDeg);
      return true;
    case 'src_l3':
      drawRoundTerminal(ctx, 'L3', '#9E9E9E', '#1e293b', '#e5e7eb', rotationDeg);
      return true;
    case 'src_n':
      drawRoundTerminal(ctx, 'N', '#2196F3', '#0f253d', '#93c5fd', rotationDeg);
      return true;
    case 'src_3ph':
      draw3PhSource(ctx, rotationDeg);
      return true;
    case 'ground_pe':
      drawGroundPE(ctx);
      return true;
    case 'motor_3ph':
      drawMotor3Ph(ctx, rotationDeg, rotationDir);
      return true;
    default:
      return false;
  }
}

// Draws text always horizontally upright regardless of parent component rotation.
export function drawUprightText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  rotationDeg: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'center'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-rotationDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

export function drawThreePoleTie(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, 40);
  ctx.stroke();
  ctx.restore();
}

export function drawTimingArc(
  ctx: CanvasRenderingContext2D,
  kind: 'TON' | 'TOF' | null
): void {
  if (!kind) return;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, 13);
  if (kind === 'TON') {
    ctx.arc(0, 17, 7, Math.PI, 0, false);
  } else {
    ctx.arc(0, 11, 7, 0, Math.PI, false);
  }
  ctx.stroke();
}

function drawRoundTerminal(
  ctx: CanvasRenderingContext2D,
  name: string,
  strokeColor: string,
  fillColor: string,
  textColor: string,
  rotationDeg: number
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
  ctx.restore();

  drawUprightText(
    ctx,
    name,
    -6,
    0,
    rotationDeg,
    '700 11px "Segoe UI", sans-serif',
    textColor
  );
}

// 3-phase source block with 40px spacing (L1=-40, L2=0, L3=+40).
function draw3PhSource(ctx: CanvasRenderingContext2D, rotationDeg: number): void {
  ctx.fillRect(-28, -54, 48, 108);
  ctx.strokeRect(-28, -54, 48, 108);

  const labels = ['L1', 'L2', 'L3'];
  const ys = [-40, 0, 40];
  for (let i = 0; i < labels.length; i++) {
    ctx.beginPath();
    ctx.moveTo(20, ys[i]);
    ctx.lineTo(40, ys[i]);
    ctx.stroke();
    drawUprightText(
      ctx,
      labels[i],
      -10,
      ys[i],
      rotationDeg,
      '700 11px Consolas, monospace',
      '#e2e8f0'
    );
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

// 3-phase motor with 40px pin spacing and 45-degree angled outer leads to circle edge.
function drawMotor3Ph(
  ctx: CanvasRenderingContext2D,
  rotationDeg: number,
  rotationDir: -1 | 0 | 1
): void {
  // Circle at (16, 0), radius 26 => 45-deg edge points at (16 - 18.38, ±18.38) = (-2.38, ±18.38)
  ctx.beginPath();
  ctx.moveTo(-40, -40);
  ctx.lineTo(-24, -40);
  ctx.lineTo(-2.38, -18.38);

  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);

  ctx.moveTo(-40, 40);
  ctx.lineTo(-24, 40);
  ctx.lineTo(-2.38, 18.38);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(16, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawUprightText(
    ctx,
    'M 3~',
    16,
    0,
    rotationDeg,
    '700 13px "Segoe UI", sans-serif',
    '#e2e8f0'
  );
  drawMotorDirIndicator(ctx, 16, -36, rotationDir);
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
