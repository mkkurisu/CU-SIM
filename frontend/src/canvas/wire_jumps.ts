import type { Component, Pin, Point, Wire } from '../types/circuit';
import type { CanvasState } from './state';

interface OrthoSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tipX: number;
  tipY: number;
}

function bodyTrimForPin(comp: Component): number {
  if (comp.pins.length === 2) {
    switch (comp.type) {
      case 'contactor_coil':
      case 'timer_coil':
      case 'timer_tof_coil':
        return 21;
      case 'ammeter':
      case 'voltmeter':
      case 'resistor':
        return 20;
      case 'fuse':
        return 18;
      case 'signal_lamp':
        return 16;
      case 'push_button':
      case 'push_button_nc':
      case 'emergency_stop':
      case 'buzzer':
        return 14;
      default:
        return 12;
    }
  }
  if (comp.type === 'src_3ph' || comp.type === 'jog_4pin' || comp.type === 'jog_3pin' || comp.type === 'limit_switch') {
    return 18;
  }
  if (comp.type === 'motor_3ph_6pin') return 26;
  if (comp.type === 'motor_3ph') return 22;
  if (comp.pins.length === 1) return 10;
  return 20;
}

export function getComponentLeadSegments(
  components: Component[],
  getPinPos: (c: Component, p: Pin) => Point
): OrthoSeg[] {
  const segs: OrthoSeg[] = [];
  for (const c of components) {
    const trim = bodyTrimForPin(c);
    for (const pin of c.pins) {
      const tip = getPinPos(c, pin);
      const dx = c.x - tip.x;
      const dy = c.y - tip.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= trim + 3) continue;
      // Only orthogonal pin legs produce orthogonal crossing jumps
      if (Math.abs(dx) > 1 && Math.abs(dy) > 1 && c.pins.length !== 2) continue;
      const ux = dx / dist;
      const uy = dy / dist;
      const innerX = tip.x + ux * (dist - trim);
      const innerY = tip.y + uy * (dist - trim);
      if (Math.abs(tip.x - innerX) < 1 || Math.abs(tip.y - innerY) < 1) {
        segs.push({ x1: tip.x, y1: tip.y, x2: innerX, y2: innerY, tipX: tip.x, tipY: tip.y });
      }
    }
  }
  return segs;
}

export function computeWireJumps(
  wires: Wire[],
  components: Component[],
  getPinPos: (c: Component, p: Pin) => Point,
  junctionKeys: Set<string>
): Map<string, number[]> {
  const jumps = new Map<string, number[]>();
  const addJump = (wireId: string, coord: number) => {
    let arr = jumps.get(wireId);
    if (!arr) {
      arr = [];
      jumps.set(wireId, arr);
    }
    if (!arr.some((v) => Math.abs(v - coord) < 3)) arr.push(coord);
  };

  // 1. Horizontal wires jumping over vertical wires (non-junction crossings)
  for (const h of wires) {
    if (Math.abs(h.y1 - h.y2) > 0.5) continue;
    const minHx = Math.min(h.x1, h.x2);
    const maxHx = Math.max(h.x1, h.x2);
    const hy = h.y1;
    for (const v of wires) {
      if (v.id === h.id || Math.abs(v.x1 - v.x2) > 0.5) continue;
      const vx = v.x1;
      const minVy = Math.min(v.y1, v.y2);
      const maxVy = Math.max(v.y1, v.y2);
      if (vx > minHx + 2 && vx < maxHx - 2 && hy > minVy + 2 && hy < maxVy - 2) {
        if (!junctionKeys.has(`${Math.round(vx)},${Math.round(hy)}`)) {
          addJump(h.id, vx);
        }
      }
    }
  }

  // 2. Wires jumping over component pin legs (horizontal wire over vertical leg, or vertical wire over horizontal leg)
  const legs = getComponentLeadSegments(components, getPinPos);
  for (const w of wires) {
    const isH = Math.abs(w.y1 - w.y2) <= 0.5;
    const isV = Math.abs(w.x1 - w.x2) <= 0.5;
    if (!isH && !isV) continue;

    for (const leg of legs) {
      const legV = Math.abs(leg.x1 - leg.x2) <= 0.5;
      const legH = Math.abs(leg.y1 - leg.y2) <= 0.5;
      if (isH && legV) {
        const minHx = Math.min(w.x1, w.x2);
        const maxHx = Math.max(w.x1, w.x2);
        const minLy = Math.min(leg.y1, leg.y2);
        const maxLy = Math.max(leg.y1, leg.y2);
        const cx = leg.x1;
        const cy = w.y1;
        if (cx > minHx + 2 && cx < maxHx - 2 && cy > minLy + 1 && cy < maxLy - 1) {
          if (Math.hypot(cx - leg.tipX, cy - leg.tipY) > 2.5 && !junctionKeys.has(`${Math.round(cx)},${Math.round(cy)}`)) {
            addJump(w.id, cx);
          }
        }
      } else if (isV && legH) {
        const minVy = Math.min(w.y1, w.y2);
        const maxVy = Math.max(w.y1, w.y2);
        const minLx = Math.min(leg.x1, leg.x2);
        const maxLx = Math.max(leg.x1, leg.x2);
        const cx = w.x1;
        const cy = leg.y1;
        if (cy > minVy + 2 && cy < maxVy - 2 && cx > minLx + 1 && cx < maxLx - 1) {
          if (Math.hypot(cx - leg.tipX, cy - leg.tipY) > 2.5 && !junctionKeys.has(`${Math.round(cx)},${Math.round(cy)}`)) {
            addJump(w.id, cy);
          }
        }
      }
    }
  }

  for (const arr of jumps.values()) arr.sort((a, b) => a - b);
  return jumps;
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

export function drawComponentCurrentDots(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  isLight: boolean,
  simTimeSec: number,
  accentColor: string
): void {
  const paths = state.latestTick.activeCompPaths;
  if (!paths) return;

  const compMap = new Map(state.project.components.map((c) => [c.id, c]));
  const spacing = 28;
  const offset = ((simTimeSec * 48) % spacing + spacing) % spacing;

  ctx.save();
  ctx.fillStyle = accentColor;
  ctx.strokeStyle = isLight ? '#0f172a' : 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 0.9;

  for (const [compId, seq] of Object.entries(paths)) {
    const comp = compMap.get(compId);
    if (!comp || !seq || seq.length < 2) continue;

    for (let i = 0; i + 1 < seq.length; i += 2) {
      const a = seq[i];
      const b = seq[i + 1];
      let pts: Point[];
      if (a === -1) {
        const pinB = comp.pins[b];
        if (!pinB) continue;
        const pB = state.getPinWorldPos(comp, pinB);
        pts = [{ x: comp.x, y: comp.y }, pB];
      } else {
        const pinA = comp.pins[a];
        const pinB = comp.pins[b];
        if (!pinA || !pinB) continue;
        const pA = state.getPinWorldPos(comp, pinA);
        const pB = state.getPinWorldPos(comp, pinB);
        const aligned = Math.abs(pA.x - pB.x) < 1 || Math.abs(pA.y - pB.y) < 1;
        pts = comp.pins.length === 2 || aligned ? [pA, pB] : [pA, { x: comp.x, y: comp.y }, pB];
      }
      drawDotsAlongPolyline(ctx, pts, offset, spacing);
    }
  }
  ctx.restore();
}

function drawDotsAlongPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Point[],
  offset: number,
  spacing: number
): void {
  let acc = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;
    const ux = dx / len;
    const uy = dy / len;
    const first = ((offset - acc) % spacing + spacing) % spacing;
    for (let d = first; d < len; d += spacing) {
      ctx.beginPath();
      ctx.arc(p1.x + ux * d, p1.y + uy * d, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    acc += len;
  }
}
