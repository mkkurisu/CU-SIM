import type { Point, Wire } from '../types/circuit';

const EPS = 1.0;

export interface JunctionDot {
  x: number;
  y: number;
  wireId: string;
}

export function pointOnSegment(px: number, py: number, w: Wire): boolean {
  const minX = Math.min(w.x1, w.x2) - EPS;
  const maxX = Math.max(w.x1, w.x2) + EPS;
  const minY = Math.min(w.y1, w.y2) - EPS;
  const maxY = Math.max(w.y1, w.y2) + EPS;
  if (px < minX || px > maxX || py < minY || py > maxY) return false;

  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const len = Math.hypot(dx, dy);
  if (len <= EPS) return Math.hypot(px - w.x1, py - w.y1) <= EPS;
  return Math.abs((px - w.x1) * dy - (py - w.y1) * dx) / len <= EPS;
}

export function pointStrictlyInsideSegment(px: number, py: number, w: Wire): boolean {
  if (!pointOnSegment(px, py, w)) return false;
  const atStart = Math.hypot(px - w.x1, py - w.y1) <= EPS;
  const atEnd = Math.hypot(px - w.x2, py - w.y2) <= EPS;
  return !atStart && !atEnd;
}

export function findJunctionDots(
  wires: Wire[],
  pinPoints: Point[] = [],
  trueJunctionsOnly = false
): JunctionDot[] {
  if (trueJunctionsOnly) {
    const cand = new Map<string, Point>();
    for (const w of wires) {
      cand.set(`${Math.round(w.x1)},${Math.round(w.y1)}`, { x: w.x1, y: w.y1 });
      cand.set(`${Math.round(w.x2)},${Math.round(w.y2)}`, { x: w.x2, y: w.y2 });
    }
    for (const pin of pinPoints) {
      cand.set(`${Math.round(pin.x)},${Math.round(pin.y)}`, { x: pin.x, y: pin.y });
    }
    const out: JunctionDot[] = [];
    for (const pt of cand.values()) {
      let deg = 0;
      let firstWireId = '';
      for (const w of wires) {
        const atEnd =
          Math.hypot(pt.x - w.x1, pt.y - w.y1) <= EPS ||
          Math.hypot(pt.x - w.x2, pt.y - w.y2) <= EPS;
        if (atEnd) {
          deg += 1;
          if (!firstWireId) firstWireId = w.id;
        } else if (pointStrictlyInsideSegment(pt.x, pt.y, w)) {
          deg += 2;
          if (!firstWireId) firstWireId = w.id;
        }
      }
      for (const pin of pinPoints) {
        if (Math.hypot(pt.x - pin.x, pt.y - pin.y) <= EPS) deg += 1;
      }
      if (deg >= 3 && firstWireId) out.push({ x: pt.x, y: pt.y, wireId: firstWireId });
    }
    return out;
  }

  const dots = new Map<string, JunctionDot>();
  const endpointCounts = new Map<string, { x: number; y: number; count: number; wireId: string }>();

  const addDot = (x: number, y: number, wireId: string) => {
    const key = `${Math.round(x)},${Math.round(y)}`;
    if (!dots.has(key)) dots.set(key, { x, y, wireId });
  };

  for (const w of wires) {
    const endpoints: Point[] = [
      { x: w.x1, y: w.y1 },
      { x: w.x2, y: w.y2 },
    ];
    for (const pt of endpoints) {
      const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
      const entry = endpointCounts.get(key);
      if (entry) {
        entry.count++;
      } else {
        endpointCounts.set(key, { x: pt.x, y: pt.y, count: 1, wireId: w.id });
      }

      // T-junction: endpoint of w lies strictly inside another wire's interior.
      for (const other of wires) {
        if (other.id !== w.id && pointStrictlyInsideSegment(pt.x, pt.y, other)) {
          addDot(pt.x, pt.y, w.id);
        }
      }
    }

    // Pin touching wire segment (endpoint or interior) forms a visible node junction.
    for (const pin of pinPoints) {
      if (pointOnSegment(pin.x, pin.y, w)) {
        addDot(pin.x, pin.y, w.id);
      }
    }
  }

  for (const entry of endpointCounts.values()) {
    if (entry.count >= 3) {
      addDot(entry.x, entry.y, entry.wireId);
    }
  }

  return Array.from(dots.values());
}

export function distToWire(px: number, py: number, w: Wire): number {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - w.x1, py - w.y1);
  const t = Math.max(0, Math.min(1, ((px - w.x1) * dx + (py - w.y1) * dy) / lenSq));
  return Math.hypot(px - (w.x1 + t * dx), py - (w.y1 + t * dy));
}

export function constrainOrthogonal(start: Point, current: Point): Point {
  const dx = Math.abs(current.x - start.x);
  const dy = Math.abs(current.y - start.y);
  if (dx >= dy) {
    return { x: current.x, y: start.y };
  }
  return { x: start.x, y: current.y };
}

export function segmentIntersectsRect(
  w: Wire,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  const wMinX = Math.min(w.x1, w.x2);
  const wMaxX = Math.max(w.x1, w.x2);
  const wMinY = Math.min(w.y1, w.y2);
  const wMaxY = Math.max(w.y1, w.y2);
  if (wMaxX < minX || wMinX > maxX || wMaxY < minY || wMinY > maxY) {
    return false;
  }
  // Orthogonal or diagonal AABB check for segment endpoints or crossing
  if (w.x1 === w.x2 || w.y1 === w.y2) return true;
  const pointIn = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
  return pointIn(w.x1, w.y1) || pointIn(w.x2, w.y2) || true;
}
