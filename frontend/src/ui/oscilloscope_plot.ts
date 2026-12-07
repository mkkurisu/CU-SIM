import type { ScopeBucket, ScopeSample } from '../types/scope';

export interface Path2DLike {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
}

export function findFirstAtOrAfter<T extends { t: number }>(arr: T[], targetT: number): number {
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].t < targetT - 1e-12) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function findLastAtOrBefore<T extends { t: number }>(arr: T[], targetT: number): number {
  let lo = -1, hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid].t <= targetT + 1e-12) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function computeGapThreshold<T extends { t: number }>(
  arr: T[],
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
    const dt = arr[k].t - arr[k - 1].t;
    if (dt > 0) dts.push(dt);
  }
  if (dts.length === 0) return floorGap;
  dts.sort((a, b) => a - b);
  const medianDt = dts[dts.length >> 1];
  return Math.max(floorGap, medianDt * 8);
}

interface CursorState {
  started: boolean;
  lastPlottedT: number | null;
  lastPlottedVal: number;
}

export function traceStitchedWaveform(
  path: Path2DLike,
  samples: ScopeSample[],
  buckets: ScopeBucket[] | undefined,
  tStart: number,
  tEnd: number,
  w: number,
  h: number,
  maxAbs: number,
  pickSample: (s: ScopeSample) => number,
  pickBucketMin: (b: ScopeBucket) => number,
  pickBucketMax: (b: ScopeBucket) => number
): void {
  const winSec = Math.max(1e-9, tEnd - tStart);
  const halfH = h / 2 - 5;
  const toX = (t: number) => Math.max(0, Math.min(w, ((t - tStart) / winSec) * w));
  const toY = (v: number) => h / 2 - (v / maxAbs) * halfH;
  const highResFirst = samples.length > 0 ? samples[0].t : Infinity;
  const cur: CursorState = { started: false, lastPlottedT: null, lastPlottedVal: 0 };

  if (buckets && buckets.length > 0 && tStart < highResFirst - 1e-9) {
    const buckEnd = Math.min(tEnd, highResFirst - 1e-12);
    traceBucketSegment(path, buckets, tStart, buckEnd, w, winSec, toX, toY, pickBucketMin, pickBucketMax, cur);
  }

  if (samples.length > 0 && tEnd >= highResFirst - 1e-9) {
    const rawStart = Math.max(tStart, highResFirst);
    traceRawSegment(path, samples, rawStart, tEnd, tStart, w, winSec, toX, toY, pickSample, cur);
  }
}

function traceBucketSegment(
  path: Path2DLike,
  buckets: ScopeBucket[],
  tStart: number,
  tEnd: number,
  w: number,
  winSec: number,
  toX: (t: number) => number,
  toY: (v: number) => number,
  pickMin: (b: ScopeBucket) => number,
  pickMax: (b: ScopeBucket) => number,
  cur: CursorState
): void {
  const b0 = findFirstAtOrAfter(buckets, tStart);
  const b1 = findLastAtOrBefore(buckets, tEnd);
  if (b1 < b0) return;
  const gap = computeGapThreshold(buckets, b0, b1, winSec);

  if (b0 > 0 && buckets[b0].t - buckets[b0 - 1].t <= gap) {
    const prev = buckets[b0 - 1], curr = buckets[b0];
    const f = (tStart - prev.t) / Math.max(1e-12, curr.t - prev.t);
    const mPrev = 0.5 * (pickMin(prev) + pickMax(prev));
    const mCurr = 0.5 * (pickMin(curr) + pickMax(curr));
    const val = mPrev + f * (mCurr - mPrev);
    path.moveTo(0, toY(val));
    cur.started = true;
    cur.lastPlottedT = tStart;
    cur.lastPlottedVal = val;
  }

  let curCol = -1, cMin = 0, cMax = 0, colLastT = 0;
  const flush = () => {
    if (curCol < 0) return;
    const x = curCol + 0.5;
    const aFirst = Math.abs(cur.lastPlottedVal - cMin) <= Math.abs(cur.lastPlottedVal - cMax) ? cMin : cMax;
    const bSecond = aFirst === cMin ? cMax : cMin;
    if (!cur.started) {
      path.moveTo(x, toY(aFirst));
      cur.started = true;
    } else {
      path.lineTo(x, toY(aFirst));
    }
    if (Math.abs(bSecond - aFirst) > 1e-12) path.lineTo(x, toY(bSecond));
    cur.lastPlottedVal = bSecond;
    cur.lastPlottedT = colLastT;
  };

  for (let k = b0; k <= b1; k++) {
    const bk = buckets[k], mn = pickMin(bk), mx = pickMax(bk);
    if (k > b0 && bk.t - buckets[k - 1].t > gap) {
      flush();
      curCol = -1;
      cur.started = false;
    }
    const col = Math.max(0, Math.min(w - 1, Math.floor(toX(bk.t))));
    if (col !== curCol) {
      flush();
      curCol = col;
      cMin = mn;
      cMax = mx;
    } else {
      if (mn < cMin) cMin = mn;
      if (mx > cMax) cMax = mx;
    }
    colLastT = bk.t;
  }
  flush();
}

function traceRawSegment(
  path: Path2DLike,
  samples: ScopeSample[],
  rawStart: number,
  tEnd: number,
  winStart: number,
  w: number,
  winSec: number,
  toX: (t: number) => number,
  toY: (v: number) => number,
  pick: (s: ScopeSample) => number,
  cur: CursorState
): void {
  const r0 = findFirstAtOrAfter(samples, rawStart);
  const r1 = findLastAtOrBefore(samples, tEnd);
  const gap = computeGapThreshold(samples, r0, r1, winSec);

  if (r0 > r1) {
    if (r0 > 0 && r0 < samples.length) {
      const a = samples[r0 - 1], b = samples[r0];
      const dt = b.t - a.t;
      if (a.t < rawStart && b.t > tEnd && dt > 1e-12 && dt <= gap) {
        const va = pick(a), vb = pick(b);
        const y0 = va + ((rawStart - a.t) / dt) * (vb - va);
        const y1 = va + ((tEnd - a.t) / dt) * (vb - va);
        if (!cur.started || cur.lastPlottedT === null || rawStart - cur.lastPlottedT > Math.max(gap, 0.002)) {
          path.moveTo(toX(rawStart), toY(y0));
        } else {
          path.lineTo(toX(rawStart), toY(y0));
        }
        path.lineTo(toX(tEnd), toY(y1));
        cur.started = true;
        cur.lastPlottedT = tEnd;
        cur.lastPlottedVal = y1;
      }
    }
    return;
  }

  if (cur.started && cur.lastPlottedT !== null && samples[r0].t - cur.lastPlottedT > Math.max(gap, 0.002)) {
    cur.started = false;
  }

  const pushPoint = (t: number, val: number, canConnect: boolean) => {
    const x = toX(t), y = toY(val);
    if (!cur.started || !canConnect) {
      path.moveTo(x, y);
      cur.started = true;
    } else {
      path.lineTo(x, y);
    }
    cur.lastPlottedT = t;
    cur.lastPlottedVal = val;
  };

  if (winStart >= samples[0].t - 1e-9 && r0 > 0 && samples[r0].t - samples[r0 - 1].t <= gap) {
    const a = samples[r0 - 1], b = samples[r0];
    const f = (rawStart - a.t) / Math.max(1e-12, b.t - a.t);
    pushPoint(rawStart, pick(a) + f * (pick(b) - pick(a)), cur.started);
  }

  if (r1 - r0 + 1 <= w * 1.5) {
    for (let k = r0; k <= r1; k++) {
      const s = samples[k];
      const canConnect = cur.lastPlottedT === null ? false : s.t - cur.lastPlottedT <= (k === r0 ? Math.max(gap, 0.002) : gap);
      pushPoint(s.t, pick(s), canConnect);
    }
  } else {
    let curCol = -1, cFirst = 0, cMin = 0, cMax = 0, colLastT = 0;
    const flush = () => {
      if (curCol < 0) return;
      const x = curCol + 0.5;
      const aFirst = Math.abs(cFirst - cMin) <= Math.abs(cFirst - cMax) ? cMin : cMax;
      const bSecond = aFirst === cMin ? cMax : cMin;
      if (!cur.started) {
        path.moveTo(x, toY(aFirst));
        cur.started = true;
      } else {
        path.lineTo(x, toY(aFirst));
      }
      if (Math.abs(bSecond - aFirst) > 1e-12) path.lineTo(x, toY(bSecond));
      cur.lastPlottedT = colLastT;
      cur.lastPlottedVal = bSecond;
    };
    for (let k = r0; k <= r1; k++) {
      const s = samples[k], val = pick(s);
      if (cur.lastPlottedT !== null && k === r0 && s.t - cur.lastPlottedT > Math.max(gap, 0.002)) {
        cur.started = false;
      } else if (k > r0 && s.t - samples[k - 1].t > gap) {
        flush();
        curCol = -1;
        cur.started = false;
      }
      const col = Math.max(0, Math.min(w - 1, Math.floor(toX(s.t))));
      if (col !== curCol) {
        flush();
        curCol = col;
        cFirst = val;
        cMin = val;
        cMax = val;
      } else {
        if (val < cMin) cMin = val;
        if (val > cMax) cMax = val;
      }
      colLastT = s.t;
    }
    flush();
  }

  if (r1 + 1 < samples.length && samples[r1 + 1].t - samples[r1].t <= gap) {
    const a = samples[r1], b = samples[r1 + 1];
    const f = (tEnd - a.t) / Math.max(1e-12, b.t - a.t);
    pushPoint(tEnd, pick(a) + f * (pick(b) - pick(a)), true);
  }
}
