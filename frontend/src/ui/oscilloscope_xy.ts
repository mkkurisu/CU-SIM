import {
  DEFAULT_SCOPE_INFO,
  type ScopeCanvasTagHit,
  type ScopeSegment,
} from '../types/scope';
import { formatScopeAmp, formatScopeVolt } from './oscilloscope_format';
import { type ResolvedViewport } from './oscilloscope_viewport';

export function drawScopeXYWaveform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seg: ScopeSegment,
  vp: ResolvedViewport,
  drawTag: (
    ctx: CanvasRenderingContext2D, hits: ScopeCanvasTagHit[], text: string,
    x: number, y: number, color: string, align: CanvasTextAlign, edge: 'top' | 'bottom', tooltip: string
  ) => void
): ScopeCanvasTagHit[] {
  // Draw 4-quadrant axes centered at (0, 0)
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.restore();

  const traces = seg.traces ?? [];
  if (traces.length === 0 || vp.tFirst === null || vp.tLatest === null) return [];

  const isTracesXY = seg.plotMode === 'xy_traces' && traces.length >= 2;
  const tr0 = traces[0];
  const tr1 = isTracesXY ? traces[1] : null;
  const i0 = tr0.ring.lowerBound(vp.viewStart);
  const i1 = tr0.ring.upperBound(vp.viewEnd);
  const raw = i1 >= i0 ? tr0.ring.extractSlice(i0, i1, 3000) : [];
  if (raw.length === 0) return [];

  const pts: Array<{ x: number; y: number }> = [];
  let maxX = isTracesXY ? 0.05 : 0.5;
  let maxY = isTracesXY ? 0.05 : 1e-4;

  for (const s of raw) {
    const xv = s.v;
    let yv = s.i;
    if (isTracesXY && tr1) {
      const match = tr1.ring.sampleAtTime(s.t);
      if (!match) continue;
      yv = match.v;
    }
    pts.push({ x: xv, y: yv });
    if (Math.abs(xv) > maxX) maxX = Math.abs(xv);
    if (Math.abs(yv) > maxY) maxY = Math.abs(yv);
  }
  if (pts.length === 0) return [];

  const scaleMode = seg.scaleMode ?? 'auto';
  let scaleX = maxX * 1.18;
  let scaleY = maxY * 1.18;
  if (scaleMode === 'max') {
    seg.peakMaxV = Math.max(seg.peakMaxV ?? 0, maxX);
    if (isTracesXY) {
      seg.peakMaxP = Math.max(seg.peakMaxP ?? 0, maxY);
      scaleY = Math.max(0.05, seg.peakMaxP) * 1.18;
    } else {
      seg.peakMaxI = Math.max(seg.peakMaxI ?? 0, maxY);
      scaleY = Math.max(1e-4, seg.peakMaxI) * 1.18;
    }
    scaleX = Math.max(0.05, seg.peakMaxV) * 1.18;
  } else if (scaleMode === 'manual') {
    scaleX = Math.max(0.01, seg.manualMaxV ?? 12);
    scaleY = isTracesXY ? Math.max(0.01, seg.manualMaxV ?? 12) : Math.max(1e-5, seg.manualMaxI ?? 0.05);
  }

  const halfW = w / 2 - 10;
  const halfH = h / 2 - 10;
  const toPx = (v: number) => w / 2 + (v / scaleX) * halfW;
  const toPy = (v: number) => h / 2 - (v / scaleY) * halfH;

  // Draw phosphor-glow X-Y curve
  const curveCol = isTracesXY ? '#22d3ee' : tr0.vColor || '#38bdf8';
  ctx.save();
  ctx.strokeStyle = curveCol;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, idx) => {
    const px = toPx(p.x);
    const py = toPy(p.y);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Bright operating point (Q-point) marker at latest sample
  const qPt = pts[pts.length - 1];
  const qx = toPx(qPt.x);
  const qy = toPy(qPt.y);
  ctx.shadowColor = '#facc15';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(qx, qy, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  const tagHits: ScopeCanvasTagHit[] = [];
  const info = seg.info ?? DEFAULT_SCOPE_INFO;
  const fmtX = (v: number) => formatScopeVolt(v);
  const fmtY = (v: number) => (isTracesXY ? formatScopeVolt(v) : formatScopeAmp(v));
  const xLabel = isTracesXY ? tr0.label : 'V';
  const yLabel = isTracesXY && tr1 ? tr1.label : 'I';

  if (info.scaleTags) {
    drawTag(ctx, tagHits, `X(${xLabel}) ±${fmtX(scaleX)}`, w - 6, h - 6, curveCol, 'right', 'bottom', 'X ekseni ±tam ölçek');
    drawTag(ctx, tagHits, `Y(${yLabel}) ±${fmtY(scaleY)}`, 6, 12, tr0.iColor, 'left', 'top', 'Y ekseni ±tam ölçek');
  }
  drawTag(
    ctx, tagHits,
    `Q(${fmtX(qPt.x)}, ${fmtY(qPt.y)})`,
    w - 6, 12, '#fde047', 'right', 'top', 'Anlık çalışma noktası (Q-noktası)'
  );
  return tagHits;
}
