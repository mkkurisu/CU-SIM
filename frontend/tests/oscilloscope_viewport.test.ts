import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SCOPE_INFO,
  type ScopeBucket,
  type ScopeSample,
  type ScopeSegment,
  type ScopeTraceItem,
} from '../src/types/scope.ts';
import {
  ingestTraceSamples,
  prependPreRollSamples,
  pushSampleToBuckets,
} from '../src/ui/oscilloscope_buckets.ts';
import { traceStitchedWaveform, type Path2DLike } from '../src/ui/oscilloscope_plot.ts';
import {
  panViewport,
  resolveSegmentViewport,
  zoomAtCursor,
} from '../src/ui/oscilloscope_viewport.ts';

interface PathOp {
  cmd: 'M' | 'L';
  x: number;
  y: number;
}

function makeRecorder(): { path: Path2DLike; ops: PathOp[] } {
  const ops: PathOp[] = [];
  return {
    ops,
    path: {
      moveTo(x: number, y: number) { ops.push({ cmd: 'M', x, y }); },
      lineTo(x: number, y: number) { ops.push({ cmd: 'L', x, y }); },
    },
  };
}

function makeSegment(samples: ScopeSample[], buckets: ScopeBucket[] = []): ScopeSegment {
  const trace: ScopeTraceItem = {
    targetKind: 'component',
    targetId: 'res_r1',
    label: 'R1',
    vColor: '#38bdf8',
    iColor: '#f59e0b',
    pColor: '#c084fc',
    showV: true,
    showI: true,
    showP: false,
    samples,
    buckets,
  };
  return {
    id: 'seg_1',
    targetKind: 'component',
    targetId: 'res_r1',
    label: 'R1',
    color: '#38bdf8',
    msPerDiv: 10,
    frozen: false,
    followLive: true,
    viewEnd: samples.length ? samples[samples.length - 1].t : 0,
    info: { ...DEFAULT_SCOPE_INFO },
    traces: [trace],
    samples,
  };
}

test('zoomAtCursor preserves tCursor pixel ratio for r=0.25, 0.5, 0.75', () => {
  const oldStart = 1.0;
  const oldEnd = 1.1; // 100ms window
  for (const r of [0.25, 0.5, 0.75]) {
    const tCursor = oldStart + r * (oldEnd - oldStart);
    const zoomedIn = zoomAtCursor({ viewStart: oldStart, viewEnd: oldEnd, followLive: false, frozen: true }, 0.02, r, 2.0);
    assert.equal(zoomedIn.followLive, false);
    const ratioIn = (tCursor - zoomedIn.viewStart) / (zoomedIn.viewEnd - zoomedIn.viewStart);
    assert.ok(Math.abs(ratioIn - r) < 1e-12, `zoom-in ratio mismatch for r=${r}: got ${ratioIn}`);

    const zoomedOut = zoomAtCursor({ viewStart: zoomedIn.viewStart, viewEnd: zoomedIn.viewEnd, followLive: false, frozen: true }, 0.1, r, 2.0);
    const ratioOut = (tCursor - zoomedOut.viewStart) / (zoomedOut.viewEnd - zoomedOut.viewStart);
    assert.ok(Math.abs(ratioOut - r) < 1e-12, `zoom-out ratio mismatch for r=${r}: got ${ratioOut}`);
  }

  // Live zoom on left/center (r < 0.90) locks onto cursor and disables followLive.
  const liveMid = zoomAtCursor({ viewStart: 1.0, viewEnd: 1.1, followLive: true, frozen: false }, 0.02, 0.5, 1.1);
  assert.equal(liveMid.followLive, false);
  const tCurMid = 1.0 + 0.5 * 0.1;
  assert.ok(Math.abs((tCurMid - liveMid.viewStart) / 0.02 - 0.5) < 1e-12);

  // Live zoom near right edge (r >= 0.90) keeps followLive anchored to tLatest.
  const liveRight = zoomAtCursor({ viewStart: 1.0, viewEnd: 1.1, followLive: true, frozen: false }, 0.02, 0.95, 1.1);
  assert.equal(liveRight.followLive, true);
  assert.ok(Math.abs(liveRight.viewEnd - 1.1) < 1e-12);
});

test('panViewport shifts window proportionally and clamps within [tOldest + span*0.1, tLatest]', () => {
  const span = 1.0;
  const p1 = panViewport(10.0, span, 200, 1000, 0.0, 10.0);
  assert.equal(p1.followLive, false);
  assert.ok(Math.abs(p1.viewEnd - 9.8) < 1e-12);
  assert.ok(Math.abs(p1.viewStart - 8.8) < 1e-12);

  // Clamp at left boundary (tOldest + span*0.1)
  const pLeft = panViewport(0.5, span, 5000, 1000, 0.0, 10.0);
  assert.ok(Math.abs(pLeft.viewEnd - 0.1) < 1e-12);

  // Clamp at right boundary (tLatest)
  const pRight = panViewport(9.5, span, -5000, 1000, 0.0, 10.0);
  assert.ok(Math.abs(pRight.viewEnd - 10.0) < 1e-12);
});

test('monotonic timestamp reset clears both raw and bucket buffers, and pre-roll prepends cleanly', () => {
  const tr: ScopeTraceItem = {
    targetKind: 'component', targetId: 'res_r1', label: 'R1',
    vColor: '#38bdf8', iColor: '#f59e0b', pColor: '#c084fc',
    showV: true, showI: true, showP: false, samples: [], buckets: [],
  };
  const batch1: ScopeSample[] = [];
  for (let k = 0; k <= 50; k++) batch1.push({ t: k * 0.01, v: 5, i: 0.01 });
  assert.equal(ingestTraceSamples(tr, batch1), false);
  assert.equal(tr.samples.length, 51);
  assert.ok((tr.buckets?.length ?? 0) >= 50);

  // Timestamp went backward (simulation reset): both buffers must wipe before pushing t=0.01.
  const didReset = ingestTraceSamples(tr, [{ t: 0.01, v: 2, i: 0.004 }]);
  assert.equal(didReset, true);
  assert.equal(tr.samples.length, 1);
  assert.equal(tr.buckets?.length, 1);
  assert.equal(tr.samples[0].t, 0.01);

  // Pre-roll hydration prepends older samples before already-arrived live samples.
  const trLive: ScopeTraceItem = {
    targetKind: 'component', targetId: 'res_r1', label: 'R1',
    vColor: '#38bdf8', iColor: '#f59e0b', pColor: '#c084fc',
    showV: true, showI: true, showP: false, samples: [], buckets: [],
  };
  ingestTraceSamples(trLive, [
    { t: 0.51, v: 5, i: 0.01 },
    { t: 0.52, v: 5, i: 0.01 },
  ]);
  const preRoll: ScopeSample[] = [];
  for (let k = 0; k <= 50; k++) preRoll.push({ t: k * 0.01, v: k * 0.1, i: 0.001 });
  prependPreRollSamples(trLive, preRoll);
  assert.equal(trLive.samples[0].t, 0);
  assert.equal(trLive.samples[trLive.samples.length - 1].t, 0.52);
  assert.ok((trLive.buckets?.length ?? 0) >= 52);
});

test('traceStitchedWaveform lifts pen across gaps, avoids fake edge lines, and stitches buckets+highRes', () => {
  const cluster1: ScopeSample[] = [];
  const cluster2: ScopeSample[] = [];
  for (let k = 0; k <= 10; k++) cluster1.push({ t: k * 0.005, v: 5, i: 0.01 });
  for (let k = 0; k <= 10; k++) cluster2.push({ t: 0.5 + k * 0.005, v: 10, i: 0.02 });
  const gapped = [...cluster1, ...cluster2];

  const rec = makeRecorder();
  traceStitchedWaveform(rec.path, gapped, undefined, 0.0, 1.0, 500, 100, 12, (s) => s.v, (b) => b.vMin, (b) => b.vMax);
  const moveTos = rec.ops.filter((op) => op.cmd === 'M');
  assert.ok(moveTos.length >= 2, `expected pen lift moveTo across 0.45s gap, got ${moveTos.length} moveTos`);
  // Ensure no fake line extends to x=w when data ends at t=0.55s (x = 275px).
  for (const op of rec.ops) {
    assert.ok(op.x <= 276, `expected no fake edge extension past data end (275px), got x=${op.x}`);
  }

  // Seamless bucket -> highRes stitching over [1.0, 2.0] where buckets cover [0, 2.0] and highRes covers [1.5, 2.0].
  const buckets: ScopeBucket[] = [];
  for (let ms = 0; ms <= 2000; ms++) {
    pushSampleToBuckets(buckets, { t: ms * 0.001, v: 5 * Math.sin(ms * 0.01), i: 0.01 });
  }
  const highRes: ScopeSample[] = [];
  for (let k = 0; k <= 500; k++) {
    const t = 1.5 + k * 0.001;
    highRes.push({ t, v: 5 * Math.sin(t * 10), i: 0.01 });
  }
  const recStitch = makeRecorder();
  traceStitchedWaveform(
    recStitch.path, highRes, buckets, 1.0, 2.0, 600, 100, 6,
    (s) => s.v, (b) => b.vMin, (b) => b.vMax
  );
  const stitchMoves = recStitch.ops.filter((op) => op.cmd === 'M');
  assert.equal(stitchMoves.length, 1, `expected single continuous subpath across bucket/highRes seam, got ${stitchMoves.length}`);
  assert.ok(recStitch.ops.some((op) => op.x < 10) && recStitch.ops.some((op) => op.x > 590));
});

test('roll mode left-alignment and trigger DC/RC stability + pan preservation', () => {
  // 1. Roll mode: total data 0.02s < 0.1s span -> viewStart = tFirst (0.0)
  const shortSamples: ScopeSample[] = [
    { t: 0.0, v: 0, i: 0 },
    { t: 0.01, v: 3, i: 0.003 },
    { t: 0.02, v: 5, i: 0.005 },
  ];
  const segRoll = makeSegment(shortSamples);
  segRoll.msPerDiv = 10; // span = 0.1s
  const vpRoll = resolveSegmentViewport(segRoll, 'free');
  assert.equal(vpRoll.rollMode, true);
  assert.equal(vpRoll.viewStart, 0.0);
  assert.ok(Math.abs(vpRoll.viewEnd - 0.1) < 1e-12);

  // 2. Trigger auto-fallback on pure DC (5V) and one-shot RC curve (no oscillation -> no random jump)
  const dcSamples: ScopeSample[] = Array.from({ length: 200 }, (_, k) => ({ t: k * 0.001, v: 5, i: 0.01 }));
  const segDc = makeSegment(dcSamples);
  const vpDc = resolveSegmentViewport(segDc, 'trigger');
  assert.equal(vpDc.triggered, false);
  assert.ok(Math.abs(vpDc.viewEnd - 0.199) < 1e-9);

  const rcSamples: ScopeSample[] = Array.from({ length: 200 }, (_, k) => {
    const t = k * 0.001;
    return { t, v: 5 * (1 - Math.exp(-t / 0.02)), i: 0.01 * Math.exp(-t / 0.02) };
  });
  const segRc = makeSegment(rcSamples);
  const vpRc = resolveSegmentViewport(segRc, 'trigger');
  assert.equal(vpRc.triggered, false);
  assert.ok(Math.abs(vpRc.viewEnd - 0.199) < 1e-9);

  // 3. Periodic 50Hz sine triggers when live, but NEVER overrides manual pan (followLive=false)
  const sineSamples: ScopeSample[] = Array.from({ length: 300 }, (_, k) => {
    const t = k * 0.0005;
    return { t, v: 10 * Math.sin(2 * Math.PI * 50 * t), i: 0.01 };
  });
  const segSine = makeSegment(sineSamples);
  segSine.msPerDiv = 2; // 20ms span
  const vpTrig = resolveSegmentViewport(segSine, 'trigger');
  assert.equal(vpTrig.triggered, true);

  segSine.followLive = false;
  segSine.viewEnd = 0.075;
  const vpPanned = resolveSegmentViewport(segSine, 'trigger');
  assert.equal(vpPanned.triggered, false);
  assert.equal(vpPanned.viewEnd, 0.075);
});
