import assert from 'node:assert/strict';
import test from 'node:test';
import type { Component, TickSnapshot, Wire } from '../src/types/circuit.ts';
import type { ScopeSegment, ScopeSeries } from '../src/types/scope.ts';
import { computeScopeMetrics } from '../src/ui/oscilloscope_metrics.ts';
import { traceRingWaveform, type Path2DLike } from '../src/ui/oscilloscope_plot.ts';
import { ScopeRingBuffer } from '../src/ui/oscilloscope_ring.ts';

function makeSegment(id: string, kind: 'component' | 'wire', targetId: string): ScopeSegment {
  return {
    id,
    title: id,
    targetKind: kind,
    targetId,
    targetLabel: targetId,
    traces: [
      {
        id: `tr_${targetId}`,
        targetKind: kind,
        targetId,
        targetLabel: targetId,
        color: '#22c55e',
        vScaleMode: 'auto',
        vDiv: 5,
        iScaleMode: 'auto',
        iDiv: 0.01,
        vGain: 1,
        vOffset: 0,
        iGain: 1,
        iOffset: 0,
        ring: new ScopeRingBuffer(4096),
        stats: null,
        visible: true,
      },
    ],
    channelMode: 'v',
    vScaleMode: 'auto',
    vDiv: 5,
    iScaleMode: 'auto',
    iDiv: 0.01,
    tScaleMode: 'auto',
    timePerDiv: 0.02,
    viewStart: 0,
    viewEnd: 0.2,
    pinned: false,
    frozen: false,
    cursorsEnabled: false,
    cursor1Frac: 0.25,
    cursor2Frac: 0.75,
    stats: null,
  };
}

function ingestTickPacket(seg: ScopeSegment, _c: Map<string, Component>, _w: Map<string, Wire>, snap: TickSnapshot): void {
  if (seg.frozen || (snap.status !== 'running' && snap.status !== 'paused') || !snap.scopeData) return;
  for (const tr of seg.traces) {
    const shortKey = `${tr.targetKind === 'component' ? 'c' : 'w'}:${tr.targetId}`;
    const longKey = `${tr.targetKind}:${tr.targetId}`;
    const ser = snap.scopeData[shortKey] ?? snap.scopeData[longKey] ?? snap.scopeData[tr.targetId];
    if (ser && ser.t.length > 0) tr.ring.ingestSeries(ser);
  }
}

test('30 consecutive 33ms packets interleaved with empty 16ms ticks accumulate 50Hz sine without wiping', () => {
  const seg = makeSegment('seg1', 'component', 'res_r1');
  const comps = new Map<string, Component>();
  const wires = new Map<string, Wire>();
  const vPeak = 12 * Math.SQRT2;
  const dtPacket = 0.0033;

  for (let p = 0; p < 30; p++) {
    const t0 = p * dtPacket;
    const t: number[] = [];
    const v: number[] = [];
    const i: number[] = [];
    for (let s = 1; s <= 10; s++) {
      const tk = t0 + (s * dtPacket) / 10;
      const vk = vPeak * Math.sin(2 * Math.PI * 50 * tk);
      t.push(tk);
      v.push(vk);
      i.push(vk / 1000);
    }
    const batchSnap = {
      status: 'running',
      tick: p * 2 + 1,
      simTime: t[t.length - 1],
      scopeData: { 'c:res_r1': { t, v, i } satisfies ScopeSeries },
    } as unknown as TickSnapshot;
    ingestTickPacket(seg, comps, wires, batchSnap);

    // Interleaved odd 16ms frame with NO scopeData and slightly advanced simTime:
    const emptySnap = {
      status: 'running',
      tick: p * 2 + 2,
      simTime: t[t.length - 1] + 0.00016,
    } as unknown as TickSnapshot;
    ingestTickPacket(seg, comps, wires, emptySnap);
  }

  const ring = seg.traces[0].ring;
  assert.equal(ring.length, 300, 'all 300 streamed samples should remain intact');
  const samples = Array.from({ length: ring.length }, (_, k) => ({ t: ring.tAt(k), v: ring.vAt(k), i: ring.iAt(k) }));
  const m = computeScopeMetrics(samples);
  assert.ok(m.vMax - m.vMin > 30, `expected Vpp > 30V, got ${m.vMax - m.vMin}`);
  assert.ok(m.freqHz !== null && Math.abs(m.freqHz - 50) <= 1.5, `expected ~50Hz, got ${m.freqHz}`);
});

test('ScopeRingBuffer tolerates <=1ms jitter without clearing and merges async PreRoll', () => {
  const ring = new ScopeRingBuffer(256);
  ring.ingestSeries({ t: [0.050, 0.052, 0.054], v: [1, 2, 3], i: [0.1, 0.2, 0.3] });
  // Small backwards timestamp < 1ms must NOT wipe the ring:
  assert.equal(ring.push(0.0535, 9, 0.9), false);
  assert.equal(ring.length, 3);
  // Real reset (> 1ms backward jump) clears cleanly:
  assert.equal(ring.push(0.001, 0.5, 0.05), true);
  assert.equal(ring.length, 1);

  const asyncRing = new ScopeRingBuffer(256);
  asyncRing.ingestSeries({ t: [0.020, 0.025], v: [2, 2.5], i: [0.2, 0.25] });
  // Async pre-roll contains both older history and one slightly newer point (0.026 > existingLast 0.025):
  asyncRing.prependPreRollSeries({ t: [0.005, 0.010, 0.020, 0.026], v: [0.5, 1.0, 2.0, 2.6], i: [0.05, 0.1, 0.2, 0.26] });
  assert.equal(asyncRing.length, 5);
  assert.ok(Math.abs(asyncRing.tAt(0) - 0.005) < 1e-9);
  assert.ok(Math.abs(asyncRing.tAt(4) - 0.026) < 1e-9);
});

test('traceRingWaveform breaks huge sparse gap instead of drawing full-width diagonal', () => {
  const ring = new ScopeRingBuffer(32);
  ring.ingestSeries({ t: [0.002, 0.095], v: [0, 12], i: [0, 0.01] });
  const cmds: string[] = [];
  const path: Path2DLike = {
    moveTo: () => cmds.push('M'),
    lineTo: () => cmds.push('L'),
  };
  traceRingWaveform(path, ring, 0, 0.1, 200, 100, 20, 'v');
  assert.deepEqual(cmds, ['M', 'M'], '2 sparse points across 93% of window must pen-lift instead of drawing diagonal line');
});
