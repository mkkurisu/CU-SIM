import assert from 'node:assert/strict';
import test from 'node:test';
import { formatScopeFreq } from '../src/ui/oscilloscope_format.ts';
import { computeRingMetrics } from '../src/ui/oscilloscope_metrics.ts';
import { traceRingWaveform, type Path2DLike } from '../src/ui/oscilloscope_plot.ts';
import { ScopeRingBuffer } from '../src/ui/oscilloscope_ring.ts';
import {
  MS_PER_DIV_STEPS,
  SEC_PER_DIV_STEPS,
  VOLT_PER_DIV_STEPS,
  computeAcCenteredValue,
  formatSecPerDiv,
  formatVoltPerDiv,
  nearestVoltPerDiv,
  stepMsPerDiv,
  stepVoltPerDiv,
} from '../src/ui/oscilloscope_scales.ts';

test('fixed 1-2-5 Sec/DIV steps match oscilloscope standard without fractional drift', () => {
  assert.deepEqual(
    [...SEC_PER_DIV_STEPS],
    [0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5]
  );
  assert.equal(formatSecPerDiv(0.1), '100µs/div');
  assert.equal(formatSecPerDiv(500), '500ms/div');

  // Walk upward from 1ms -> 2 -> 5 -> 10 -> 20 -> 50 -> 100 -> 200 -> 500ms
  let cur = 1;
  const walked: number[] = [cur];
  for (let i = 0; i < 8; i++) {
    cur = stepMsPerDiv(cur, 1);
    walked.push(cur);
  }
  assert.deepEqual(walked, [1, 2, 5, 10, 20, 50, 100, 200, 500]);
  // Clamping at bounds
  assert.equal(stepMsPerDiv(500, 1), 500);
  assert.equal(stepMsPerDiv(0.1, -1), 0.1);
  // All formatted values are exact 1-2-5 values
  for (const ms of MS_PER_DIV_STEPS) {
    assert.match(formatSecPerDiv(ms), /^(100|200|500)µs\/div$|^(1|2|5|10|20|50|100|200|500)ms\/div$/);
  }
});

test('fixed 1-2-5 Volt/DIV steps transition cleanly from Auto and clamp properly', () => {
  assert.deepEqual(
    [...VOLT_PER_DIV_STEPS],
    [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]
  );
  assert.equal(nearestVoltPerDiv(0.28), 0.2);
  assert.equal(nearestVoltPerDiv(0.45), 0.5);
  assert.equal(stepVoltPerDiv(0.5, -1), 0.2);
  assert.equal(stepVoltPerDiv(0.5, 1), 1);
  assert.equal(stepVoltPerDiv(0.01, -1), 0.01);
  assert.equal(stepVoltPerDiv(500, 1), 500);
  assert.equal(formatVoltPerDiv(0.05), '50mV/div');
  assert.equal(formatVoltPerDiv(0.5), '500mV/div');
  assert.equal(formatVoltPerDiv(20), '20V/div');
});

test('AC coupling subtracts Vavg on canvas plot while preserving Vpp and Hz metrics', () => {
  const ring = new ScopeRingBuffer(8000);
  // 15V DC + 1.2Vpp (amplitude 0.6V) 100Hz ripple over 100ms
  const dt = 0.0001;
  for (let k = 0; k <= 1000; k++) {
    const t = k * dt;
    const v = 15.0 + 0.6 * Math.sin(2 * Math.PI * 100 * t);
    ring.push(t, v, 0.015);
  }
  const m = computeRingMetrics(ring, 0, 0.1);
  assert.equal(m.isDc, false);
  assert.ok(Math.abs(m.vAvg - 15.0) < 0.02, `vAvg expected ~15.0, got ${m.vAvg}`);
  assert.ok(Math.abs(m.vPp - 1.2) < 0.02, `vPp expected ~1.2, got ${m.vPp}`);
  assert.ok(m.freqHz !== null && Math.abs(m.freqHz - 100) < 1.0, `freqHz expected ~100, got ${m.freqHz}`);
  assert.ok(Math.abs(computeAcCenteredValue(15.6, m.vAvg) - 0.6) < 0.02);

  // Plot with yShift = m.vAvg (AC coupling) and maxAbs = 1V (500mV/div * 2 divs)
  const ys: number[] = [];
  const path: Path2DLike = {
    moveTo(_x, y) { ys.push(y); },
    lineTo(_x, y) { ys.push(y); },
  };
  traceRingWaveform(path, ring, 0, 0.1, 400, 100, 1.0, 'v', m.vAvg);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  // Centered around h/2 = 50: min y (~23px) and max y (~77px) must both remain strictly within [0, 100]
  assert.ok(yMin > 10 && yMax < 90, `AC ripple escaped canvas bounds: yMin=${yMin}, yMax=${yMax}`);
  assert.ok(Math.abs((yMin + yMax) / 2 - 50) < 2.0, `AC ripple not centered at y=50: center=${(yMin + yMax) / 2}`);
});

test('50 Hz sine wave reports ~50 Hz from 5 ms/div to 500 ms/div and never DC; slow wave falls back or shows -- Hz', () => {
  const ring = new ScopeRingBuffer(60000);
  // 5 seconds of 50 Hz 12Vrms sine at 1ms step
  for (let k = 0; k <= 5000; k++) {
    const t = k * 0.001;
    ring.push(t, 16.97 * Math.sin(2 * Math.PI * 50 * t), 0.05 * Math.sin(2 * Math.PI * 50 * t));
  }

  for (const msPerDiv of [5, 20, 50, 200, 500]) {
    const span = (msPerDiv / 1000) * 10;
    const tEnd = 5.0;
    const tStart = tEnd - span;
    const m = computeRingMetrics(ring, tStart, tEnd);
    assert.equal(m.isDc, false, `${msPerDiv}ms/div falsely marked DC`);
    assert.ok(m.freqHz !== null && Math.abs(m.freqHz - 50) < 1.5, `${msPerDiv}ms/div expected ~50Hz, got ${m.freqHz}`);
  }

  // Narrow window (2ms/div => 20ms => ~1 cycle => < 2 rising edges in window) uses raw ring tail fallback
  const narrow = computeRingMetrics(ring, 4.985, 5.0);
  assert.equal(narrow.isDc, false);
  assert.ok(narrow.freqHz !== null && Math.abs(narrow.freqHz - 50) < 1.5, `narrow window fallback expected ~50Hz, got ${narrow.freqHz}`);

  // Single half-cycle sine anywhere: varying signal -> freqHz=null, isDc=false -> "-- Hz"
  const halfCycle = new ScopeRingBuffer(200);
  for (let k = 0; k <= 50; k++) {
    const t = k * 0.0002;
    halfCycle.push(t, 10 * Math.sin(Math.PI * (k / 50)), 0.01);
  }
  const hm = computeRingMetrics(halfCycle, 0, 0.01);
  assert.equal(hm.isDc, false);
  assert.equal(hm.freqHz, null);
  assert.equal(formatScopeFreq(hm.freqHz, hm.isDc), '-- Hz');

  // Flat DC signal -> isDc=true -> "DC"
  const dcRing = new ScopeRingBuffer(100);
  for (let k = 0; k <= 40; k++) {
    dcRing.push(k * 0.001, 15.0 + 0.001 * Math.sin(k), 0.015);
  }
  const dm = computeRingMetrics(dcRing, 0, 0.04);
  assert.equal(dm.isDc, true);
  assert.equal(dm.freqHz, null);
  assert.equal(formatScopeFreq(dm.freqHz, dm.isDc), 'DC');
});
