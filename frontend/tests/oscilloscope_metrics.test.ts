import assert from 'node:assert/strict';
import test from 'node:test';
import type { ScopeSample } from '../src/types/scope.ts';
import { RING_CAPACITY, ScopeRingBuffer } from '../src/ui/oscilloscope_ring.ts';
import {
  formatScopeAmp,
  formatScopeDuty,
  formatScopePhase,
  formatScopePower,
  formatScopeVolt,
} from '../src/ui/oscilloscope_format.ts';
import { computeScopeMetrics } from '../src/ui/oscilloscope_metrics.ts';

test('negative zero formatting cleanup across all units', () => {
  assert.equal(formatScopeVolt(-1e-15), '0.00V');
  assert.equal(formatScopeVolt(-0.00004), '0.0mV');
  assert.equal(formatScopeAmp(-1e-15), '0.000A');
  assert.equal(formatScopeAmp(-4e-8), '0.0µA');
  assert.equal(formatScopePower(-1e-15), '0.00W');
  assert.equal(formatScopePower(-4e-8), '0.0µW');
  assert.equal(formatScopePhase(-0.01), '0.0°');
});

test('Vavg, Pavg and Duty Cycle for 50Hz sine, half-wave rectifier and PWM', () => {
  const sine: ScopeSample[] = [];
  for (let k = 0; k <= 500; k++) {
    const t = k * 0.0001;
    const v = 10 * Math.sin(2 * Math.PI * 50 * t);
    sine.push({ t, v, i: v / 100 });
  }
  const mSine = computeScopeMetrics(sine);
  assert.ok(Math.abs(mSine.vAvg) < 0.02, `expected sine Vavg ~0, got ${mSine.vAvg}`);
  assert.ok(Math.abs(mSine.pAvg - 0.5) < 0.02, `expected sine Pavg ~0.5W, got ${mSine.pAvg}`);
  assert.ok(mSine.dutyCyclePct !== null && Math.abs(mSine.dutyCyclePct - 50) < 0.5);

  const halfWave: ScopeSample[] = [];
  for (let k = 0; k <= 500; k++) {
    const t = k * 0.0001;
    const v = Math.max(0, 10 * Math.sin(2 * Math.PI * 50 * t));
    halfWave.push({ t, v, i: v / 1000 });
  }
  const mHalf = computeScopeMetrics(halfWave);
  const expectedHalfAvg = 10 / Math.PI;
  assert.ok(Math.abs(mHalf.vAvg - expectedHalfAvg) < 0.05, `expected ~${expectedHalfAvg.toFixed(3)}, got ${mHalf.vAvg}`);

  const makePwm = (dutyFrac: number): ScopeSample[] => {
    const out: ScopeSample[] = [];
    const period = 0.01;
    for (let k = 0; k <= 400; k++) {
      const t = k * 0.0001;
      const ph = (t % period) / period;
      const v = ph < dutyFrac ? 10 : 0;
      out.push({ t, v, i: v / 1000 });
    }
    return out;
  };
  const m25 = computeScopeMetrics(makePwm(0.25));
  assert.ok(Math.abs(m25.vAvg - 2.5) < 0.15, `expected 25% PWM Vavg ~2.5V, got ${m25.vAvg}`);
  assert.ok(m25.dutyCyclePct !== null && Math.abs(m25.dutyCyclePct - 25) < 1.2, `got duty ${m25.dutyCyclePct}`);

  const m75 = computeScopeMetrics(makePwm(0.75));
  assert.ok(Math.abs(m75.vAvg - 7.5) < 0.15, `expected 75% PWM Vavg ~7.5V, got ${m75.vAvg}`);
  assert.ok(m75.dutyCyclePct !== null && Math.abs(m75.dutyCyclePct - 75) < 1.2, `got duty ${m75.dutyCyclePct}`);
  assert.equal(formatScopeDuty(null), '—');
});

test('Phase angle measurement for resistive, inductive (+), and capacitive (-) loads', () => {
  const gen = (phaseShiftDeg: number): ScopeSample[] => {
    const rad = (phaseShiftDeg * Math.PI) / 180;
    const out: ScopeSample[] = [];
    for (let k = 0; k <= 500; k++) {
      const t = k * 0.0001;
      const w = 2 * Math.PI * 50 * t;
      out.push({ t, v: 12 * Math.sin(w), i: 0.1 * Math.sin(w - rad) });
    }
    return out;
  };

  const mRes = computeScopeMetrics(gen(0));
  assert.ok(mRes.phaseDeg !== null && Math.abs(mRes.phaseDeg) < 0.1);
  assert.equal(formatScopePhase(mRes.phaseDeg), '0.0°');

  const mInd = computeScopeMetrics(gen(72.3));
  assert.ok(mInd.phaseDeg !== null && Math.abs(mInd.phaseDeg - 72.3) < 0.3, `got ${mInd.phaseDeg}`);
  assert.ok(formatScopePhase(mInd.phaseDeg).startsWith('+72.'));

  const mCap = computeScopeMetrics(gen(-45.0));
  assert.ok(mCap.phaseDeg !== null && Math.abs(mCap.phaseDeg + 45.0) < 0.3, `got ${mCap.phaseDeg}`);
  assert.ok(formatScopePhase(mCap.phaseDeg).startsWith('-45.'));

  const dc: ScopeSample[] = [
    { t: 0.00, v: 5, i: 0.01 },
    { t: 0.01, v: 5, i: 0.01 },
    { t: 0.02, v: 5, i: 0.01 },
  ];
  const mDc = computeScopeMetrics(dc);
  assert.equal(mDc.freqHz, null);
  assert.equal(mDc.dutyCyclePct, null);
  assert.equal(mDc.phaseDeg, null);
});

test('large kV/MV, kW/MW, kA unit scaling and 65536-sample ring buffer stats', () => {
  assert.equal(formatScopeVolt(6666666.67), '6.67MV');
  assert.equal(formatScopeVolt(1250), '1.25kV');
  assert.equal(formatScopeVolt(-1250), '-1.25kV');
  assert.equal(formatScopePower(2500), '2.50kW');
  assert.equal(formatScopePower(1500000), '1.50MW');
  assert.equal(formatScopeAmp(1500), '1.50kA');

  assert.equal(RING_CAPACITY, 65536);
  const ring = new ScopeRingBuffer(1000);
  // Feed 1500 samples (-5V and +15V alternating) to test circular wraparound and exact stats.
  for (let k = 0; k < 1500; k++) {
    const v = k % 2 === 0 ? -5 : 15;
    const i = k % 2 === 0 ? -0.01 : 0.03;
    ring.push(k * 0.001, v, i);
  }
  assert.equal(ring.length, 1000);
  assert.ok(Math.abs((ring.firstT() ?? -1) - 0.5) < 1e-9);
  assert.ok(Math.abs((ring.lastT() ?? -1) - 1.499) < 1e-9);
  const st = ring.computeWindowStats(0, ring.length - 1);
  assert.ok(st !== null);
  assert.equal(st.vMin, -5);
  assert.equal(st.vMax, 15);
  assert.ok(Math.abs(st.vAvg - 5) < 1e-9);
  assert.equal(st.iMin, -0.01);
  assert.equal(st.iMax, 0.03);
  assert.equal(st.count, 1000);
});
