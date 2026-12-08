import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SCOPE_INFO,
  type ScopeSample,
  type ScopeSegment,
  type ScopeTraceItem,
} from '../src/types/scope.ts';
import { traceRingWaveform, type Path2DLike } from '../src/ui/oscilloscope_plot.ts';
import { ScopeRingBuffer } from '../src/ui/oscilloscope_ring.ts';
import {
  computeLeftBaselineX,
  computeMaxZoomSpan,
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

function makeSegment(samples: ScopeSample[]): ScopeSegment {
  const ring = new ScopeRingBuffer();
  ring.ingestBatch(samples);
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
    ring,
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
    viewEnd: ring.lastT() ?? 0,
    info: { ...DEFAULT_SCOPE_INFO },
    traces: [trace],
  };
}

test('zoomAtCursor locks to right edge in live mode and keeps viewEnd clamped in manual pan', () => {
  const oldStart = 1.0;
  const oldEnd = 1.1; // 100ms window
  for (const r of [0.1, 0.5, 0.95]) {
    // Live mode: always locks to right edge (tLatest = 1.1) and preserves followLive = true.
    const liveZoom = zoomAtCursor({ viewStart: oldStart, viewEnd: oldEnd, followLive: true, frozen: false }, 0.02, r, 0.0, 1.1);
    assert.equal(liveZoom.followLive, true);
    assert.ok(Math.abs(liveZoom.viewEnd - 1.1) < 1e-12);
    assert.ok(Math.abs(liveZoom.viewStart - 1.08) < 1e-12);

    // Panned mode: preserves right edge viewEnd clamped within [tFirst + span, tLatest].
    const pannedIn = zoomAtCursor({ viewStart: oldStart, viewEnd: oldEnd, followLive: false, frozen: true }, 0.02, r, 0.0, 2.0);
    assert.equal(pannedIn.followLive, false);
    assert.ok(Math.abs(pannedIn.viewEnd - 1.1) < 1e-12);
    assert.ok(Math.abs(pannedIn.viewStart - 1.08) < 1e-12);
  }

  // When dataSpan < span, panViewport keeps viewEnd <= tLatest (never pushes past tLatest).
  const pShort = panViewport(0.02, 0.1, -500, 1000, 0.0, 0.02);
  assert.ok(pShort.viewEnd <= 0.02 + 1e-12);
  assert.ok(Math.abs(pShort.viewEnd - 0.02) < 1e-12);

  // Left baseline X is > 0 when simulation history is shorter than the window span.
  const segShort = makeSegment([
    { t: 0.0, v: 5, i: 0.01 },
    { t: 0.02, v: 5, i: 0.01 },
  ]);
  segShort.msPerDiv = 10; // span = 0.1s
  const vpShort = resolveSegmentViewport(segShort, 'free');
  const bx = computeLeftBaselineX(vpShort, 500);
  assert.ok(Math.abs(bx - 400) < 1e-6, `expected 80ms empty left baseline = 400px, got ${bx}`);

  // Max zoom-out span guard prevents blanking 90% of screen.
  assert.equal(computeMaxZoomSpan(0.0, 0.1), 0.5);
  assert.equal(computeMaxZoomSpan(0.0, 1.0), 1.25);
  assert.equal(computeMaxZoomSpan(0.0, 10.0), 2.0);
});

test('panViewport shifts window proportionally and clamps strictly within [tFirst + span, tLatest]', () => {
  const span = 1.0;
  const p1 = panViewport(10.0, span, 200, 1000, 0.0, 10.0);
  assert.equal(p1.followLive, false);
  assert.ok(Math.abs(p1.viewEnd - 9.8) < 1e-12);
  assert.ok(Math.abs(p1.viewStart - 8.8) < 1e-12);

  // Clamp at left boundary (tFirst + span)
  const pLeft = panViewport(2.0, span, 5000, 1000, 0.0, 10.0);
  assert.ok(Math.abs(pLeft.viewEnd - 1.0) < 1e-12);
  assert.ok(Math.abs(pLeft.viewStart - 0.0) < 1e-12);

  // Clamp at right boundary (tLatest)
  const pRight = panViewport(9.5, span, -5000, 1000, 0.0, 10.0);
  assert.ok(Math.abs(pRight.viewEnd - 10.0) < 1e-12);
});

test('ScopeRingBuffer monotonic reset clears ring and prependPreRollSeries prepends older history', () => {
  const ring = new ScopeRingBuffer();
  const batch1: ScopeSample[] = [];
  for (let k = 0; k <= 50; k++) batch1.push({ t: k * 0.01, v: 5, i: 0.01 });
  assert.equal(ring.ingestBatch(batch1), false);
  assert.equal(ring.length, 51);

  // Timestamp went backward (simulation reset): ring must wipe before pushing t=0.01.
  const didReset = ring.ingestSeries({ t: [0.01], v: [2], i: [0.004] });
  assert.equal(didReset, true);
  assert.equal(ring.length, 1);
  assert.equal(ring.firstT(), 0.01);

  const ringLive = new ScopeRingBuffer();
  ringLive.ingestSeries({
    t: [0.51, 0.52],
    v: [5, 5],
    i: [0.01, 0.01],
  });
  const preT: number[] = [], preV: number[] = [], preI: number[] = [];
  for (let k = 0; k <= 50; k++) {
    preT.push(k * 0.01);
    preV.push(k * 0.1);
    preI.push(0.001);
  }
  ringLive.prependPreRollSeries({ t: preT, v: preV, i: preI });
  assert.equal(ringLive.firstT(), 0);
  assert.equal(ringLive.lastT(), 0.52);
  assert.equal(ringLive.length, 53);
});

test('traceRingWaveform supports direct mode, 1px min/max mode, gap pen-lift, and no fake edges', () => {
  const ringGap = new ScopeRingBuffer();
  for (let k = 0; k <= 10; k++) ringGap.push(k * 0.005, 5, 0.01);
  for (let k = 0; k <= 10; k++) ringGap.push(0.5 + k * 0.005, 10, 0.02);

  const rec = makeRecorder();
  traceRingWaveform(rec.path, ringGap, 0.0, 1.0, 500, 100, 12, 'v');
  const moveTos = rec.ops.filter((op) => op.cmd === 'M');
  assert.ok(moveTos.length >= 2, `expected pen lift moveTo across 0.45s gap, got ${moveTos.length} moveTos`);
  for (const op of rec.ops) {
    assert.ok(op.x <= 276, `expected no fake edge extension past data end (275px), got x=${op.x}`);
  }

  // Dense 3950 Hz PWM (> 2*w samples) renders via 1px column min/max mode with crisp 0V/5V coverage across full width.
  const ringDense = new ScopeRingBuffer();
  const freq = 3950;
  for (let k = 0; k <= 5000; k++) {
    const t = k * 0.00001; // 50 ms total
    const ph = (t * freq) % 1;
    ringDense.push(t, ph < 0.5 ? 5 : 0, ph < 0.5 ? 0.005 : 0);
  }
  const recDense = makeRecorder();
  traceRingWaveform(recDense.path, ringDense, 0.0, 0.05, 300, 100, 6, 'v');
  const ys = recDense.ops.map((o) => o.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  assert.ok(minY < 16 && maxY > 48, `expected full 0V..5V swing in 1px min/max mode, got y=[${minY}, ${maxY}]`);
  assert.equal(recDense.ops.filter((o) => o.cmd === 'M').length, 1);
});

test('Falstad right-edge continuous flow and trigger DC/RC stability + pan preservation', () => {
  // 1. Live right-edge continuous flow even when dataSpan < span.
  const segFlow = makeSegment([
    { t: 0.0, v: 0, i: 0 },
    { t: 0.01, v: 3, i: 0.003 },
    { t: 0.02, v: 5, i: 0.005 },
  ]);
  segFlow.msPerDiv = 10; // span = 0.1s
  const vpFlow = resolveSegmentViewport(segFlow, 'free');
  assert.ok(Math.abs(vpFlow.viewEnd - 0.02) < 1e-12);
  assert.ok(Math.abs(vpFlow.viewStart - (-0.08)) < 1e-12);

  // 2. Trigger auto-fallback on pure DC (5V) and one-shot RC curve (no oscillation -> no random jump)
  const dcSamples: ScopeSample[] = Array.from({ length: 200 }, (_, k) => ({ t: k * 0.001, v: 5, i: 0.01 }));
  const vpDc = resolveSegmentViewport(makeSegment(dcSamples), 'trigger');
  assert.equal(vpDc.triggered, false);
  assert.ok(Math.abs(vpDc.viewEnd - 0.199) < 1e-9);

  const rcSamples: ScopeSample[] = Array.from({ length: 200 }, (_, k) => {
    const t = k * 0.001;
    return { t, v: 5 * (1 - Math.exp(-t / 0.02)), i: 0.01 * Math.exp(-t / 0.02) };
  });
  const vpRc = resolveSegmentViewport(makeSegment(rcSamples), 'trigger');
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
