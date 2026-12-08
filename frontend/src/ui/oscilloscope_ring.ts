import type { ScopeRingLike, ScopeSample, ScopeSeries, ScopeWindowStats } from '../types/scope';

export const RING_CAPACITY = 65536;

export class ScopeRingBuffer implements ScopeRingLike {
  readonly capacity: number;
  private tBuf: Float64Array;
  private vBuf: Float64Array;
  private iBuf: Float64Array;
  private head = 0;
  private count = 0;

  constructor(capacity = RING_CAPACITY) {
    this.capacity = Math.max(16, capacity);
    this.tBuf = new Float64Array(this.capacity);
    this.vBuf = new Float64Array(this.capacity);
    this.iBuf = new Float64Array(this.capacity);
  }

  get length(): number {
    return this.count;
  }

  private slot(idx: number): number {
    let s = this.head + idx;
    if (s >= this.capacity) s -= this.capacity;
    return s;
  }

  tAt(idx: number): number { return this.tBuf[this.slot(idx)]; }
  vAt(idx: number): number { return this.vBuf[this.slot(idx)]; }
  iAt(idx: number): number { return this.iBuf[this.slot(idx)]; }
  pAt(idx: number): number {
    const s = this.slot(idx);
    return this.vBuf[s] * this.iBuf[s];
  }

  firstT(): number | null { return this.count > 0 ? this.tBuf[this.head] : null; }
  lastT(): number | null { return this.count > 0 ? this.tAt(this.count - 1) : null; }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }

  push(t: number, v: number, i: number): boolean {
    if (!Number.isFinite(t) || !Number.isFinite(v) || !Number.isFinite(i)) return false;
    let didReset = false;
    if (this.count > 0) {
      const last = this.tAt(this.count - 1);
      if (t < last - 1e-3) {
        this.clear();
        didReset = true;
      } else if (t <= last + 1e-9) {
        return false;
      }
    }
    let writeSlot: number;
    if (this.count < this.capacity) {
      writeSlot = this.slot(this.count);
      this.count++;
    } else {
      writeSlot = this.head;
      this.head = this.head + 1 >= this.capacity ? 0 : this.head + 1;
    }
    this.tBuf[writeSlot] = t;
    this.vBuf[writeSlot] = v;
    this.iBuf[writeSlot] = i;
    return didReset;
  }

  ingestBatch(incoming: ScopeSample[]): boolean {
    let didReset = false;
    for (let k = 0; k < incoming.length; k++) {
      const pt = incoming[k];
      if (pt && this.push(pt.t, pt.v, pt.i)) didReset = true;
    }
    return didReset;
  }

  ingestSeries(series: ScopeSeries): boolean {
    const tArr = series?.t;
    const vArr = series?.v;
    const iArr = series?.i;
    if (!tArr || !vArr || !iArr) return false;
    const len = Math.min(tArr.length, vArr.length, iArr.length);
    let didReset = false;
    for (let k = 0; k < len; k++) {
      if (this.push(tArr[k], vArr[k], iArr[k])) didReset = true;
    }
    return didReset;
  }

  prependPreRoll(preRoll: ScopeSample[]): void {
    if (!preRoll || preRoll.length === 0) return;
    const n = preRoll.length;
    const tArr = new Float64Array(n);
    const vArr = new Float64Array(n);
    const iArr = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const pt = preRoll[k];
      tArr[k] = pt ? pt.t : NaN;
      vArr[k] = pt ? pt.v : NaN;
      iArr[k] = pt ? pt.i : NaN;
    }
    this.prependPreRollArrays(tArr, vArr, iArr);
  }

  prependPreRollSeries(series: ScopeSeries): void {
    if (!series?.t || !series.v || !series.i) return;
    this.prependPreRollArrays(series.t, series.v, series.i);
  }

  private prependPreRollArrays(tArr: ArrayLike<number>, vArr: ArrayLike<number>, iArr: ArrayLike<number>): void {
    const len = Math.min(tArr.length, vArr.length, iArr.length);
    if (len === 0) return;
    if (this.count === 0) {
      for (let k = 0; k < len; k++) this.push(tArr[k], vArr[k], iArr[k]);
      return;
    }
    const existingFirst = this.tBuf[this.head];
    const existingLast = this.tAt(this.count - 1);
    const lastT = tArr[len - 1];
    if (!Number.isFinite(lastT) || lastT < existingFirst - 2.5) return;

    const olderT: number[] = [], olderV: number[] = [], olderI: number[] = [];
    const newerT: number[] = [], newerV: number[] = [], newerI: number[] = [];
    let prevOlder = -Infinity;
    let prevNewer = existingLast;
    for (let k = 0; k < len; k++) {
      const t = tArr[k], v = vArr[k], cur = iArr[k];
      if (!Number.isFinite(t) || !Number.isFinite(v) || !Number.isFinite(cur)) continue;
      if (t < existingFirst - 1e-9) {
        if (t > prevOlder + 1e-9) {
          olderT.push(t); olderV.push(v); olderI.push(cur);
          prevOlder = t;
        }
      } else if (t > prevNewer + 1e-9) {
        newerT.push(t); newerV.push(v); newerI.push(cur);
        prevNewer = t;
      }
    }
    if (olderT.length === 0 && newerT.length === 0) return;

    const total = olderT.length + this.count + newerT.length;
    const drop = total > this.capacity ? total - this.capacity : 0;
    const nextT = new Float64Array(this.capacity);
    const nextV = new Float64Array(this.capacity);
    const nextI = new Float64Array(this.capacity);
    let outIdx = 0;
    for (let k = Math.min(olderT.length, drop); k < olderT.length; k++) {
      nextT[outIdx] = olderT[k]; nextV[outIdx] = olderV[k]; nextI[outIdx] = olderI[k];
      outIdx++;
    }
    for (let k = Math.max(0, Math.min(this.count, drop - olderT.length)); k < this.count; k++) {
      const s = this.slot(k);
      nextT[outIdx] = this.tBuf[s]; nextV[outIdx] = this.vBuf[s]; nextI[outIdx] = this.iBuf[s];
      outIdx++;
    }
    for (let k = Math.max(0, drop - olderT.length - this.count); k < newerT.length; k++) {
      nextT[outIdx] = newerT[k]; nextV[outIdx] = newerV[k]; nextI[outIdx] = newerI[k];
      outIdx++;
    }
    this.tBuf = nextT;
    this.vBuf = nextV;
    this.iBuf = nextI;
    this.head = 0;
    this.count = outIdx;
  }

  firstIndexAtOrAfter(targetT: number): number {
    let lo = 0, hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.tAt(mid) < targetT - 1e-12) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  lastIndexAtOrBefore(targetT: number): number {
    let lo = -1, hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.tAt(mid) <= targetT + 1e-12) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  lowerBound(targetT: number): number {
    if (this.count === 0) return 0;
    let lo = 0, hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.tAt(mid) < targetT) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 ? lo - 1 : 0;
  }

  upperBound(targetT: number): number {
    if (this.count === 0) return -1;
    let lo = 0, hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.tAt(mid) <= targetT + 1e-9) lo = mid;
      else hi = mid - 1;
    }
    return lo < this.count - 1 ? lo + 1 : this.count - 1;
  }

  sampleAtTime(targetT: number): { v: number; i: number } | null {
    if (this.count === 0) return null;
    const t0 = this.tBuf[this.head];
    const tLast = this.tAt(this.count - 1);
    if (targetT < t0 - 1e-9 || targetT > tLast + 1e-9) return null;
    if (targetT <= t0) return { v: this.vBuf[this.head], i: this.iBuf[this.head] };
    if (targetT >= tLast) {
      const s = this.slot(this.count - 1);
      return { v: this.vBuf[s], i: this.iBuf[s] };
    }
    let lo = 0, hi = this.count - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.tAt(mid) <= targetT) lo = mid;
      else hi = mid;
    }
    const sa = this.slot(lo), sb = this.slot(hi);
    const dt = this.tBuf[sb] - this.tBuf[sa];
    const f = dt > 1e-12 ? (targetT - this.tBuf[sa]) / dt : 0;
    return {
      v: this.vBuf[sa] + f * (this.vBuf[sb] - this.vBuf[sa]),
      i: this.iBuf[sa] + f * (this.iBuf[sb] - this.iBuf[sa]),
    };
  }

  extractSlice(i0: number, i1: number, maxPoints = this.count): ScopeSample[] {
    if (this.count === 0) return [];
    const end = Math.min(this.count - 1, i1);
    const start = Math.max(0, Math.max(i0, end - maxPoints + 1));
    if (end < start) return [];
    const out: ScopeSample[] = new Array(end - start + 1);
    for (let k = start; k <= end; k++) {
      const s = this.slot(k);
      out[k - start] = { t: this.tBuf[s], v: this.vBuf[s], i: this.iBuf[s] };
    }
    return out;
  }

  toArray(): ScopeSample[] {
    return this.extractSlice(0, this.count - 1, this.count);
  }

  computeWindowStats(i0: number, i1: number): ScopeWindowStats | null {
    if (this.count === 0) return null;
    const a = Math.max(0, i0);
    const b = Math.min(this.count - 1, i1);
    if (b < a) return null;
    let vMin = Infinity, vMax = -Infinity, sumV = 0;
    let iMin = Infinity, iMax = -Infinity, sumI = 0, sumP = 0;
    for (let k = a; k <= b; k++) {
      const s = this.slot(k);
      const v = this.vBuf[s], i = this.iBuf[s];
      if (v < vMin) vMin = v;
      if (v > vMax) vMax = v;
      if (i < iMin) iMin = i;
      if (i > iMax) iMax = i;
      sumV += v;
      sumI += i;
      sumP += v * i;
    }
    const cnt = b - a + 1;
    return {
      vMin, vMax, vAvg: sumV / cnt,
      iMin, iMax, iAvg: sumI / cnt,
      pAvg: sumP / cnt, count: cnt,
    };
  }
}
