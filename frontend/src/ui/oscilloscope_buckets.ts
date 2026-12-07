import type { ScopeBucket, ScopeSample, ScopeTraceItem } from '../types/scope';

export const MAX_RAW_SAMPLES = 24000;
export const BUCKET_DT = 0.001;
export const MAX_BUCKETS = 30000;

function isValidSample(pt: ScopeSample | undefined): pt is ScopeSample {
  return Boolean(pt && Number.isFinite(pt.t) && Number.isFinite(pt.v) && Number.isFinite(pt.i));
}

export function getTraceLatestT(tr: Pick<ScopeTraceItem, 'samples' | 'buckets'>): number | null {
  const sLast = tr.samples.length > 0 ? tr.samples[tr.samples.length - 1].t : null;
  const bLast = tr.buckets && tr.buckets.length > 0 ? tr.buckets[tr.buckets.length - 1].t : null;
  if (sLast === null) return bLast;
  if (bLast === null) return sLast;
  return Math.max(sLast, bLast);
}

export function getTraceOldestT(tr: Pick<ScopeTraceItem, 'samples' | 'buckets'>): number | null {
  const sFirst = tr.samples.length > 0 ? tr.samples[0].t : null;
  const bFirst = tr.buckets && tr.buckets.length > 0 ? tr.buckets[0].t : null;
  if (sFirst === null) return bFirst;
  if (bFirst === null) return sFirst;
  return Math.min(sFirst, bFirst);
}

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

export function ingestTraceSamples(
  tr: Pick<ScopeTraceItem, 'samples' | 'buckets'>,
  incoming: ScopeSample[],
  maxSamples = MAX_RAW_SAMPLES
): boolean {
  if (!Array.isArray(tr.buckets)) tr.buckets = [];
  let didReset = false;
  let lastT = getTraceLatestT(tr);

  for (const pt of incoming) {
    if (!isValidSample(pt)) continue;
    if (lastT !== null && pt.t < lastT - 1e-9) {
      tr.samples = [];
      tr.buckets = [];
      lastT = null;
      didReset = true;
    }
    if (lastT === null || pt.t > lastT + 1e-9) {
      tr.samples.push(pt);
      pushSampleToBuckets(tr.buckets, pt);
      lastT = pt.t;
    }
  }
  if (tr.samples.length > maxSamples + 1000) {
    tr.samples.splice(0, tr.samples.length - maxSamples);
  }
  return didReset;
}

function mergeBoundaryBucket(older: ScopeBucket, newer: ScopeBucket): void {
  const total = older.count + newer.count;
  if (total <= 0) return;
  newer.vMin = Math.min(older.vMin, newer.vMin);
  newer.vMax = Math.max(older.vMax, newer.vMax);
  newer.vAvg = (older.vAvg * older.count + newer.vAvg * newer.count) / total;
  newer.iMin = Math.min(older.iMin, newer.iMin);
  newer.iMax = Math.max(older.iMax, newer.iMax);
  newer.iAvg = (older.iAvg * older.count + newer.iAvg * newer.count) / total;
  newer.pMin = Math.min(older.pMin, newer.pMin);
  newer.pMax = Math.max(older.pMax, newer.pMax);
  newer.pAvg = (older.pAvg * older.count + newer.pAvg * newer.count) / total;
  newer.count = total;
}

export function prependPreRollSamples(
  tr: Pick<ScopeTraceItem, 'samples' | 'buckets'>,
  preRoll: ScopeSample[],
  maxSamples = MAX_RAW_SAMPLES
): void {
  if (!preRoll || preRoll.length === 0) return;
  if (!Array.isArray(tr.buckets)) tr.buckets = [];
  const valid = preRoll.filter(isValidSample);
  if (valid.length === 0) return;

  if (tr.samples.length === 0 && tr.buckets.length === 0) {
    ingestTraceSamples(tr, valid, maxSamples);
    return;
  }

  const existingFirstT = getTraceOldestT(tr);
  const existingLastT = getTraceLatestT(tr);
  if (existingFirstT === null || existingLastT === null) return;
  if (valid[valid.length - 1].t > existingLastT + 1e-9) return;

  const older: ScopeSample[] = [];
  let prevT = -Infinity;
  for (const pt of valid) {
    if (pt.t >= existingFirstT - 1e-9) break;
    if (pt.t > prevT + 1e-9) {
      older.push(pt);
      prevT = pt.t;
    }
  }
  if (older.length === 0) return;

  tr.samples = older.concat(tr.samples);
  if (tr.samples.length > maxSamples) {
    tr.samples.splice(0, tr.samples.length - maxSamples);
  }

  const olderBuckets: ScopeBucket[] = [];
  for (const pt of older) pushSampleToBuckets(olderBuckets, pt);
  if (tr.buckets.length === 0) {
    tr.buckets = olderBuckets;
  } else if (olderBuckets.length > 0) {
    const lastOlder = olderBuckets[olderBuckets.length - 1];
    if (Math.floor(lastOlder.t / BUCKET_DT) === Math.floor(tr.buckets[0].t / BUCKET_DT)) {
      mergeBoundaryBucket(lastOlder, tr.buckets[0]);
      olderBuckets.pop();
    }
    tr.buckets = olderBuckets.concat(tr.buckets);
  }
  if (tr.buckets.length > MAX_BUCKETS) {
    tr.buckets.splice(0, tr.buckets.length - MAX_BUCKETS);
  }
}
