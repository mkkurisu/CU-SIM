import type { Component, ScopeSegment, TickSnapshot, Wire } from '../types/circuit';
import type { ScopeTriggerMode } from './oscilloscope_draw';
import {
  appendSegmentTickSamples, bindScopeResizer, buildScopeSegmentCard, drawScopeSegmentCard,
  formatMsPerDiv, pruneScopeSegments, stepMsPerDiv, stepMsPerDivFine,
} from './oscilloscope_segment';

const SEGMENT_COLORS = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#fb7185', '#2dd4bf'];
const MAX_SAMPLES = 20000;

export class OscilloscopePanel {
  private root: HTMLElement;
  private statusEl: HTMLElement;
  private bodyEl: HTMLElement;
  private segmentsEl: HTMLElement;
  private resizerEl: HTMLElement;
  private controlsEl: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private freezeBtn: HTMLButtonElement;
  private triggerBtn: HTMLButtonElement;

  private segments: ScopeSegment[];
  private selectedId: string | null = null;
  private open = false;
  private heightPx = 210;
  private triggerMode: ScopeTriggerMode = 'free';
  private hoverRatio: number | null = null;
  private nextColorIdx = 0;
  private onResize: () => void;
  private onWatchChange?: (enabled: boolean, activeKeys: string[]) => void;
  private onSelectTarget?: (kind: 'component' | 'wire', id: string) => void;
  private ac = new AbortController();

  constructor(
    root: HTMLElement,
    onResize: () => void,
    initialSegments: ScopeSegment[] = [],
    initialOpen = false,
    initialHeight = 210,
    onWatchChange?: (enabled: boolean, activeKeys: string[]) => void,
    initialTriggerMode: ScopeTriggerMode = 'free',
    onSelectTarget?: (kind: 'component' | 'wire', id: string) => void
  ) {
    this.root = root;
    this.onResize = onResize;
    this.segments = initialSegments;
    this.open = initialOpen;
    this.heightPx = initialHeight;
    this.onWatchChange = onWatchChange;
    this.triggerMode = initialTriggerMode;
    this.onSelectTarget = onSelectTarget;
    this.selectedId = initialSegments[0]?.id ?? null;

    this.root.innerHTML = `
      <div class="scope-resizer" id="scope-resizer" ${this.open ? '' : 'hidden'}></div>
      <div class="scope-header">
        <div class="simbar-group">
          <button class="btn" id="scope-toggle">${this.open ? '▼ Osiloskop' : '▲ Osiloskop'}</button>
          <span class="scope-status" id="scope-status">0 Kanal</span>
        </div>
        <div class="simbar-group" id="scope-controls" ${this.open ? '' : 'hidden'}>
          <button class="btn" id="scope-trigger" title="Serbest Akış / Yükselen Kenar Tetikleme"></button>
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
    this.triggerBtn = this.root.querySelector('#scope-trigger') as HTMLButtonElement;

    this.bindControls();
    this.renderSegments();
    this.syncToolbar();
  }

  destroy(): void { this.ac.abort(); }

  getState(): { open: boolean; heightPx: number; segments: ScopeSegment[]; triggerMode: ScopeTriggerMode } {
    return { open: this.open, heightPx: this.heightPx, segments: this.segments, triggerMode: this.triggerMode };
  }

  syncWatchTargets(): void { this.notifyWatch(); }
  addWatchComponent(comp: Component): void { this.addWatchTarget('component', comp.id, `${comp.label} (${comp.type})`); }
  addWatchWire(wire: Wire, label: string): void { this.addWatchTarget('wire', wire.id, label); }

  pruneMissingTargets(components: Component[], wires: Wire[]): void {
    const { next, changed } = pruneScopeSegments(this.segments, components, wires);
    if (!changed) return;
    this.segments = next;
    if (this.selectedId && !this.segments.some((s) => s.id === this.selectedId)) {
      this.selectedId = this.segments[0]?.id ?? null;
    }
    this.notifyWatch();
    this.renderSegments();
    this.syncToolbar();
  }

  private notifyWatch(): void {
    if (!this.onWatchChange) return;
    const keys = this.open
      ? this.segments.filter((s) => !s.frozen).map((s) => `${s.targetKind === 'component' ? 'c' : 'w'}:${s.targetId}`)
      : [];
    this.onWatchChange(this.open && keys.length > 0, keys);
  }

  private addWatchTarget(targetKind: 'component' | 'wire', targetId: string, label: string): void {
    const existing = this.segments.find((s) => s.targetKind === targetKind && s.targetId === targetId);
    if (existing) {
      this.selectedId = existing.id;
    } else {
      const seg: ScopeSegment = {
        id: `${targetKind === 'component' ? 'seg_c_' : 'seg_w_'}${targetId}`,
        targetKind,
        targetId,
        label,
        color: SEGMENT_COLORS[this.nextColorIdx++ % SEGMENT_COLORS.length],
        msPerDiv: 10,
        frozen: false,
        showV: true,
        showI: true,
        samples: [],
      };
      this.segments.push(seg);
      this.selectedId = seg.id;
    }
    this.ensureOpen();
    this.renderSegments();
    this.syncToolbar();
    this.notifyWatch();
  }

  update(components: Component[], wires: Wire[], snap: TickSnapshot): void {
    this.pruneMissingTargets(components, wires);
    const compMap = new Map(components.map((c) => [c.id, c]));
    const wireMap = new Map(wires.map((w) => [w.id, w]));

    for (const seg of this.segments) {
      appendSegmentTickSamples(seg, compMap, wireMap, snap, MAX_SAMPLES);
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
    return this.selectedId ? this.segments.find((s) => s.id === this.selectedId) ?? null : null;
  }

  private bindControls(): void {
    this.toggleBtn.addEventListener('click', () => {
      this.open = !this.open;
      this.bodyEl.hidden = !this.open;
      this.resizerEl.hidden = !this.open;
      this.controlsEl.hidden = !this.open;
      this.bodyEl.style.height = this.open ? `${this.heightPx}px` : '0px';
      this.toggleBtn.textContent = this.open ? '▼ Osiloskop' : '▲ Osiloskop';
      this.notifyWatch();
      requestAnimationFrame(() => { this.drawAllSegments(); this.onResize(); });
    });

    this.triggerBtn.addEventListener('click', () => {
      this.triggerMode = this.triggerMode === 'free' ? 'trigger' : 'free';
      this.syncToolbar();
      this.drawAllSegments();
    });
    this.root.querySelector('#scope-zoom-in')?.addEventListener('click', () => {
      const sel = this.getSelected();
      if (sel) { sel.msPerDiv = stepMsPerDiv(sel.msPerDiv, -1); this.syncToolbar(); this.drawAllSegments(); }
    });
    this.root.querySelector('#scope-zoom-out')?.addEventListener('click', () => {
      const sel = this.getSelected();
      if (sel) { sel.msPerDiv = stepMsPerDiv(sel.msPerDiv, 1); this.syncToolbar(); this.drawAllSegments(); }
    });
    this.freezeBtn.addEventListener('click', () => {
      const sel = this.getSelected();
      if (sel) { sel.frozen = !sel.frozen; this.notifyWatch(); this.syncToolbar(); this.drawAllSegments(); }
    });

    bindScopeResizer(this.resizerEl, this.ac.signal, () => this.heightPx, (h) => {
      this.heightPx = h;
      this.bodyEl.style.height = `${h}px`;
      this.drawAllSegments();
      this.onResize();
    });
  }

  private syncToolbar(): void {
    const sel = this.getSelected();
    this.statusEl.textContent = sel
      ? `${this.segments.length} Kanal • Seçili: ${sel.label} (${formatMsPerDiv(sel.msPerDiv)}ms/div)`
      : `${this.segments.length} Kanal`;
    this.triggerBtn.textContent = this.triggerMode === 'trigger' ? '⚡ Tetikleme' : '🌊 Serbest Akış';
    this.triggerBtn.classList.toggle('btn-active', this.triggerMode === 'trigger');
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
      const card = buildScopeSegmentCard(
        seg,
        this.selectedId === seg.id,
        () => {
          this.selectedId = seg.id;
          this.onSelectTarget?.(seg.targetKind, seg.targetId);
          this.renderSegments();
          this.syncToolbar();
        },
        () => {
          this.segments = this.segments.filter((s) => s.id !== seg.id);
          if (this.selectedId === seg.id) this.selectedId = this.segments[0]?.id ?? null;
          this.notifyWatch(); this.renderSegments(); this.syncToolbar(); this.drawAllSegments();
        },
        () => { this.syncToolbar(); this.drawAllSegments(); },
        (dir, fine) => {
          seg.msPerDiv = fine ? stepMsPerDivFine(seg.msPerDiv, dir) : stepMsPerDiv(seg.msPerDiv, dir);
          this.syncToolbar();
          this.drawAllSegments();
        },
        (ratio) => { this.hoverRatio = ratio; this.drawAllSegments(); },
        () => { this.hoverRatio = null; this.drawAllSegments(); }
      );
      this.segmentsEl.appendChild(card);
    }
    this.drawAllSegments();
  }

  private drawAllSegments(): void {
    for (const seg of this.segments) {
      const card = this.segmentsEl.querySelector<HTMLElement>(`[data-seg-id="${seg.id}"]`);
      if (card) drawScopeSegmentCard(card, seg, this.triggerMode, this.hoverRatio);
    }
  }
}
