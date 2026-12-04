import type { Component, ScopeSegment, TickSnapshot, Wire } from '../types/circuit';
import { drawScopeSegmentWaveform, escHtml, sampleComponentForScope } from './oscilloscope_draw';

const SEGMENT_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#fb7185', '#2dd4bf'];
const MAX_SAMPLES = 500;

export class OscilloscopePanel {
  private root: HTMLElement;
  private statusEl: HTMLElement;
  private bodyEl: HTMLElement;
  private segmentsEl: HTMLElement;
  private resizerEl: HTMLElement;
  private controlsEl: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private freezeBtn: HTMLButtonElement;

  private segments: ScopeSegment[];
  private selectedId: string | null = null;
  private open = false;
  private heightPx = 210;
  private nextColorIdx = 0;
  private onResize: () => void;
  private ac = new AbortController();

  constructor(
    root: HTMLElement,
    onResize: () => void,
    initialSegments: ScopeSegment[] = [],
    initialOpen = false,
    initialHeight = 210
  ) {
    this.root = root;
    this.onResize = onResize;
    this.segments = initialSegments;
    this.open = initialOpen;
    this.heightPx = initialHeight;
    this.selectedId = initialSegments[0]?.id ?? null;

    this.root.innerHTML = `
      <div class="scope-resizer" id="scope-resizer" ${this.open ? '' : 'hidden'}></div>
      <div class="scope-header">
        <div class="simbar-group">
          <button class="btn" id="scope-toggle">${this.open ? '▼ Osiloskop' : '▲ Osiloskop'}</button>
          <span class="scope-status" id="scope-status">0 Kanal</span>
        </div>
        <div class="simbar-group" id="scope-controls" ${this.open ? '' : 'hidden'}>
          <button class="btn" id="scope-zoom-in">+ Yakınlaştır</button>
          <button class="btn" id="scope-zoom-out">- Uzaklaştır</button>
          <button class="btn" id="scope-freeze">⏸ Durdur</button>
        </div>
      </div>
      <div class="scope-body" id="scope-body" ${this.open ? '' : 'hidden'} style="height:${this.open ? `${this.heightPx}px` : '0px'}">
        <div class="scope-segments" id="scope-segments"></div>
      </div>
    `;

    this.resizerEl = this.root.querySelector('#scope-resizer') as HTMLElement;
    this.statusEl = this.root.querySelector('#scope-status') as HTMLElement;
    this.bodyEl = this.root.querySelector('#scope-body') as HTMLElement;
    this.segmentsEl = this.root.querySelector('#scope-segments') as HTMLElement;
    this.controlsEl = this.root.querySelector('#scope-controls') as HTMLElement;
    this.toggleBtn = this.root.querySelector('#scope-toggle') as HTMLButtonElement;
    this.freezeBtn = this.root.querySelector('#scope-freeze') as HTMLButtonElement;

    this.bindControls();
    this.renderSegments();
    this.syncToolbar();
  }

  destroy(): void {
    this.ac.abort();
  }

  getState(): { open: boolean; heightPx: number; segments: ScopeSegment[] } {
    return { open: this.open, heightPx: this.heightPx, segments: this.segments };
  }

  addWatchComponent(comp: Component): void {
    this.addWatchTarget('component', comp.id, `${comp.label} (${comp.type})`);
  }

  addWatchWire(wire: Wire, label: string): void {
    this.addWatchTarget('wire', wire.id, label);
  }

  private addWatchTarget(targetKind: 'component' | 'wire', targetId: string, label: string): void {
    const existing = this.segments.find((s) => s.targetKind === targetKind && s.targetId === targetId);
    if (existing) {
      this.selectedId = existing.id;
    } else {
      const prefix = targetKind === 'component' ? 'seg_c_' : 'seg_w_';
      const seg: ScopeSegment = {
        id: `${prefix}${targetId}`,
        targetKind,
        targetId,
        label,
        color: SEGMENT_COLORS[this.nextColorIdx++ % SEGMENT_COLORS.length],
        msPerDiv: 20,
        frozen: false,
        samples: [],
      };
      this.segments.push(seg);
      this.selectedId = seg.id;
    }
    this.ensureOpen();
    this.renderSegments();
    this.syncToolbar();
  }

  update(components: Component[], wires: Wire[], snap: TickSnapshot): void {
    const compMap = new Map(components.map((c) => [c.id, c]));
    const wireMap = new Map(wires.map((w) => [w.id, w]));

    for (const seg of this.segments) {
      if (seg.frozen) continue;
      if (snap.status === 'idle' && snap.tick === 0) {
        seg.samples = [];
        continue;
      }
      if (snap.status !== 'running' && snap.status !== 'paused') continue;

      let v = 0;
      let cur = 0;
      if (seg.targetKind === 'wire' && wireMap.has(seg.targetId)) {
        v = snap.wireVoltages?.[seg.targetId] ?? 0;
        cur = snap.wireCurrents?.[seg.targetId] ?? 0;
      } else if (seg.targetKind === 'component') {
        const comp = compMap.get(seg.targetId);
        if (comp) {
          ({ v, cur } = sampleComponentForScope(comp, snap));
        }
      }

      const last = seg.samples[seg.samples.length - 1];
      if (!last || snap.simTime > last.t) {
        seg.samples.push({ t: snap.simTime, v, i: cur });
        if (seg.samples.length > MAX_SAMPLES) seg.samples.shift();
      }
    }

    this.syncToolbar();
    if (this.open) this.drawAllSegments();
  }

  private ensureOpen(): void {
    if (this.open) return;
    this.open = true;
    this.bodyEl.hidden = false;
    this.resizerEl.hidden = false;
    this.controlsEl.hidden = false;
    this.bodyEl.style.height = `${this.heightPx}px`;
    this.toggleBtn.textContent = '▼ Osiloskop';
    requestAnimationFrame(() => {
      this.drawAllSegments();
      this.onResize();
    });
  }

  private getSelected(): ScopeSegment | null {
    if (!this.selectedId) return null;
    return this.segments.find((s) => s.id === this.selectedId) ?? null;
  }

  private bindControls(): void {
    const sig = { signal: this.ac.signal };
    this.toggleBtn.addEventListener('click', () => {
      this.open = !this.open;
      this.bodyEl.hidden = !this.open;
      this.resizerEl.hidden = !this.open;
      this.controlsEl.hidden = !this.open;
      this.bodyEl.style.height = this.open ? `${this.heightPx}px` : '0px';
      this.toggleBtn.textContent = this.open ? '▼ Osiloskop' : '▲ Osiloskop';
      requestAnimationFrame(() => {
        this.drawAllSegments();
        this.onResize();
      });
    });

    this.root.querySelector('#scope-zoom-in')?.addEventListener('click', () => {
      const sel = this.getSelected();
      if (!sel) return;
      sel.msPerDiv = Math.max(2, Math.round(sel.msPerDiv / 2));
      this.syncToolbar();
      this.drawAllSegments();
    });
    this.root.querySelector('#scope-zoom-out')?.addEventListener('click', () => {
      const sel = this.getSelected();
      if (!sel) return;
      sel.msPerDiv = Math.min(500, sel.msPerDiv * 2);
      this.syncToolbar();
      this.drawAllSegments();
    });
    this.freezeBtn.addEventListener('click', () => {
      const sel = this.getSelected();
      if (!sel) return;
      sel.frozen = !sel.frozen;
      this.syncToolbar();
      this.drawAllSegments();
    });

    let dragging = false;
    let startY = 0;
    let startH = 0;
    this.resizerEl.addEventListener('mousedown', (e) => {
      dragging = true;
      startY = e.clientY;
      startH = this.heightPx;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      this.heightPx = Math.min(420, Math.max(120, startH + (startY - e.clientY)));
      this.bodyEl.style.height = `${this.heightPx}px`;
      this.drawAllSegments();
      this.onResize();
    }, sig);
    window.addEventListener('mouseup', () => { dragging = false; }, sig);
  }

  private syncToolbar(): void {
    const sel = this.getSelected();
    this.statusEl.textContent = sel
      ? `${this.segments.length} Kanal • Seçili: ${sel.label} (${sel.msPerDiv}ms/div)`
      : `${this.segments.length} Kanal`;
    this.freezeBtn.textContent = sel?.frozen ? '▶ Devam Et' : '⏸ Durdur';
    const hasSel = sel !== null;
    (this.root.querySelector('#scope-zoom-in') as HTMLButtonElement).disabled = !hasSel;
    (this.root.querySelector('#scope-zoom-out') as HTMLButtonElement).disabled = !hasSel;
    this.freezeBtn.disabled = !hasSel;
  }

  private renderSegments(): void {
    if (this.segments.length === 0) {
      this.segmentsEl.innerHTML =
        '<div class="scope-empty">İzlenen sinyal yok. Bir elemana veya kabloya <b>Sağ Tık → Osiloskopta İzle</b> yapın.</div>';
      return;
    }
    this.segmentsEl.innerHTML = '';
    for (const seg of this.segments) {
      const card = document.createElement('div');
      card.className = `scope-segment ${this.selectedId === seg.id ? 'selected' : ''}`;
      card.dataset.segId = seg.id;
      card.innerHTML = `
        <div class="scope-seg-header">
          <div class="scope-seg-title">
            <span class="scope-dot" style="background:${seg.color}"></span>
            <span>${escHtml(seg.label)}</span>
          </div>
          <div class="scope-seg-meta">
            <span class="scope-seg-readout" id="ro-${escHtml(seg.id)}"></span>
            <button type="button" class="scope-seg-close" title="Segmenti Kapat">×</button>
          </div>
        </div>
        <canvas class="scope-seg-canvas"></canvas>
      `;
      card.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.scope-seg-close')) return;
        this.selectedId = seg.id;
        this.renderSegments();
        this.syncToolbar();
        this.drawAllSegments();
      });
      card.querySelector('.scope-seg-close')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.segments = this.segments.filter((s) => s.id !== seg.id);
        if (this.selectedId === seg.id) this.selectedId = this.segments[0]?.id ?? null;
        this.renderSegments();
        this.syncToolbar();
        this.drawAllSegments();
      });
      this.segmentsEl.appendChild(card);
    }
    this.drawAllSegments();
  }

  private drawAllSegments(): void {
    for (const seg of this.segments) {
      const card = this.segmentsEl.querySelector<HTMLElement>(`[data-seg-id="${seg.id}"]`);
      if (!card) continue;
      const roEl = card.querySelector('.scope-seg-readout') as HTMLElement | null;
      const canvas = card.querySelector('.scope-seg-canvas') as HTMLCanvasElement | null;
      if (!canvas) continue;
      const last = seg.samples[seg.samples.length - 1];
      if (roEl) {
        const valStr = last ? `${last.v.toFixed(2)} V / ${last.i.toFixed(3)} A` : '0.00 V / 0.000 A';
        roEl.textContent = `${valStr} • ${seg.msPerDiv}ms/div${seg.frozen ? ' • DURDURULDU' : ''}`;
      }
      drawScopeSegmentWaveform(canvas, seg);
    }
  }
}
