import type { ScopeBucket, ScopeSample } from '../types/scope';

export const MAX_RAW_SAMPLES = 8000;
export const BUCKET_DT = 0.001;
export const MAX_BUCKETS = 30000;

export function pushSampleToBuckets(buckets: ScopeBucket[], pt: ScopeSample): void {
  const bIdx = Math.floor(pt.t / BUCKET_DT);
  const p = pt.v * pt.i;
  const last = buckets.length > 0 ? buckets[buckets.length - 1] : null;
  if (last && Math.floor(last.t / BUCKET_DT) === bIdx) {
    const nextC = last.count + 1;
    last.t = pt.t;
    if (pt.v < last.vMin) last.vMin = pt.v;
    if (pt.v > last.vMax) last.vMax = pt.v;
    last.vAvg += (pt.v - last.vAvg) / nextC;
    if (pt.i < last.iMin) last.iMin = pt.i;
    if (pt.i > last.iMax) last.iMax = pt.i;
    last.iAvg += (pt.i - last.iAvg) / nextC;
    if (p < last.pMin) last.pMin = p;
    if (p > last.pMax) last.pMax = p;
    last.pAvg += (p - last.pAvg) / nextC;
    last.count = nextC;
    return;
  }
  buckets.push({
    t: pt.t, vMin: pt.v, vMax: pt.v, vAvg: pt.v,
    iMin: pt.i, iMax: pt.i, iAvg: pt.i,
    pMin: p, pMax: p, pAvg: p, count: 1,
  });
  if (buckets.length > MAX_BUCKETS + 500) {
    buckets.splice(0, buckets.length - MAX_BUCKETS);
  }
}
