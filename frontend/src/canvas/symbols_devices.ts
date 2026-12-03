import type { Component, SymbolStandard } from '../types/circuit';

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

export function drawFuse(
  ctx: CanvasRenderingContext2D,
  tripped: boolean,
  standard: SymbolStandard
): void {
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
  standard: SymbolStandard
): void {
  for (const y of [-40, 0, 40]) {
    ctx.save();
    ctx.translate(0, y);
    drawFuse(ctx, tripped, standard);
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
  isLight: boolean
): void {
  // Dashed boundary frame around all 3 thermal elements
  ctx.save();
  ctx.strokeStyle = tripped ? '#ef4444' : 'rgba(148, 163, 184, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(-26, -52, 52, 104);
  ctx.restore();

  for (const y of [-40, 0, 40]) {
    ctx.beginPath();
    ctx.moveTo(-40, y);
    ctx.lineTo(-14, y);
    ctx.moveTo(14, y);
    ctx.lineTo(40, y);
    ctx.stroke();

    ctx.save();
    if (tripped) ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    if (tripped) {
      ctx.moveTo(-14, y);
      ctx.lineTo(8, y - 9);
    } else if (standard === 'ANSI') {
      // ANSI inverted-S thermal heater element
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
    ctx.restore();
  }

  // Heat gauge bar cleanly below dashed boundary (y=58) with °C mark at bottom-left
  const pct = Math.min(100, Math.max(0, heatPct)) / 100;
  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = tripped ? '#ef4444' : '#64748b';
  ctx.fillRect(-20, 58, 40, 8);
  ctx.strokeRect(-20, 58, 40, 8);
  if (pct > 0) {
    ctx.fillStyle = tripped ? '#ef4444' : pct > 0.7 ? '#f59e0b' : '#22c55e';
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

  if (tripped) {
    drawUprightText(ctx, 'TRIP', 0, 77, rot, '700 10px Consolas, monospace', '#ef4444');
  }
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
  ctx.rotate((-comp.rotation * Math.PI) / 180);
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

export function drawScopeProbe(
  ctx: CanvasRenderingContext2D,
  isGnd: boolean,
  label: string,
  rot: number
): void {
  const col = isGnd ? '#94a3b8' : '#38bdf8';
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = isGnd ? '#1e293b' : '#0c4a6e';
  ctx.beginPath();
  ctx.moveTo(0, 20);
  ctx.lineTo(0, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -6, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawUprightText(ctx, label, 0, -6, rot, '700 9.5px Consolas, monospace', col);
  ctx.restore();
}
