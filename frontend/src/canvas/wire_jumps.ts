import type { Component, Point, Wire } from '../types/circuit';
import { getPinExitSpec } from './pin_drag';
import type { JunctionDot, LeadSegment } from './wire_geometry';

export interface WireJumpResult {
  jumps: Map<string, number[]>;
  sameNodeDots: JunctionDot[];
}

function toWorldLocal(c: Component, lx: number, ly: number): Point {
  const sx = c.props?.flipX ? -lx : lx;
  const sy = c.props?.flipY ? -ly : ly;
  const rot = ((c.rotation % 360) + 360) % 360;
  const rad = (rot * Math.PI) / 180;
  const isOrtho = Math.abs(rot % 90) < 1e-4;
  const cos = isOrtho ? Math.round(Math.cos(rad)) : Math.cos(rad);
  const sin = isOrtho ? Math.round(Math.sin(rad)) : Math.sin(rad);
  return { x: c.x + sx * cos - sy * sin, y: c.y + sx * sin + sy * cos };
}

export function getComponentLeadSegments(components: Component[]): LeadSegment[] {
  const segs: LeadSegment[] = [];
  for (const c of components) {
    for (let i = 0; i < c.pins.length; i++) {
      const pin = c.pins[i];
      const spec = getPinExitSpec(c, i);
      if (!spec) continue;
      if (spec.axis === 'x' && pin.relX * spec.sign <= spec.bodyEdge + 2) continue;
      if (spec.axis === 'y' && pin.relY * spec.sign <= spec.bodyEdge + 2) continue;
      const tip = toWorldLocal(c, pin.relX, pin.relY);
      const inner = toWorldLocal(
        c,
        spec.axis === 'x' ? spec.sign * spec.bodyEdge : pin.relX,
        spec.axis === 'y' ? spec.sign * spec.bodyEdge : pin.relY
      );
      if (Math.hypot(tip.x - inner.x, tip.y - inner.y) >= 1) {
        segs.push({ x1: tip.x, y1: tip.y, x2: inner.x, y2: inner.y, tipX: tip.x, tipY: tip.y, compId: c.id, pinIdx: i });
      }
    }
  }
  return segs;
}

export function computeWireJumps(
  wires: Wire[],
  leads: LeadSegment[],
  junctionKeys: Set<string>,
  wireNodeIds?: Record<string, string>,
  pinNodeIds?: Record<string, string[]>
): WireJumpResult {
  const jumps = new Map<string, number[]>();
  const sameNodeMap = new Map<string, JunctionDot>();
  const addJump = (wireId: string, coord: number) => {
    let arr = jumps.get(wireId);
    if (!arr) {
      arr = [];
      jumps.set(wireId, arr);
    }
    if (!arr.some((v) => Math.abs(v - coord) < 3)) arr.push(coord);
  };
  const addSameNode = (x: number, y: number, wireId: string, compId?: string, pinIdx?: number) => {
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (!sameNodeMap.has(key)) sameNodeMap.set(key, { x, y, wireId, compId, pinIdx });
  };

  // 1. Later-drawn wire (j > i, rendered on top) jumps over earlier-drawn wire (i), unless same copper nodeId.
  for (let i = 0; i < wires.length; i++) {
    const below = wires[i];
    const bH = Math.abs(below.y1 - below.y2) <= 0.5;
    const bV = Math.abs(below.x1 - below.x2) <= 0.5;
    if (!bH && !bV) continue;

    for (let j = i + 1; j < wires.length; j++) {
      const above = wires[j];
      const aH = Math.abs(above.y1 - above.y2) <= 0.5;
      const aV = Math.abs(above.x1 - above.x2) <= 0.5;
      if (!(aH && bV) && !(aV && bH)) continue;

      const minHx = Math.min(aH ? above.x1 : below.x1, aH ? above.x2 : below.x2);
      const maxHx = Math.max(aH ? above.x1 : below.x1, aH ? above.x2 : below.x2);
      const minVy = Math.min(aV ? above.y1 : below.y1, aV ? above.y2 : below.y2);
      const maxVy = Math.max(aV ? above.y1 : below.y1, aV ? above.y2 : below.y2);
      const cx = aH ? below.x1 : above.x1;
      const cy = aH ? above.y1 : below.y1;
      if (cx <= minHx + 2 || cx >= maxHx - 2 || cy <= minVy + 2 || cy >= maxVy - 2) continue;
      if (junctionKeys.has(`${Math.round(cx)},${Math.round(cy)}`)) continue;

      const nA = wireNodeIds?.[below.id];
      const nB = wireNodeIds?.[above.id];
      if (nA && nB && nA === nB) {
        addSameNode(cx, cy, above.id);
      } else {
        addJump(above.id, aH ? cx : cy);
      }
    }
  }

  // 2. Wires crossing over component pin legs (same nodeId merges with dot; different nodeId jumps).
  for (const w of wires) {
    const isH = Math.abs(w.y1 - w.y2) <= 0.5;
    const isV = Math.abs(w.x1 - w.x2) <= 0.5;
    if (!isH && !isV) continue;

    for (const leg of leads) {
      const legV = Math.abs(leg.x1 - leg.x2) <= 0.5;
      const legH = Math.abs(leg.y1 - leg.y2) <= 0.5;
      if (!(isH && legV) && !(isV && legH)) continue;

      const minHx = isH ? Math.min(w.x1, w.x2) : Math.min(leg.x1, leg.x2);
      const maxHx = isH ? Math.max(w.x1, w.x2) : Math.max(leg.x1, leg.x2);
      const minVy = isH ? Math.min(leg.y1, leg.y2) : Math.min(w.y1, w.y2);
      const maxVy = isH ? Math.max(leg.y1, leg.y2) : Math.max(w.y1, w.y2);
      const cx = isH ? leg.x1 : w.x1;
      const cy = isH ? w.y1 : leg.y1;
      const inH = isH ? cx > minHx + 2 && cx < maxHx - 2 : cx > minHx + 1 && cx < maxHx - 1;
      const inV = isH ? cy > minVy + 1 && cy < maxVy - 1 : cy > minVy + 2 && cy < maxVy - 2;
      if (!inH || !inV) continue;
      if (Math.hypot(cx - leg.tipX, cy - leg.tipY) <= 2.5) continue;
      if (junctionKeys.has(`${Math.round(cx)},${Math.round(cy)}`)) continue;

      const wNode = wireNodeIds?.[w.id];
      const pNode = pinNodeIds?.[leg.compId]?.[leg.pinIdx];
      if (wNode && pNode && wNode === pNode) {
        addSameNode(cx, cy, w.id, leg.compId, leg.pinIdx);
      } else {
        addJump(w.id, isH ? cx : cy);
      }
    }
  }

  for (const arr of jumps.values()) arr.sort((a, b) => a - b);
  return { jumps, sameNodeDots: Array.from(sameNodeMap.values()) };
}

export function traceWireWithJumps(
  ctx: CanvasRenderingContext2D,
  w: Wire,
  jumpCoords: number[] | undefined,
  r = 5
): void {
  ctx.beginPath();
  ctx.moveTo(w.x1, w.y1);
  if (!jumpCoords || jumpCoords.length === 0) {
    ctx.lineTo(w.x2, w.y2);
    ctx.stroke();
    return;
  }

  const isH = Math.abs(w.y1 - w.y2) <= 0.5;
  if (isH) {
    const y = w.y1;
    if (w.x1 <= w.x2) {
      let cur = w.x1;
      for (const jx of jumpCoords) {
        if (jx - r <= cur + 1 || jx + r >= w.x2 - 1) continue;
        ctx.lineTo(jx - r, y);
        ctx.arc(jx, y, r, Math.PI, 0, false);
        cur = jx + r;
      }
    } else {
      let cur = w.x1;
      for (let i = jumpCoords.length - 1; i >= 0; i--) {
        const jx = jumpCoords[i];
        if (jx + r >= cur - 1 || jx - r <= w.x2 + 1) continue;
        ctx.lineTo(jx + r, y);
        ctx.arc(jx, y, r, 0, Math.PI, true);
        cur = jx - r;
      }
    }
  } else {
    const x = w.x1;
    if (w.y1 <= w.y2) {
      let cur = w.y1;
      for (const jy of jumpCoords) {
        if (jy - r <= cur + 1 || jy + r >= w.y2 - 1) continue;
        ctx.lineTo(x, jy - r);
        ctx.arc(x, jy, r, -Math.PI / 2, Math.PI / 2, false);
        cur = jy + r;
      }
    } else {
      let cur = w.y1;
      for (let i = jumpCoords.length - 1; i >= 0; i--) {
        const jy = jumpCoords[i];
        if (jy + r >= cur - 1 || jy - r <= w.y2 + 1) continue;
        ctx.lineTo(x, jy + r);
        ctx.arc(x, jy, r, Math.PI / 2, -Math.PI / 2, true);
        cur = jy - r;
      }
    }
  }
  ctx.lineTo(w.x2, w.y2);
  ctx.stroke();
}
