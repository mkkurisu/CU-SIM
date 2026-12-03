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

export function drawSignalLamp(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  colorName: string,
  isLight: boolean
): void {
  const palette: Record<string, string> = {
    green: '#22c55e',
    red: '#ef4444',
    yellow: '#facc15',
  };
  const glow = palette[colorName] || palette.green;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-16, 0);
  ctx.moveTo(16, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (active) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 18;
    ctx.fillStyle = glow;
    ctx.strokeStyle = '#ffffff';
  } else {
    ctx.fillStyle = isLight ? '#e2e8f0' : '#1e293b';
  }
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = active ? '#0f172a' : ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(-11, -11);
  ctx.lineTo(11, 11);
  ctx.moveTo(-11, 11);
  ctx.lineTo(11, -11);
  ctx.stroke();
  ctx.restore();
}

export function drawFuse(ctx: CanvasRenderingContext2D, tripped: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.save();
  if (tripped) ctx.strokeStyle = '#ef4444';
  ctx.fillRect(-18, -9, 36, 18);
  ctx.strokeRect(-18, -9, 36, 18);
  ctx.beginPath();
  if (tripped) {
    ctx.moveTo(-18, 0);
    ctx.lineTo(-5, -7);
    ctx.moveTo(5, 7);
    ctx.lineTo(18, 0);
  } else {
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawThermalRelay(
  ctx: CanvasRenderingContext2D,
  heatPct: number,
  tripped: boolean,
  rot: number
): void {
  for (const y of [-40, 0, 40]) {
    ctx.beginPath();
    ctx.moveTo(-40, y);
    ctx.lineTo(tripped ? -10 : -12, y);
    ctx.moveTo(tripped ? 10 : 12, y);
    ctx.lineTo(40, y);
    ctx.stroke();

    ctx.save();
    if (tripped) ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    if (tripped) {
      ctx.moveTo(-10, y);
      ctx.lineTo(6, y - 10);
    } else {
      ctx.moveTo(-12, y);
      ctx.lineTo(-4, y);
      ctx.lineTo(-4, y - 6);
      ctx.lineTo(4, y - 6);
      ctx.lineTo(4, y);
      ctx.lineTo(12, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  drawThreePoleTie(ctx);

  const pct = Math.min(100, Math.max(0, heatPct)) / 100;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = tripped ? '#ef4444' : '#64748b';
  ctx.fillRect(-20, 50, 40, 8);
  ctx.strokeRect(-20, 50, 40, 8);
  if (pct > 0) {
    ctx.fillStyle = tripped ? '#ef4444' : pct > 0.7 ? '#f59e0b' : '#22c55e';
    ctx.fillRect(-19, 51, 38 * pct, 6);
  }
  ctx.restore();

  if (tripped) {
    drawUprightText(ctx, 'TRIP', 0, 68, rot, '700 10px Consolas, monospace', '#ef4444');
  }
}
