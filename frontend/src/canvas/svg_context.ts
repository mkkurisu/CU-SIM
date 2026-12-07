type Mat = [number, number, number, number, number, number];

interface CtxState {
  mat: Mat;
  strokeStyle: string;
  fillStyle: string;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  globalAlpha: number;
  lineDash: number[];
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  shadowColor: string;
  shadowBlur: number;
}

type PathOp =
  | { kind: 'M'; x: number; y: number }
  | { kind: 'L'; x: number; y: number }
  | { kind: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { kind: 'A'; cx: number; cy: number; r: number; sx: number; sy: number; ex: number; ey: number; large: number; sweep: number; full: boolean }
  | { kind: 'Z' };

export class SvgRecordingContext {
  private els: string[] = [];
  private stack: CtxState[] = [];
  private st: CtxState = {
    mat: [1, 0, 0, 1, 0, 0],
    strokeStyle: '#000000',
    fillStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    lineDash: [],
    font: '12px "Segoe UI", sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
  };
  private ops: PathOp[] = [];

  constructor(private width: number, private height: number) {}

  get strokeStyle(): string { return this.st.strokeStyle; }
  set strokeStyle(v: string | CanvasGradient | CanvasPattern) { if (typeof v === 'string') this.st.strokeStyle = v; }
  get fillStyle(): string { return this.st.fillStyle; }
  set fillStyle(v: string | CanvasGradient | CanvasPattern) { if (typeof v === 'string') this.st.fillStyle = v; }
  get lineWidth(): number { return this.st.lineWidth; }
  set lineWidth(v: number) { this.st.lineWidth = v; }
  get lineCap(): CanvasLineCap { return this.st.lineCap; }
  set lineCap(v: CanvasLineCap) { this.st.lineCap = v; }
  get lineJoin(): CanvasLineJoin { return this.st.lineJoin; }
  set lineJoin(v: CanvasLineJoin) { this.st.lineJoin = v; }
  get globalAlpha(): number { return this.st.globalAlpha; }
  set globalAlpha(v: number) { this.st.globalAlpha = v; }
  get font(): string { return this.st.font; }
  set font(v: string) { this.st.font = v; }
  get textAlign(): CanvasTextAlign { return this.st.textAlign; }
  set textAlign(v: CanvasTextAlign) { this.st.textAlign = v; }
  get textBaseline(): CanvasTextBaseline { return this.st.textBaseline; }
  set textBaseline(v: CanvasTextBaseline) { this.st.textBaseline = v; }
  get shadowColor(): string { return this.st.shadowColor; }
  set shadowColor(v: string) { this.st.shadowColor = v; }
  get shadowBlur(): number { return this.st.shadowBlur; }
  set shadowBlur(v: number) { this.st.shadowBlur = v; }

  save(): void {
    this.stack.push({ ...this.st, mat: [...this.st.mat] as Mat, lineDash: [...this.st.lineDash] });
  }

  restore(): void {
    const prev = this.stack.pop();
    if (prev) this.st = prev;
  }

  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.st.mat = [a, b, c, d, e, f];
  }

  translate(x: number, y: number): void {
    const [a, b, c, d, e, f] = this.st.mat;
    this.st.mat = [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
  }

  scale(sx: number, sy: number): void {
    const [a, b, c, d, e, f] = this.st.mat;
    this.st.mat = [a * sx, b * sx, c * sy, d * sy, e, f];
  }

  rotate(rad: number): void {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const [a, b, c, d, e, f] = this.st.mat;
    this.st.mat = [a * cos + c * sin, b * cos + d * sin, -a * sin + c * cos, -b * sin + d * cos, e, f];
  }

  setLineDash(segments: number[]): void { this.st.lineDash = [...segments]; }
  clearRect(_x: number, _y: number, _w: number, _h: number): void {}

  measureText(text: string): TextMetrics {
    const { size } = parseFont(this.st.font);
    return { width: text.length * size * 0.58 } as TextMetrics;
  }

  beginPath(): void { this.ops = []; }

  moveTo(x: number, y: number): void {
    const p = this.pt(x, y);
    this.ops.push({ kind: 'M', x: p.x, y: p.y });
  }

  lineTo(x: number, y: number): void {
    const p = this.pt(x, y);
    this.ops.push({ kind: 'L', x: p.x, y: p.y });
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {
    const p1 = this.pt(cp1x, cp1y);
    const p2 = this.pt(cp2x, cp2y);
    const p = this.pt(x, y);
    this.ops.push({ kind: 'C', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: p.x, y: p.y });
  }

  arc(x: number, y: number, r: number, startAngle: number, endAngle: number, ccw = false): void {
    const c = this.pt(x, y);
    const s = Math.hypot(this.st.mat[0], this.st.mat[1]);
    const sr = Math.max(0.01, r * s);
    let diff = endAngle - startAngle;
    if (ccw) {
      while (diff >= 0) diff -= Math.PI * 2;
    } else {
      while (diff <= 0) diff += Math.PI * 2;
    }
    const full = Math.abs(diff) >= Math.PI * 2 - 1e-4;
    const sp = this.pt(x + r * Math.cos(startAngle), y + r * Math.sin(startAngle));
    const ep = this.pt(x + r * Math.cos(endAngle), y + r * Math.sin(endAngle));
    const det = this.st.mat[0] * this.st.mat[3] - this.st.mat[1] * this.st.mat[2];
    const sweepFlag = (ccw ? 0 : 1) ^ (det < 0 ? 1 : 0);
    this.ops.push({
      kind: 'A', cx: c.x, cy: c.y, r: sr, sx: sp.x, sy: sp.y, ex: ep.x, ey: ep.y,
      large: Math.abs(diff) > Math.PI ? 1 : 0, sweep: sweepFlag, full,
    });
  }

  closePath(): void { this.ops.push({ kind: 'Z' }); }

  fillRect(x: number, y: number, w: number, h: number): void { this.emitRect(x, y, w, h, true); }
  strokeRect(x: number, y: number, w: number, h: number): void { this.emitRect(x, y, w, h, false); }

  stroke(): void { this.emitPath(false); }
  fill(): void { this.emitPath(true); }

  fillText(text: string, x: number, y: number): void {
    const str = String(text ?? '');
    if (!str.length) return;
    const { weight, size, family } = parseFont(this.st.font);
    const sScale = Math.hypot(this.st.mat[0], this.st.mat[1]);
    const fs = size * sScale;
    const baseOff =
      this.st.textBaseline === 'middle'
        ? 0.35 * size
        : this.st.textBaseline === 'top' || this.st.textBaseline === 'hanging'
        ? 0.82 * size
        : this.st.textBaseline === 'bottom' || this.st.textBaseline === 'ideographic'
        ? -0.15 * size
        : 0;
    const p = this.pt(x, y + baseOff);
    const rotDeg = (Math.atan2(this.st.mat[1], this.st.mat[0]) * 180) / Math.PI;
    const anchor =
      this.st.textAlign === 'center'
        ? 'middle'
        : this.st.textAlign === 'right' || this.st.textAlign === 'end'
        ? 'end'
        : 'start';
    const { color, opacity } = parseCssColor(this.st.fillStyle, this.st.globalAlpha);
    const tf = Math.abs(rotDeg) > 0.05 ? ` transform="rotate(${fmt(rotDeg)} ${fmt(p.x)} ${fmt(p.y)})"` : '';
    const op = opacity < 0.999 ? ` fill-opacity="${fmt(opacity)}"` : '';
    this.els.push(
      `<text x="${fmt(p.x)}" y="${fmt(p.y)}" fill="${color}"${op} stroke="none" font-family="${escXml(family)}" font-size="${fmt(fs)}" font-weight="${weight}" text-anchor="${anchor}" xml:space="preserve"${tf}>${escXml(str)}</text>`
    );
  }

  strokeText(text: string, x: number, y: number): void {
    this.fillText(text, x, y);
  }

  toSvgString(): string {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(this.width)}" height="${Math.round(this.height)}" viewBox="0 0 ${fmt(this.width)} ${fmt(this.height)}">\n${this.els.join('\n')}\n</svg>\n`;
  }

  private pt(x: number, y: number): { x: number; y: number } {
    const [a, b, c, d, e, f] = this.st.mat;
    return { x: a * x + c * y + e, y: b * x + d * y + f };
  }

  private emitRect(x: number, y: number, w: number, h: number, filled: boolean): void {
    const p1 = this.pt(x, y);
    const p2 = this.pt(x + w, y);
    const p3 = this.pt(x + w, y + h);
    const p4 = this.pt(x, y + h);
    const style = this.paintAttrs(filled);
    if (Math.abs(this.st.mat[1]) < 1e-4 && Math.abs(this.st.mat[2]) < 1e-4) {
      const rx = Math.min(p1.x, p3.x);
      const ry = Math.min(p1.y, p3.y);
      this.els.push(`<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(Math.abs(p3.x - p1.x))}" height="${fmt(Math.abs(p3.y - p1.y))}" ${style}/>`);
      return;
    }
    this.els.push(`<path d="M ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)} L ${fmt(p3.x)} ${fmt(p3.y)} L ${fmt(p4.x)} ${fmt(p4.y)} Z" ${style}/>`);
  }

  private emitPath(filled: boolean): void {
    if (this.ops.length === 0) return;
    const style = this.paintAttrs(filled);
    if (this.ops.length === 1 && this.ops[0].kind === 'A' && this.ops[0].full) {
      const o = this.ops[0];
      this.els.push(`<circle cx="${fmt(o.cx)}" cy="${fmt(o.cy)}" r="${fmt(o.r)}" ${style}/>`);
      return;
    }
    if (!filled && this.ops.length === 2 && this.ops[0].kind === 'M' && this.ops[1].kind === 'L') {
      const a = this.ops[0];
      const b = this.ops[1];
      this.els.push(`<line x1="${fmt(a.x)}" y1="${fmt(a.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}" ${style}/>`);
      return;
    }
    const d = this.buildPathData();
    if (d) this.els.push(`<path d="${d}" ${style}/>`);
  }

  private buildPathData(): string {
    const segs: string[] = [];
    for (const op of this.ops) {
      if (op.kind === 'M') segs.push(`M ${fmt(op.x)} ${fmt(op.y)}`);
      else if (op.kind === 'L') segs.push(`L ${fmt(op.x)} ${fmt(op.y)}`);
      else if (op.kind === 'C') segs.push(`C ${fmt(op.x1)} ${fmt(op.y1)} ${fmt(op.x2)} ${fmt(op.y2)} ${fmt(op.x)} ${fmt(op.y)}`);
      else if (op.kind === 'Z') segs.push('Z');
      else if (op.full) {
        const mx = 2 * op.cx - op.sx;
        const my = 2 * op.cy - op.sy;
        segs.push(`M ${fmt(op.sx)} ${fmt(op.sy)} A ${fmt(op.r)} ${fmt(op.r)} 0 1 ${op.sweep} ${fmt(mx)} ${fmt(my)} A ${fmt(op.r)} ${fmt(op.r)} 0 1 ${op.sweep} ${fmt(op.sx)} ${fmt(op.sy)}`);
      } else {
        const cmd = segs.length === 0 ? `M ${fmt(op.sx)} ${fmt(op.sy)} ` : `L ${fmt(op.sx)} ${fmt(op.sy)} `;
        segs.push(`${cmd}A ${fmt(op.r)} ${fmt(op.r)} 0 ${op.large} ${op.sweep} ${fmt(op.ex)} ${fmt(op.ey)}`);
      }
    }
    return segs.join(' ');
  }

  private paintAttrs(filled: boolean): string {
    if (filled) {
      const { color, opacity } = parseCssColor(this.st.fillStyle, this.st.globalAlpha);
      const op = opacity < 0.999 ? ` fill-opacity="${fmt(opacity)}"` : '';
      return `fill="${color}"${op} stroke="none"`;
    }
    const { color, opacity } = parseCssColor(this.st.strokeStyle, this.st.globalAlpha);
    const sScale = Math.hypot(this.st.mat[0], this.st.mat[1]);
    const sw = Math.max(0.4, this.st.lineWidth * sScale);
    const op = opacity < 0.999 ? ` stroke-opacity="${fmt(opacity)}"` : '';
    const dash = this.st.lineDash.length > 0 ? ` stroke-dasharray="${this.st.lineDash.map((v) => fmt(v * sScale)).join(' ')}"` : '';
    const cap = this.st.lineCap !== 'butt' ? ` stroke-linecap="${this.st.lineCap}"` : '';
    const join = this.st.lineJoin !== 'miter' ? ` stroke-linejoin="${this.st.lineJoin}"` : '';
    return `fill="none" stroke="${color}"${op} stroke-width="${fmt(sw)}"${cap}${join}${dash}`;
  }
}

function fmt(n: number): string { return String(Math.round(n * 100) / 100); }

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseFont(font: string): { weight: string; size: number; family: string } {
  const m = /(?:(bold|normal|[1-9]00)\s+)?([\d.]+)px\s+(.+)/i.exec(font.trim());
  if (!m) return { weight: '600', size: 12, family: "'Segoe UI', Arial, sans-serif" };
  const fam = m[3]
    .split(',')
    .map((part) => {
      const t = part.trim().replace(/^["']|["']$/g, '');
      return /\s/.test(t) ? `'${t}'` : t;
    })
    .join(', ');
  return { weight: m[1] || 'normal', size: parseFloat(m[2]) || 12, family: fam };
}

function parseCssColor(raw: string, alphaMult: number): { color: string; opacity: number } {
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(raw.trim());
  if (m) {
    const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    return { color: `rgb(${Math.round(+m[1])},${Math.round(+m[2])},${Math.round(+m[3])})`, opacity: Math.min(1, Math.max(0, a * alphaMult)) };
  }
  return { color: raw || '#000000', opacity: Math.min(1, Math.max(0, alphaMult)) };
}
