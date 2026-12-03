import type { Component, PaletteItem } from '../types/circuit';

export const PALETTE_ITEMS: PaletteItem[] = [
  {
    type: 'power_source',
    domain: 'electromechanical',
    title: 'Güç Kaynağı (L/N)',
    subtitle: '220V AC / 24V DC',
    defaultLabel: 'V1',
    pins: [
      { id: 'p1', name: 'L+', relX: -40, relY: 0 },
      { id: 'p2', name: 'N-', relX: 40, relY: 0 },
    ],
  },
  {
    type: 'push_button',
    domain: 'electromechanical',
    title: 'Start / Stop Buton',
    subtitle: 'Anlık Kontak (NO)',
    defaultLabel: 'S1',
    pins: [
      { id: 'p1', name: '3', relX: -40, relY: 0 },
      { id: 'p2', name: '4', relX: 40, relY: 0 },
    ],
  },
  {
    type: 'contactor_coil',
    domain: 'electromechanical',
    title: 'Kontaktör Bobini',
    subtitle: 'A1 / A2 Kumanda',
    defaultLabel: 'K1',
    pins: [
      { id: 'p1', name: 'A1', relX: -40, relY: 0 },
      { id: 'p2', name: 'A2', relX: 40, relY: 0 },
    ],
  },
  {
    type: 'resistor',
    domain: 'electronics',
    title: 'Direnç',
    subtitle: '1 kΩ Pasif Eleman',
    defaultLabel: 'R1',
    pins: [
      { id: 'p1', name: '1', relX: -40, relY: 0 },
      { id: 'p2', name: '2', relX: 40, relY: 0 },
    ],
  },
  {
    type: 'motor_3ph',
    domain: 'electromechanical',
    title: '3~ Asenkron Motor',
    subtitle: 'U1 / V1 / W1',
    defaultLabel: 'M1',
    pins: [
      { id: 'p1', name: 'U1', relX: -40, relY: -20 },
      { id: 'p2', name: 'V1', relX: -40, relY: 0 },
      { id: 'p3', name: 'W1', relX: -40, relY: 20 },
    ],
  },
];

export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  selected: boolean
): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);

  ctx.strokeStyle = selected ? '#38bdf8' : '#e2e8f0';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 2;

  switch (comp.type) {
    case 'power_source':
      drawPowerSource(ctx);
      break;
    case 'push_button':
      drawPushButton(ctx);
      break;
    case 'contactor_coil':
      drawContactorCoil(ctx);
      break;
    case 'resistor':
      drawResistor(ctx);
      break;
    case 'motor_3ph':
      drawMotor3Ph(ctx);
      break;
    default:
      ctx.fillRect(-24, -18, 48, 36);
      ctx.strokeRect(-24, -18, 48, 36);
      break;
  }

  ctx.restore();

  // Draw component label unrotated above the component
  ctx.save();
  ctx.fillStyle = selected ? '#38bdf8' : '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(comp.label, comp.x, comp.y - 32);
  ctx.restore();
}

function drawPowerSource(ctx: CanvasRenderingContext2D): void {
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

  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.quadraticCurveTo(-4, -7, 0, 0);
  ctx.quadraticCurveTo(4, 7, 8, 0);
  ctx.stroke();
}

function drawPushButton(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(-14, -10);
  ctx.lineTo(14, -10);
  ctx.moveTo(0, -10);
  ctx.lineTo(0, -20);
  ctx.moveTo(-8, -20);
  ctx.lineTo(8, -20);
  ctx.stroke();
}

function drawContactorCoil(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillRect(-22, -14, 44, 28);
  ctx.strokeRect(-22, -14, 44, 28);

  ctx.beginPath();
  ctx.moveTo(-14, 14);
  ctx.lineTo(14, -14);
  ctx.stroke();
}

function drawResistor(ctx: CanvasRenderingContext2D): void {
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

function drawMotor3Ph(ctx: CanvasRenderingContext2D): void {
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
