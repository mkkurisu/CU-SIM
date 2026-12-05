import type { Component, Point } from '../types/circuit';

export interface PinDragState {
  comp: Component;
  draggedIdx: number;
  fixedWorld: Point;
  moved: boolean;
}

export function minTwoPinSpan(type: string): number {
  switch (type) {
    case 'contactor_coil':
    case 'timer_coil':
    case 'timer_tof_coil':
    case 'ammeter':
    case 'voltmeter':
      return 60;
    default:
      return 40;
  }
}

export function snapAngleNearOrtho(deg: number): number {
  const norm = ((deg % 360) + 360) % 360;
  for (const q of [0, 90, 180, 270, 360]) {
    if (Math.abs(norm - q) < 1e-4) return q === 360 ? 0 : q;
  }
  return norm;
}

export function applyTwoPinDrag(
  comp: Component,
  draggedIdx: number,
  fixedWorld: Point,
  snappedWorld: Point
): boolean {
  if (comp.pins.length !== 2) return false;
  const dist = Math.hypot(snappedWorld.x - fixedWorld.x, snappedWorld.y - fixedWorld.y);
  if (dist < minTwoPinSpan(comp.type)) return false;

  const p0 = draggedIdx === 0 ? snappedWorld : fixedWorld;
  const p1 = draggedIdx === 1 ? snappedWorld : fixedWorld;
  comp.x = (p0.x + p1.x) / 2;
  comp.y = (p0.y + p1.y) / 2;
  comp.rotation = snapAngleNearOrtho((Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI);
  comp.pins[0].relX = -dist / 2;
  comp.pins[0].relY = 0;
  comp.pins[1].relX = dist / 2;
  comp.pins[1].relY = 0;
  return true;
}
