import type { Component, TickSnapshot, Wire } from '../types/circuit';
import type { ScopeLayoutRow, ScopeSegment, ScopeTriggerMode } from '../types/scope';
import {
  applyDockDrop, bindRowResizer, buildScopeShellHtml, dockSegment, mountFloatingWindow,
  startSegmentDrag, syncLayoutRows, undockSegment, type DropZone,
} from './oscilloscope_layout';
import { closeScopeContextMenu, exportScopeSegmentCSV, openScopeContextMenu } from './oscilloscope_menu';
import { openScopePropertiesModal } from './oscilloscope_props';
import {
  appendSegmentTickSamples, bindScopeResizer, buildScopeSegmentCard, combineScopeSegments,
  createScopeSegment, drawScopeSegmentCard, formatMsPerDiv, normalizeSegmentTraces,
  pruneScopeSegments, resetScopeSegment, splitScopeSegment, stepMsPerDiv, stepMsPerDivFine,
} from './oscilloscope_segment';
import { tooltipManager } from './tooltip';

const MAX_SAMPLES = 20000;

export class OscilloscopePanel {
  private root: HTMLElement;
  private floatHost: HTMLElement;
  private statusEl: HTMLElement;
  private bodyEl: HTMLElement;
  private segmentsEl: HTMLElement;
  private resizerEl: HTMLElement;
  private controlsEl: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private freezeBtn: HTMLButtonElement;
  private triggerBtn: HTMLButtonElement;

  private segments: ScopeSegment[];
  private layoutRows: ScopeLayoutRow[];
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
    root: HTMLElement, floatHost: HTMLElement, onResize: () => void,
    initialSegments: ScopeSegment[] = [], initialRows: ScopeLayoutRow[] = [],
    initialOpen = false, initialHeight = 210,
    onWatchChange?: (enabled: boolean, activeKeys: string[]) => void,
    initialTriggerMode: ScopeTriggerMode = 'free',
    onSelectTarget?: (kind: 'component' | 'wire', id: string) => void
  ) {
    this.root = root; this.floatHost = floatHost; this.onResize = onResize;
    this.segments = initialSegments; this.segments.forEach(normalizeSegmentTraces);
    this.layoutRows = syncLayoutRows(initialRows, this.segments);
    this.open = initialOpen; this.heightPx = initialHeight;
    this.onWatchChange = onWatchChange; this.triggerMode = initialTriggerMode;
    this.onSelectTarget = onSelectTarget; this.selectedId = this.segments[0]?.id ?? null;

    this.root.innerHTML = buildScopeShellHtml(this.open, this.heightPx);

    this.resizerEl = this.root.querySelector('#scope-resizer') as HTMLElement;
    this.statusEl = this.root.querySelector('#scope-status') as HTMLElement;
    this.bodyEl = this.root.querySelector('#scope-body') as HTMLElement;
    this.segmentsEl = this.root.querySelector('#scope-segments') as HTMLElement;
    this.controlsEl = this.root.querySelector('#scope-controls') as HTMLElement;
    this.toggleBtn = this.root.querySelector('#scope-toggle') as HTMLButtonElement;
    this.freezeBtn = this.root.querySelector('#scope-freeze') as HTMLButtonElement;
    this.triggerBtn = this.root.querySelector('#scope-trigger') as HTMLButtonElement;

    this.bindControls(); this.renderSegments(); this.syncToolbar();
  }

  destroy(): void {
    this.ac.abort(); closeScopeContextMenu(); tooltipManager.hideManual(); this.floatHost.innerHTML = '';
  }

  getState() {
    return { open: this.open, heightPx: this.heightPx, segments: this.segments, layoutRows: this.layoutRows, triggerMode: this.triggerMode };
  }

  syncWatchTargets(): void { this.notifyWatch(); }
  addWatchComponent(comp: Component): void { this.addWatchTarget('component', comp.id, `${comp.label} (${comp.type})`); }
  addWatchWire(wire: Wire, label: string): void { this.addWatchTarget('wire', wire.id, label); }

  pruneMissingTargets(components: Component[], wires: Wire[]): void {
    const { next, changed } = pruneScopeSegments(this.segments, components, wires);
    if (!changed) return;
    this.segments = next;
    this.layoutRows = syncLayoutRows(this.layoutRows, this.segments);
    if (this.selectedId && !this.segments.some((s) => s.id === this.selectedId)) this.selectedId = this.segments[0]?.id ?? null;
    this.notifyWatch(); this.renderSegments(); this.syncToolbar();
  }

  private notifyWatch(): void {
    if (!this.onWatchChange) return;
    const keys = new Set<string>();
    for (const seg of this.segments) {
      if (seg.frozen || (!this.open && !seg.undocked)) continue;
      normalizeSegmentTraces(seg);
      for (const tr of seg.traces) keys.add(`${tr.targetKind === 'component' ? 'c' : 'w'}:${tr.targetId}`);
    }
    const list = Array.from(keys);
    this.onWatchChange(list.length > 0, list);
  }

  private addWatchTarget(targetKind: 'component' | 'wire', targetId: string, label: string): void {
    const existing = this.segments.find((s) => s.traces?.some((t) => t.targetKind === targetKind && t.targetId === targetId));
    if (existing) {
      this.selectedId = existing.id;
      if (!existing.undocked) this.ensureOpen();
    } else {
      const seg = createScopeSegment(targetKind, targetId, label, this.nextColorIdx++);
      this.segments.push(seg);
      this.layoutRows = syncLayoutRows(this.layoutRows, this.segments);
      this.selectedId = seg.id;
      this.ensureOpen();
    }
    this.renderSegments(); this.syncToolbar(); this.notifyWatch();
  }

  update(components: Component[], wires: Wire[], snap: TickSnapshot): void {
    this.pruneMissingTargets(components, wires);
    const compMap = new Map(components.map((c) => [c.id, c]));
    const wireMap = new Map(wires.map((w) => [w.id, w]));
    for (const seg of this.segments) appendSegmentTickSamples(seg, compMap, wireMap, snap, MAX_SAMPLES);
    this.syncToolbar(); this.drawAllSegments();
  }

  private ensureOpen(): void {
    if (this.open) return;
    this.open = true; this.bodyEl.hidden = false; this.resizerEl.hidden = false; this.controlsEl.hidden = false;
    this.bodyEl.style.height = `${this.heightPx}px`; this.toggleBtn.textContent = '▼ Osiloskop';
    requestAnimationFrame(() => { this.drawAllSegments(); this.onResize(); });
  }

  private getSelected(): ScopeSegment | null {
    return this.selectedId ? this.segments.find((s) => s.id === this.selectedId) ?? null : null;
  }

  private bindControls(): void {
    this.toggleBtn.addEventListener('click', () => {
      this.open = !this.open; this.bodyEl.hidden = !this.open; this.resizerEl.hidden = !this.open; this.controlsEl.hidden = !this.open;
      this.bodyEl.style.height = this.open ? `${this.heightPx}px` : '0px';
      this.toggleBtn.textContent = this.open ? '▼ Osiloskop' : '▲ Osiloskop';
      this.notifyWatch(); requestAnimationFrame(() => { this.drawAllSegments(); this.onResize(); });
    });
    this.triggerBtn.addEventListener('click', () => {
      this.triggerMode = this.triggerMode === 'free' ? 'trigger' : 'free';
      for (const s of this.segments) s.triggerMode = this.triggerMode;
      this.syncToolbar(); this.drawAllSegments();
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
      this.heightPx = h; this.bodyEl.style.height = `${h}px`; this.drawAllSegments(); this.onResize();
    });
  }

  private syncToolbar(): void {
    const sel = this.getSelected();
    const selName = sel ? sel.customLabel?.trim() || sel.label : '';
    this.statusEl.textContent = sel
      ? `${this.segments.length} Segment • Seçili: ${selName} (${formatMsPerDiv(sel.msPerDiv)}ms/div)`
      : `${this.segments.length} Segment`;
    this.triggerBtn.textContent = this.triggerMode === 'trigger' ? '⚡ Tetikleme' : '🌊 Serbest Akış';
    this.triggerBtn.classList.toggle('btn-active', this.triggerMode === 'trigger');
    this.freezeBtn.textContent = sel?.frozen ? '▶ Devam Et' : '⏸ Durdur';
    const hasSel = sel !== null;
    (this.root.querySelector('#scope-zoom-in') as HTMLButtonElement).disabled = !hasSel;
    (this.root.querySelector('#scope-zoom-out') as HTMLButtonElement).disabled = !hasSel;
    this.freezeBtn.disabled = !hasSel;
  }

  private buildCard(seg: ScopeSegment, floatWinRef?: { win?: HTMLElement }): HTMLElement {
    const card = buildScopeSegmentCard(seg, {
      selected: this.selectedId === seg.id,
      onSelect: () => { this.selectedId = seg.id; this.onSelectTarget?.(seg.targetKind, seg.targetId); this.syncSelectedClass(); this.syncToolbar(); },
      onClose: () => this.closeSegment(seg.id),
      onDock: () => { this.layoutRows = dockSegment(this.layoutRows, seg); this.ensureOpen(); this.refreshView(); },
      onToggleTrace: () => { this.syncToolbar(); this.drawAllSegments(); },
      onWheelZoom: (dir, fine) => { seg.msPerDiv = fine ? stepMsPerDivFine(seg.msPerDiv, dir) : stepMsPerDiv(seg.msPerDiv, dir); this.syncToolbar(); this.drawAllSegments(); },
      onHover: (ratio) => { this.hoverRatio = ratio; this.drawAllSegments(); },
      onHoverLeave: () => { this.hoverRatio = null; this.drawAllSegments(); },
      onContextMenu: (cx, cy) => this.openSegmentMenu(seg, cx, cy),
    });
    const dragOrigin = seg.undocked ? card.querySelector('.scope-seg-header') : card.querySelector('.scope-drag-handle');
    (dragOrigin as HTMLElement | null)?.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      startSegmentDrag({
        seg, startEvent: e, drawerEl: this.root, bodyEl: this.bodyEl, segmentsEl: this.segmentsEl, floatWin: floatWinRef?.win,
        onDockDrop: (targetId, zone: DropZone) => { seg.undocked = false; this.layoutRows = applyDockDrop(this.layoutRows, seg.id, targetId, zone); this.ensureOpen(); this.refreshView(); },
        onUndock: (cx, cy) => { this.layoutRows = undockSegment(this.layoutRows, seg, cx, cy); this.refreshView(); },
      });
    });
    return card;
  }

  private openSegmentMenu(seg: ScopeSegment, cx: number, cy: number): void {
    openScopeContextMenu(seg, this.segments, cx, cy, {
      onCombine: (sourceId) => {
        const src = this.segments.find((s) => s.id === sourceId);
        if (!src || src.id === seg.id) return;
        combineScopeSegments(seg, src);
        this.segments = this.segments.filter((s) => s.id !== src.id);
        this.selectedId = seg.id; this.refreshView();
      },
      onSplit: () => { const spawned = splitScopeSegment(seg); if (spawned.length) { this.segments.push(...spawned); this.refreshView(); } },
      onToggleDock: () => {
        if (seg.undocked) { this.layoutRows = dockSegment(this.layoutRows, seg); this.ensureOpen(); }
        else this.layoutRows = undockSegment(this.layoutRows, seg, cx, cy);
        this.refreshView();
      },
      onSetScaleMode: (mode) => { seg.scaleMode = mode; if (mode !== 'max') { seg.peakMaxV = 0; seg.peakMaxI = 0; seg.peakMaxP = 0; } this.drawAllSegments(); },
      onToggleFreeze: () => { seg.frozen = !seg.frozen; this.notifyWatch(); this.syncToolbar(); this.drawAllSegments(); },
      onReset: () => { resetScopeSegment(seg); this.drawAllSegments(); },
      onExportCSV: () => { void exportScopeSegmentCSV(seg); },
      onOpenProperties: () => openScopePropertiesModal(seg, this.triggerMode, () => { this.renderSegments(); this.syncToolbar(); }),
      onClose: () => this.closeSegment(seg.id),
    });
  }

  private refreshView(): void {
    this.layoutRows = syncLayoutRows(this.layoutRows, this.segments);
    this.notifyWatch(); this.renderSegments(); this.syncToolbar();
  }

  private closeSegment(segId: string): void {
    this.segments = this.segments.filter((s) => s.id !== segId);
    if (this.selectedId === segId) this.selectedId = this.segments[0]?.id ?? null;
    this.refreshView();
  }

  private renderSegments(): void {
    this.layoutRows = syncLayoutRows(this.layoutRows, this.segments);
    const segMap = new Map(this.segments.map((s) => [s.id, s]));
    if (this.layoutRows.length === 0) {
      const hasFloat = this.segments.some((s) => s.undocked);
      this.segmentsEl.innerHTML = `<div class="scope-empty">${
        hasFloat
          ? 'Tüm segmentler yüzen pencere olarak ayrıldı. Panele geri almak için başlığı buraya sürükleyin veya <b>Sabitle</b> butonuna basın.'
          : 'İzlenen sinyal yok. Bir elemana veya kabloya <b>Sağ Tık → Osiloskopta İzle</b> yapın.'
      }</div>`;
    } else {
      this.segmentsEl.innerHTML = '';
      for (const row of this.layoutRows) {
        const rowEl = document.createElement('div');
        rowEl.className = 'scope-row';
        const cellsEl = document.createElement('div');
        cellsEl.className = 'scope-row-cells'; cellsEl.style.height = `${row.heightPx}px`;
        for (const sid of row.segmentIds) { const seg = segMap.get(sid); if (seg) cellsEl.appendChild(this.buildCard(seg)); }
        const resEl = document.createElement('div');
        resEl.className = 'scope-row-resizer';
        resEl.setAttribute('data-tooltip', 'Satır yüksekliğini ayarla (76px – 440px)');
        bindRowResizer(resEl, row, cellsEl, this.ac.signal, () => this.drawAllSegments());
        rowEl.append(cellsEl, resEl);
        this.segmentsEl.appendChild(rowEl);
      }
    }
    this.floatHost.innerHTML = '';
    for (const seg of this.segments) {
      if (!seg.undocked) continue;
      const ref: { win?: HTMLElement } = {};
      ref.win = mountFloatingWindow(this.floatHost, seg, this.buildCard(seg, ref), this.ac.signal, () => this.drawSegment(seg));
    }
    this.drawAllSegments();
  }

  private syncSelectedClass(): void {
    for (const host of [this.segmentsEl, this.floatHost]) {
      host.querySelectorAll<HTMLElement>('.scope-segment[data-seg-id]').forEach((el) => el.classList.toggle('selected', el.dataset.segId === this.selectedId));
    }
  }

  private drawSegment(seg: ScopeSegment): void {
    const card =
      this.segmentsEl.querySelector<HTMLElement>(`.scope-segment[data-seg-id="${seg.id}"]`) ||
      this.floatHost.querySelector<HTMLElement>(`.scope-segment[data-seg-id="${seg.id}"]`);
    if (card) drawScopeSegmentCard(card, seg, this.triggerMode, this.hoverRatio);
  }

  private drawAllSegments(): void {
    for (const seg of this.segments) { if (this.open || seg.undocked) this.drawSegment(seg); }
  }
}
