import type { Rect } from '../types/circuit';
import type { CanvasState } from './state';
import type { Viewport } from './viewport';
import {
  computeCircuitVoltageRef,
  drawColoredElectronicLeads,
  isVoltageColoringActive,
  resolveElectronicWireColor,
  voltageToColor,
} from './voltage_color';
import { constrainOrthogonal, findJunctionDots, findLeadTJunctionDots, type JunctionDot } from './wire_geometry';
import { computeWireJumps, getComponentLeadSegments, traceWireWithJumps } from './wire_jumps';

const NET_COLORS: Record<string, string> = {
  SHORT: '#ef4444',
  L1: '#A0522D',
  L2: '#2C2F36',
  L3: '#9E9E9E',
  N: '#2196F3',
  PE: '#FFD600',
  GND: '#64748b',
  VPOS: '#22c55e',
  VNEG: '#f97316',
  VAC: '#38bdf8',
  NONE: '#cbd5e1',
};

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  width: number,
  height: number,
  isLight: boolean
): void {
  const step = viewport.gridSize;
  const topLeft = viewport.screenToWorld(0, 0);
  const botRight = viewport.screenToWorld(width, height);
  const startX = Math.floor(topLeft.x / step) * step;
  const endX = Math.ceil(botRight.x / step) * step;
  const startY = Math.floor(topLeft.y / step) * step;
  const endY = Math.ceil(botRight.y / step) * step;

  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1 / viewport.zoom;
  ctx.beginPath();
  for (let x = startX; x <= endX; x += step) {
    ctx.moveTo(x, startY);
    ctx.lineTo(x, endY);
  }
  for (let y = startY; y <= endY; y += step) {
    ctx.moveTo(startX, y);
    ctx.lineTo(endX, y);
  }
  ctx.stroke();

  ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.25)' : 'rgba(56, 189, 248, 0.22)';
  ctx.beginPath();
  ctx.moveTo(startX, 0);
  ctx.lineTo(endX, 0);
  ctx.moveTo(0, startY);
  ctx.lineTo(0, endY);
  ctx.stroke();
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: Viewport,
  state: CanvasState,
  isLight: boolean
): void {
  const zoomPct = Math.round(viewport.zoom * 100);
  const snap = viewport.snapPoint(state.mouseWorld.x, state.mouseWorld.y);
  const baseTool =
    state.tool === 'wire'
      ? 'KABLO'
      : state.tool === 'text'
      ? 'METİN'
      : 'SEÇİM';
  const modeLabel = state.latestTick.status === 'running' ? `${baseTool} (CANLI)` : baseTool;
  const text = `${modeLabel} | ${state.symbolStandard} | Zoom: ${zoomPct}% | X: ${snap.x} Y: ${snap.y}`;

  ctx.save();
  ctx.font = '12px Consolas, monospace';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(15, 23, 42, 0.84)';
  ctx.fillRect(width - w - 12, height - 32, w, 22);
  ctx.fillStyle = isLight ? '#334155' : '#94a3b8';
  ctx.fillText(text, width - w - 4, height - 17);
  ctx.restore();
}

export function drawMarqueeRect(
  ctx: CanvasRenderingContext2D,
  r: Rect | null,
  zoom: number
): void {
  if (!r) return;
  ctx.save();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);
  const x = Math.min(r.x1, r.x2);
  const y = Math.min(r.y1, r.y2);
  const w = Math.abs(r.x2 - r.x1);
  const h = Math.abs(r.y2 - r.y1);
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function strokeSeg(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function drawWires(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  isLight: boolean,
  showSelection: boolean
): JunctionDot[] {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const idleCol = isLight ? '#475569' : NET_COLORS.NONE;
  const getPinPos = (c: CanvasState['project']['components'][number], p: CanvasState['project']['components'][number]['pins'][number]) =>
    state.getPinWorldPos(c, p);
  const pinPoints = state.project.components.flatMap((c) => c.pins.map((p) => getPinPos(c, p)));
  const leads = getComponentLeadSegments(state.project.components);
  const baseDots = findJunctionDots(state.project.wires, pinPoints);
  const leadDots = findLeadTJunctionDots(state.project.wires, state.project.components, getPinPos, leads);
  const junctionKeys = new Set([
    ...baseDots.map((d) => `${Math.round(d.x)},${Math.round(d.y)}`),
    ...leadDots.map((d) => `${Math.round(d.x)},${Math.round(d.y)}`),
  ]);
  const { jumps, sameNodeDots } = computeWireJumps(
    state.project.wires,
    leads,
    junctionKeys,
    state.latestTick.wireNodeIds,
    state.latestTick.pinNodeIds
  );

  const isElec = state.project.meta.module === 'electronics';
  const vRef = isElec ? computeCircuitVoltageRef(state.project, state.latestTick) : 5.0;

  for (const w of state.project.wires) {
    const netType = state.latestTick.wireTypes?.[w.id] || 'NONE';
    const wJumps = jumps.get(w.id);
    if (showSelection && state.selectedWireIds.has(w.id)) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 7;
      traceWireWithJumps(ctx, w, wJumps);
    }
    if (netType === 'L2' && !isLight) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4.5;
      traceWireWithJumps(ctx, w, wJumps);
    }
    const col = isElec
      ? resolveElectronicWireColor(w.id, state, vRef, idleCol)
      : netType === 'NONE'
      ? idleCol
      : NET_COLORS[netType] || idleCol;
    ctx.strokeStyle = col;
    ctx.lineWidth = netType === 'SHORT' ? 3.5 : 2.5;
    traceWireWithJumps(ctx, w, wJumps);
    if (netType === 'PE') {
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = '#00C853';
      ctx.lineWidth = 2.5;
      traceWireWithJumps(ctx, w, wJumps);
      ctx.restore();
    }
  }
  ctx.restore();
  if (isElec) {
    drawColoredElectronicLeads(ctx, state, leads, vRef, showSelection);
  }
  return [...leadDots, ...sameNodeDots];
}

function resolveDotNetType(dot: JunctionDot, state: CanvasState): string {
  if (dot.wireId) return state.latestTick.wireTypes?.[dot.wireId] || 'NONE';
  if (dot.compId != null && dot.pinIdx != null) {
    const pinNode = state.latestTick.pinNodeIds?.[dot.compId]?.[dot.pinIdx];
    if (pinNode) {
      if (state.latestTick.wireNodeIds) {
        for (const w of state.project.wires) {
          if (state.latestTick.wireNodeIds[w.id] === pinNode) {
            return state.latestTick.wireTypes?.[w.id] || 'NONE';
          }
        }
      }
      const srcMap: Record<string, string> = { src_l1: 'L1', src_l2: 'L2', src_l3: 'L3', src_n: 'N', ground_pe: 'PE', gnd: 'GND' };
      for (const c of state.project.components) {
        const tag = srcMap[c.type];
        if (tag && state.latestTick.pinNodeIds?.[c.id]?.some((n) => n === pinNode)) return tag;
      }
    }
  }
  return 'NONE';
}

export function drawJunctions(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  isLight: boolean,
  interactiveUi = true,
  extraDots: JunctionDot[] = []
): void {
  const pinPoints = state.project.components.flatMap((c) => c.pins.map((p) => state.getPinWorldPos(c, p)));
  const merged = new Map<string, JunctionDot>();
  for (const d of findJunctionDots(state.project.wires, pinPoints, !interactiveUi)) {
    merged.set(`${Math.round(d.x)},${Math.round(d.y)}`, d);
  }
  for (const d of extraDots) {
    const key = `${Math.round(d.x)},${Math.round(d.y)}`;
    if (!merged.has(key)) merged.set(key, d);
  }
  const elecColorActive = isVoltageColoringActive(state);
  const vRef = elecColorActive ? computeCircuitVoltageRef(state.project, state.latestTick) : 5.0;
  for (const dot of merged.values()) {
    const netType = resolveDotNetType(dot, state);
    let fillCol =
      netType === 'L2'
        ? isLight ? '#1e293b' : '#cbd5e1'
        : netType === 'NONE'
        ? isLight ? '#475569' : '#e2e8f0'
        : NET_COLORS[netType] || '#e2e8f0';
    if (elecColorActive && netType !== 'SHORT') {
      const v =
        dot.wireId && state.latestTick.wireVoltages
          ? state.latestTick.wireVoltages[dot.wireId]
          : dot.compId != null && dot.pinIdx != null
          ? state.latestTick.pinVoltages?.[dot.compId]?.[dot.pinIdx]
          : undefined;
      if (typeof v === 'number' && Number.isFinite(v)) fillCol = voltageToColor(v, vRef);
    }
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = isLight ? '#ffffff' : '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function drawActiveWire(
  ctx: CanvasRenderingContext2D,
  state: CanvasState,
  viewport: Viewport
): void {
  if (!state.wireStart) return;
  const snapped = viewport.snapPoint(state.mouseWorld.x, state.mouseWorld.y);
  const target = constrainOrthogonal(state.wireStart, snapped);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([6, 4]);
  strokeSeg(ctx, state.wireStart.x, state.wireStart.y, target.x, target.y, '#38bdf8', 2.5);
  ctx.restore();
}
