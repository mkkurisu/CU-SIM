import type { Project, TickSnapshot } from '../types/circuit';
import type { CanvasState } from './state';
import type { LeadSegment } from './wire_geometry';

export function isVoltageColoringActive(state: CanvasState): boolean {
  const st = state.latestTick.status;
  return (
    state.project.meta.module === 'electronics' &&
    state.settings.voltageColoring !== false &&
    (st === 'running' || st === 'paused')
  );
}

export function computeCircuitVoltageRef(project: Project, snap: TickSnapshot): number {
  let maxSource = 0;
  for (const c of project.components) {
    const p = c.props || {};
    if (c.type === 'dc_source') {
      const v = typeof p.voltage === 'number' && Number.isFinite(p.voltage) ? Math.abs(p.voltage) : 5;
      if (v > maxSource) maxSource = v;
    } else if (c.type === 'ac_source') {
      const vr = typeof p.voltageRms === 'number' && Number.isFinite(p.voltageRms) ? Math.abs(p.voltageRms) : 12;
      const pk = vr * Math.SQRT2;
      if (pk > maxSource) maxSource = pk;
    } else if (c.type === 'pwm_source') {
      const vh = typeof p.vHigh === 'number' && Number.isFinite(p.vHigh) ? Math.abs(p.vHigh) : 5;
      const vl = typeof p.vLow === 'number' && Number.isFinite(p.vLow) ? Math.abs(p.vLow) : 0;
      if (Math.max(vh, vl) > maxSource) maxSource = Math.max(vh, vl);
    }
  }
  let maxLive = 0;
  if (snap.wireVoltages) {
    for (const v of Object.values(snap.wireVoltages)) {
      if (Math.abs(v) > maxLive) maxLive = Math.abs(v);
    }
  }
  if (snap.pinVoltages) {
    for (const arr of Object.values(snap.pinVoltages)) {
      for (const v of arr) {
        if (Math.abs(v) > maxLive) maxLive = Math.abs(v);
      }
    }
  }
  const ref = Math.max(maxSource, maxLive);
  return ref > 0.2 ? Math.max(1.0, ref) : 5.0;
}

export function voltageToColor(v: number, vRef: number): string {
  if (!Number.isFinite(v) || Math.abs(v) < 1e-4) return '#94a3b8';
  const t = Math.min(1, Math.pow(Math.abs(v) / Math.max(0.5, vRef), 0.72));
  const target: [number, number, number] = v > 0 ? [34, 197, 94] : [239, 68, 68];
  const r = Math.round(148 + (target[0] - 148) * t);
  const g = Math.round(163 + (target[1] - 163) * t);
  const b = Math.round(184 + (target[2] - 184) * t);
  return `rgb(${r},${g},${b})`;
}

export function resolveElectronicWireColor(
  wireId: string,
  state: CanvasState,
  vRef: number,
  idleCol: string
): string {
  const netType = state.latestTick.wireTypes?.[wireId] || 'NONE';
  if (netType === 'SHORT') return '#ef4444';
  if (!isVoltageColoringActive(state)) {
    return netType === 'GND' ? '#64748b' : idleCol;
  }
  const v = state.latestTick.wireVoltages?.[wireId];
  if (typeof v === 'number' && Number.isFinite(v)) {
    return voltageToColor(v, vRef);
  }
  return netType === 'GND' ? '#94a3b8' : idleCol;
}

export function drawColoredElectronicLeads(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  leads: LeadSegment[],
  vRef: number,
  showSelection: boolean
): void {
  if (!isVoltageColoringActive(state) || !state.latestTick.pinVoltages) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2;
  for (const leg of leads) {
    if (showSelection && state.selectedComponentIds.has(leg.compId)) continue;
    const v = state.latestTick.pinVoltages[leg.compId]?.[leg.pinIdx];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    ctx.strokeStyle = voltageToColor(v, vRef);
    ctx.beginPath();
    ctx.moveTo(leg.x1, leg.y1);
    ctx.lineTo(leg.x2, leg.y2);
    ctx.stroke();
  }
  ctx.restore();
}
