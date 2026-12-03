import type { Component, PaletteItem, SymbolStandard } from '../types/circuit';
import { drawAnsiSymbol } from './symbols_ansi';
import { drawDinSymbol } from './symbols_din';
import { drawIecSymbol } from './symbols_iec';

export const PALETTE_ITEMS: PaletteItem[] = [
  {
    type: 'src_l1',
    domain: 'electromechanical',
    title: 'Faz Kaynağı L1',
    subtitle: '220V AC (Kahverengi)',
    defaultLabel: 'L1',
    fixedLabel: true,
    pins: [{ id: 'p1', name: 'L1', relX: 20, relY: 0 }],
  },
  {
    type: 'src_l2',
    domain: 'electromechanical',
    title: 'Faz Kaynağı L2',
    subtitle: '220V AC (Siyah)',
    defaultLabel: 'L2',
    fixedLabel: true,
    pins: [{ id: 'p1', name: 'L2', relX: 20, relY: 0 }],
  },
  {
    type: 'src_l3',
    domain: 'electromechanical',
    title: 'Faz Kaynağı L3',
    subtitle: '220V AC (Gri)',
    defaultLabel: 'L3',
    fixedLabel: true,
    pins: [{ id: 'p1', name: 'L3', relX: 20, relY: 0 }],
  },
  {
    type: 'src_n',
    domain: 'electromechanical',
    title: 'Nötr Kaynağı (N)',
    subtitle: '0V Referans (Mavi)',
    defaultLabel: 'N',
    fixedLabel: true,
    pins: [{ id: 'p1', name: 'N', relX: 20, relY: 0 }],
  },
  {
    type: 'src_3ph',
    domain: 'electromechanical',
    title: '3 Faz Kaynak Bloğu',
    subtitle: 'L1 - L2 - L3',
    defaultLabel: 'Q1',
    pins: [
      { id: 'p1', name: 'L1', relX: 40, relY: -20 },
      { id: 'p2', name: 'L2', relX: 40, relY: 0 },
      { id: 'p3', name: 'L3', relX: 40, relY: 20 },
    ],
  },
  {
    type: 'ground_pe',
    domain: 'electromechanical',
    title: 'Toprak (Ground / PE)',
    subtitle: 'Ortak Toprak Düğümü',
    defaultLabel: 'PE',
    fixedLabel: true,
    pins: [{ id: 'p1', name: 'PE', relX: 0, relY: -20 }],
  },
  {
    type: 'push_button',
    domain: 'electromechanical',
    title: 'Start Butonu (NO)',
    subtitle: 'Normalde Açık Buton',
    defaultLabel: 'S1',
    pins: [
      { id: 'p1', name: '3', relX: -40, relY: 0 },
      { id: 'p2', name: '4', relX: 40, relY: 0 },
    ],
  },
  {
    type: 'push_button_nc',
    domain: 'electromechanical',
    title: 'Stop Butonu (NC)',
    subtitle: 'Normalde Kapalı Buton',
    defaultLabel: 'S1',
    pins: [
      { id: 'p1', name: '1', relX: -40, relY: 0 },
      { id: 'p2', name: '2', relX: 40, relY: 0 },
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
    subtitle: '1 kΩ Yük Elemanı',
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
  selected: boolean,
  standard: SymbolStandard,
  pressed: boolean,
  rotationDir: -1 | 0 | 1 = 0
): void {
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate((comp.rotation * Math.PI) / 180);

  ctx.strokeStyle = selected ? '#38bdf8' : '#e2e8f0';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 2;

  if (standard === 'IEC') {
    drawIecSymbol(ctx, comp.type, pressed, rotationDir);
  } else if (standard === 'DIN') {
    drawDinSymbol(ctx, comp.type, pressed, rotationDir);
  } else {
    drawAnsiSymbol(ctx, comp.type, pressed, rotationDir);
  }
  ctx.restore();

  drawSmartLabel(ctx, comp, selected);
}

function drawSmartLabel(
  ctx: CanvasRenderingContext2D,
  comp: Component,
  selected: boolean
): void {
  // Round sources & ground already clearly display or represent their fixed identity.
  if (
    comp.type === 'src_l1' ||
    comp.type === 'src_l2' ||
    comp.type === 'src_l3' ||
    comp.type === 'src_n'
  ) {
    return;
  }

  const rot = ((comp.rotation % 360) + 360) % 360;
  let dx = 0;
  let dy = -30;
  let align: CanvasTextAlign = 'center';

  if (comp.type === 'src_3ph') {
    dy = -42;
  } else if (comp.type === 'motor_3ph') {
    if (rot === 0 || rot === 180) {
      dx = rot === 0 ? 8 : -8;
      dy = 38;
    } else {
      dx = 36;
      dy = 4;
      align = 'left';
    }
  } else if (comp.type === 'ground_pe') {
    dx = 0;
    dy = rot === 180 ? -28 : 24;
  } else if (rot === 90 || rot === 270) {
    dx = 28;
    dy = 4;
    align = 'left';
  }

  ctx.save();
  ctx.fillStyle = selected ? '#38bdf8' : '#cbd5e1';
  ctx.font = '600 12px "Segoe UI", sans-serif';
  ctx.textAlign = align;
  ctx.fillText(comp.label, comp.x + dx, comp.y + dy);
  ctx.restore();
}
