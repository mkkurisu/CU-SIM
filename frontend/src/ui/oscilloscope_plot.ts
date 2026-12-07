import type { ScopeRingLike } from '../types/scope';

export interface Path2DLike {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
}

export function computeRingGapThreshold(
  ring: ScopeRingLike,
  i0: number,
  i1: number,
  winSec: number
): number {
  const floorGap = winSec * 0.05;
  const start = Math.max(1, i0);
  if (i1 < start) return floorGap;
  const span = i1 - start + 1;
  const stride = Math.max(1, Math.floor(span / 32));
  const dts: number[] = [];
  for (let k = start; k <= i1; k += stride) {
    const dt = ring.tAt(k) - ring.tAt(k - 1);
    if (dt > 0) dts.push(dt);
  }
  if (dts.length === 0) return floorGap;
  dts.sort((a, b) => a - b);
  return Math.max(floorGap, dts[dts.length >> 1] * 8);
}

export function traceRingWaveform(
  path: Path2DLike,
  ring: ScopeRingLike,
  tStart: number,
  tEnd: number,
  w: number,
  h: number,
  maxAbs: number,
  channel: 'v' | 'i' | 'p'
): void {
  if (ring.length === 0) return;
  const winSec = Math.max(1e-9, tEnd - tStart);
  const halfH = h / 2 - 5;
  const toX = (t: number) => Math.max(0, Math.min(w, ((t - tStart) / winSec) * w));
  const toY = (v: number) => h / 2 - (v / maxAbs) * halfH;
  const pick = channel === 'v' ? (k: number) => ring.vAt(k) : channel === 'i' ? (k: number) => ring.iAt(k) : (k: number) => ring.pAt(k);

  const r0 = ring.firstIndexAtOrAfter(tStart);
  const r1 = ring.lastIndexAtOrBefore(tEnd);
  const gap = computeRingGapThreshold(ring, r0, r1, winSec);

  if (r0 > r1) {
    if (r0 > 0 && r0 < ring.length) {
      const ta = ring.tAt(r0 - 1), tb = ring.tAt(r0);
      const dt = tb - ta;
      if (ta < tStart && tb > tEnd && dt > 1e-12 && dt <= gap) {
        const va = pick(r0 - 1), vb = pick(r0);
        const y0 = va + ((tStart - ta) / dt) * (vb - va);
        const y1 = va + ((tEnd - ta) / dt) * (vb - va);
        path.moveTo(0, toY(y0));
        path.lineTo(w, toY(y1));
      }
    }
    return;
  }

  let started = false;
  let lastT: number | null = null;
  const pushPt = (t: number, val: number, canConnect: boolean) => {
    const x = toX(t), y = toY(val);
    if (!started || !canConnect) {
      path.moveTo(x, y);
      started = true;
    } else {
      path.lineTo(x, y);
    }
    lastT = t;
  };

  if (r0 > 0 && ring.tAt(r0) - ring.tAt(r0 - 1) <= gap) {
    const ta = ring.tAt(r0 - 1), tb = ring.tAt(r0);
    const f = (tStart - ta) / Math.max(1e-12, tb - ta);
    const va = pick(r0 - 1), vb = pick(r0);
    pushPt(tStart, va + f * (vb - va), false);
  }

  if (r1 - r0 + 1 <= w * 2) {
    for (let k = r0; k <= r1; k++) {
      const tk = ring.tAt(k);
      const canConnect = lastT !== null && tk - lastT <= gap;
      pushPt(tk, pick(k), canConnect);
    }
  } else {
    let curCol = -1, cFirst = 0, cMin = 0, cMax = 0, cLast = 0, colLastT = 0;
    const flush = () => {
      if (curCol < 0) return;
      const x = curCol + 0.5;
      const aFirst = Math.abs(cFirst - cMin) <= Math.abs(cFirst - cMax) ? cMin : cMax;
      const bSecond = aFirst === cMin ? cMax : cMin;
      if (!started) {
        path.moveTo(x, toY(cFirst));
        started = true;
      } else {
        path.lineTo(x, toY(cFirst));
      }
      if (Math.abs(aFirst - cFirst) > 1e-12) path.lineTo(x, toY(aFirst));
      if (Math.abs(bSecond - aFirst) > 1e-12) path.lineTo(x, toY(bSecond));
      if (Math.abs(cLast - bSecond) > 1e-12) path.lineTo(x, toY(cLast));
      lastT = colLastT;
    };

    for (let k = r0; k <= r1; k++) {
      const tk = ring.tAt(k), val = pick(k);
      if (lastT !== null && tk - (k === r0 ? lastT : ring.tAt(k - 1)) > gap) {
        flush();
        curCol = -1;
        started = false;
      }
      const col = Math.max(0, Math.min(w - 1, Math.floor(toX(tk))));
      if (col !== curCol) {
        flush();
        curCol = col;
        cFirst = val; cMin = val; cMax = val; cLast = val;
      } else {
        if (val < cMin) cMin = val;
        if (val > cMax) cMax = val;
        cLast = val;
      }
      colLastT = tk;
    }
    flush();
  }

  if (r1 + 1 < ring.length && ring.tAt(r1 + 1) - ring.tAt(r1) <= gap) {
    const ta = ring.tAt(r1), tb = ring.tAt(r1 + 1);
    const f = (tEnd - ta) / Math.max(1e-12, tb - ta);
    const va = pick(r1), vb = pick(r1 + 1);
    pushPt(tEnd, va + f * (vb - va), true);
  }
}
