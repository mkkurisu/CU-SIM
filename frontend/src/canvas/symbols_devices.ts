import type { Component, Pin, SymbolStandard } from '../types/circuit';

export function drawUprightText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  rotationDeg: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'center',
  flipX = false,
  flipY = false
): void {
  ctx.save();
  ctx.translate(x, y);
  if (flipX || flipY) ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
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
  isLight: boolean,
  halfLen = 40
): void {
  const palette: Record<string, string> = {
    green: '#22c55e',
    red: '#ef4444',
    yellow: '#facc15',
  };
  const glow = palette[colorName] || palette.green;
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(-16, 0);
  ctx.moveTo(16, 0);
  ctx.lineTo(halfLen, 0);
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

export function drawFuse(
  ctx: CanvasRenderingContext2D,
  tripped: boolean,
  standard: SymbolStandard,
  leftX = -40,
  rightX = 40
): void {
  ctx.beginPath();
  ctx.moveTo(leftX, 0);
  ctx.lineTo(-18, 0);
  ctx.moveTo(18, 0);
  ctx.lineTo(rightX, 0);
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
  } else if (standard === 'ANSI') {
    // ANSI hollow fuse body with two vertical interior lines near left & right edges
    ctx.moveTo(-12, -9);
    ctx.lineTo(-12, 9);
    ctx.moveTo(12, -9);
    ctx.lineTo(12, 9);
  } else {
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawFuse3Ph(
  ctx: CanvasRenderingContext2D,
  tripped: boolean,
  standard: SymbolStandard,
  pins: Pin[] = []
): void {
  const ys = [-40, 0, 40];
  for (let i = 0; i < ys.length; i++) {
    ctx.save();
    ctx.translate(0, ys[i]);
    drawFuse(ctx, tripped, standard, pins[i * 2]?.relX ?? -40, pins[i * 2 + 1]?.relX ?? 40);
    ctx.restore();
  }
  drawThreePoleTie(ctx);
}

export function drawThermalRelay(
  ctx: CanvasRenderingContext2D,
  heatPct: number,
  tripped: boolean,
  rot: number,
  standard: SymbolStandard,
  isLight: boolean,
  timeMs = 0,
  pins: Pin[] = []
): void {
  // Dashed boundary frame around all 3 thermal elements
  ctx.save();
  ctx.strokeStyle = tripped ? '#ef4444' : 'rgba(148, 163, 184, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(-26, -52, 52, 104);
  ctx.restore();

  // Real thermal overload relays do NOT open the 3-phase main power path: keep heater symbols intact.
  const ys = [-40, 0, 40];
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i];
    ctx.beginPath();
    ctx.moveTo(pins[i * 2]?.relX ?? -40, y);
    ctx.lineTo(-14, y);
    ctx.moveTo(14, y);
    ctx.lineTo(pins[i * 2 + 1]?.relX ?? 40, y);
    ctx.stroke();

    ctx.beginPath();
    if (standard === 'ANSI') {
      ctx.moveTo(-14, y);
      ctx.bezierCurveTo(-9, y + 10, -2, y + 10, 0, y);
      ctx.bezierCurveTo(2, y - 10, 9, y - 10, 14, y);
    } else {
      ctx.moveTo(-14, y);
      ctx.lineTo(-5, y);
      ctx.lineTo(-5, y - 6);
      ctx.lineTo(5, y - 6);
      ctx.lineTo(5, y);
      ctx.lineTo(14, y);
    }
    ctx.stroke();
  }

  // Heat gauge bar cleanly below dashed boundary (y=58) with °C mark at bottom-left; pulses red when tripped.
  const pct = tripped ? 1 : Math.min(100, Math.max(0, heatPct)) / 100;
  const blinkBright = Math.floor(timeMs / 280) % 2 === 0;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = tripped ? '#ef4444' : '#64748b';
  ctx.fillRect(-20, 58, 40, 8);
  ctx.strokeRect(-20, 58, 40, 8);
  if (pct > 0) {
    ctx.fillStyle = tripped
      ? blinkBright ? '#ef4444' : '#991b1b'
      : pct > 0.7 ? '#f59e0b' : '#22c55e';
    ctx.fillRect(-19, 59, 38 * pct, 6);
  }
  ctx.restore();

  drawUprightText(
    ctx,
    '°C',
    -23,
    65,
    rot,
    '700 9.5px "Segoe UI", sans-serif',
    tripped ? '#ef4444' : isLight ? '#334155' : '#cbd5e1',
    'right'
  );
}

export function drawTextNote(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  isLight: boolean
): void {
  const rawText = String(comp.props?.text ?? comp.label ?? 'Metin');
  const rawSize = Number(comp.props?.fontSize ?? 18);
  const fontSize = Math.min(48, Math.max(10, Number.isFinite(rawSize) ? rawSize : 18));
  const defaultColor = isLight ? '#0f172a' : '#f1f5f9';
  const color = typeof comp.props?.color === 'string' && comp.props.color ? comp.props.color : defaultColor;
  const lines = rawText.split(/\r?\n/);
  const lineH = fontSize * 1.25;

  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `600 ${fontSize}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = -((lines.length - 1) * lineH) / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], 0, startY + i * lineH);
  }
  ctx.restore();
}
