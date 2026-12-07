import type { Component, Point, TickSnapshot, Wire } from '../types/circuit';
import type { CanvasState } from './state';

const SPACING = 28;

export class CurrentFlowAnimator {
  private wireOffsets = new Map<string, number>();
  private compOffsets = new Map<string, number>();

  reset(): void {
    this.wireOffsets.clear();
    this.compOffsets.clear();
  }

  draw(
    ctx: CanvasRenderingContext2D,
    state: CanvasState,
    isLight: boolean,
    visualSimTime: number,
    dtFrame: number,
    wallTimeSec: number,
    accentColor: string
  ): void {
    const snap = state.latestTick;
    const isElectronics = state.project.meta.module === 'electronics';
    const frozen = snap.status !== 'running';

    if (!isElectronics) {
      const uniformOffset = (((visualSimTime * 48) % SPACING) + SPACING) % SPACING;
      this.drawUniformWires(ctx, state.project.wires, snap.activeWires, isLight, uniformOffset, accentColor);
      this.drawUniformComps(ctx, state, snap.activeCompPaths, isLight, uniformOffset, accentColor);
      return;
    }

    const simSpeed = snap.speed || 1;
    const acFreq = snap.acFrequency ?? 0;
    const flowScale = Math.min(4.0, Math.max(0.1, state.currentFlowScale ?? 1.0));

    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = isLight ? '#0f172a' : 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 0.9;

    for (const w of state.project.wires) {
      const inst = snap.wireCurrents?.[w.id] ?? 0;
      const rms = snap.wireCurrentsRms?.[w.id] ?? Math.abs(inst);
      if (rms <= 1e-7 && Math.abs(inst) <= 1e-7) continue;

      const netType = snap.wireTypes?.[w.id] || 'NONE';
      const fallbackDir = snap.activeWires?.[w.id] ?? (inst >= 0 ? 1 : -1);
      const vel = computeElectronicVelocity(inst, rms, acFreq, simSpeed, wallTimeSec, netType, fallbackDir);
      if (vel === null) continue;
      let off = this.wireOffsets.get(w.id) ?? 0;
      if (!frozen) {
        off = (((off + vel * flowScale * dtFrame) % SPACING) + SPACING) % SPACING;
        this.wireOffsets.set(w.id, off);
      }
      drawWireDots(ctx, w, off, 3.2);
    }

    const paths = snap.activeCompPaths;
    if (paths) {
      const compMap = new Map(state.project.components.map((c) => [c.id, c]));
      for (const [compId, seq] of Object.entries(paths)) {
        const comp = compMap.get(compId);
        if (!comp || !seq || seq.length < 2) continue;
        const inst = snap.componentCurrents?.[compId] ?? 0;
        const rms = snap.compCurrentsRms?.[compId] ?? Math.abs(inst);
        if (comp.type !== 'gnd' && rms <= 1e-7 && Math.abs(inst) <= 1e-7) continue;
        const wireTypeHint = resolveCompNetType(comp, snap);
        const netHint =
          comp.type === 'dc_source' ||
          comp.type === 'dc_current_source' ||
          comp.type === 'diode' ||
          comp.type === 'zener_diode' ||
          comp.type === 'led'
            ? 'VPOS'
            : wireTypeHint;
        const vel =
          comp.type === 'gnd'
            ? 32
            : computeElectronicVelocity(inst, rms, acFreq, simSpeed, wallTimeSec, netHint, inst >= 0 ? 1 : -1);
        if (vel === null) continue;

        let off = this.compOffsets.get(compId) ?? 0;
        if (!frozen) {
          off = (((off + vel * flowScale * dtFrame) % SPACING) + SPACING) % SPACING;
          this.compOffsets.set(compId, off);
        }
        ctx.fillStyle = accentColor;
        drawCompPathDots(ctx, state, comp, seq, off);
      }
    }
    ctx.restore();
  }

  private drawUniformWires(
    ctx: CanvasRenderingContext2D,
    wires: Wire[],
    activeWires: Record<string, number> | undefined,
    isLight: boolean,
    offset: number,
    accentColor: string
  ): void {
    if (!activeWires) return;
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = isLight ? '#0f172a' : 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 0.9;
    for (const w of wires) {
      if (!activeWires[w.id]) continue;
      drawWireDots(ctx, w, offset, 3.2);
    }
    ctx.restore();
  }

  private drawUniformComps(
    ctx: CanvasRenderingContext2D,
    state: CanvasState,
    paths: TickSnapshot['activeCompPaths'],
    isLight: boolean,
    offset: number,
    accentColor: string
  ): void {
    if (!paths) return;
    const compMap = new Map(state.project.components.map((c) => [c.id, c]));
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = isLight ? '#0f172a' : 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 0.9;
    for (const [compId, seq] of Object.entries(paths)) {
      const comp = compMap.get(compId);
      if (!comp || !seq || seq.length < 2) continue;
      drawCompPathDots(ctx, state, comp, seq, offset);
    }
    ctx.restore();
  }
}

function resolveCompNetType(comp: Component, snap: TickSnapshot): string {
  if (comp.type === 'ac_source') return 'VAC';
  const pinNets = snap.pinNodeIds?.[comp.id];
  if (pinNets && snap.wireNodeIds && snap.wireTypes) {
    for (const [wireId, netId] of Object.entries(snap.wireNodeIds)) {
      if (pinNets.includes(netId) && snap.wireTypes[wireId] === 'VAC') return 'VAC';
    }
  }
  return 'VPOS';
}

function computeElectronicVelocity(
  inst: number,
  rms: number,
  acFreq: number,
  simSpeed: number,
  wallTimeSec: number,
  netType: string,
  fallbackDir: number
): number | null {
  const slowOrDc = acFreq === 0 || acFreq * simSpeed <= 4 || netType !== 'VAC';
  if (slowOrDc) {
    const dirVal = Math.abs(inst) >= 1e-7 ? inst : fallbackDir;
    if (Math.abs(inst) < 1e-7 && rms < 1e-7) return null;
    const mag = Math.max(Math.abs(inst), rms);
    if (mag < 1e-7) return null;
    const speedPx = Math.min(150, Math.max(12, 34 * Math.log10(1 + mag / 1e-4)));
    return (dirVal >= 0 ? 1 : -1) * speedPx;
  }

  const mag = Math.max(Math.abs(inst), rms);
  if (mag < 1e-7) return null;
  const speedPx = Math.min(150, Math.max(12, 34 * Math.log10(1 + mag / 1e-4)));
  const visFreq = Math.min(7, Math.max(2, 2 + 2.5 * Math.log10(Math.max(1, (acFreq * simSpeed) / 4))));
  return Math.sin(2 * Math.PI * visFreq * wallTimeSec) * speedPx;
}

function drawWireDots(ctx: CanvasRenderingContext2D, w: Wire, offset: number, radius: number): void {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const ux = dx / len;
  const uy = dy / len;
  for (let d = offset; d < len; d += SPACING) {
    ctx.beginPath();
    ctx.arc(w.x1 + ux * d, w.y1 + uy * d, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawCompPathDots(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  comp: Component,
  seq: number[],
  offset: number
): void {
  for (let i = 0; i + 1 < seq.length; i += 2) {
    const a = seq[i];
    const b = seq[i + 1];
    let pts: Point[];
    if (a === -1) {
      const pinB = comp.pins[b];
      if (!pinB) continue;
      pts = [{ x: comp.x, y: comp.y }, state.getPinWorldPos(comp, pinB)];
    } else {
      const pinA = comp.pins[a];
      const pinB = comp.pins[b];
      if (!pinA || !pinB) continue;
      const pA = state.getPinWorldPos(comp, pinA);
      const pB = state.getPinWorldPos(comp, pinB);
      const aligned = Math.abs(pA.x - pB.x) < 1 || Math.abs(pA.y - pB.y) < 1;
      pts = comp.pins.length === 2 || aligned ? [pA, pB] : [pA, { x: comp.x, y: comp.y }, pB];
    }
    drawDotsAlongPolyline(ctx, pts, offset);
  }
}

function drawDotsAlongPolyline(ctx: CanvasRenderingContext2D, pts: Point[], offset: number): void {
  let acc = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;
    const ux = dx / len;
    const uy = dy / len;
    const first = (((offset - acc) % SPACING) + SPACING) % SPACING;
    for (let d = first; d < len; d += SPACING) {
      ctx.beginPath();
      ctx.arc(p1.x + ux * d, p1.y + uy * d, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    acc += len;
  }
}
