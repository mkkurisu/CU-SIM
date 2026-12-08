import type { ScopeLayoutRow, ScopeSegment, ScopeTriggerMode } from '../types/scope';
import { applyWinStyle, clampFloatRect, type DropZone } from './oscilloscope_drag';
import { formatMsPerDiv } from './oscilloscope_model';

export { startSegmentDrag, type DropZone } from './oscilloscope_drag';

export function buildScopeShellHtml(open: boolean, heightPx: number): string {
  return `
    <div class="scope-resizer" id="scope-resizer" data-tooltip="Osiloskop panel yüksekliğini ayarla" ${open ? '' : 'hidden'}></div>
    <div class="scope-header">
      <div class="simbar-group">
        <button class="btn" id="scope-toggle" data-tooltip="Canlı osiloskop panelini aç veya kapat">${open ? '▼ Osiloskop' : '▲ Osiloskop'}</button>
        <span class="scope-status" id="scope-status">0 Segment</span>
      </div>
      <div class="simbar-group" id="scope-controls" ${open ? '' : 'hidden'}>
        <button class="btn" id="scope-trigger" data-tooltip="Serbest Akış veya Yükselen Kenar Tetikleme (Trigger) modu"></button>
        <button class="btn" id="scope-zoom-in" data-tooltip="Zaman ölçeğini yakınlaştır (ms/div azalt)">+ Yakınlaştır</button>
        <button class="btn" id="scope-zoom-out" data-tooltip="Zaman ölçeğini uzaklaştır (ms/div artır)">- Uzaklaştır</button>
        <button class="btn" id="scope-freeze" data-tooltip="Seçili segment dalga kaydını duraklat veya devam ettir">⏸ Durdur</button>
      </div>
    </div>
    <div class="scope-body" id="scope-body" ${open ? '' : 'hidden'} style="height:${open ? `${heightPx}px` : '0px'}">
      <div class="scope-segments" id="scope-segments"></div>
    </div>`;
}

const DEFAULT_ROW_HEIGHT = 112;
const MIN_ROW_HEIGHT = 76;
const MAX_ROW_HEIGHT = 440;
let topFloatZ = 49;

export function syncLayoutRows(rows: ScopeLayoutRow[], segments: ScopeSegment[]): ScopeLayoutRow[] {
  const dockedIds = new Set(segments.filter((s) => !s.undocked).map((s) => s.id));
  const placed = new Set<string>();
  const next: ScopeLayoutRow[] = [];

  for (const row of rows) {
    const ids = row.segmentIds.filter((id) => dockedIds.has(id) && !placed.has(id));
    if (ids.length > 0) {
      ids.forEach((id) => placed.add(id));
      next.push({
        id: row.id,
        heightPx: Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, row.heightPx || DEFAULT_ROW_HEIGHT)),
        segmentIds: ids,
      });
    }
  }
  for (const seg of segments) {
    if (!seg.undocked && !placed.has(seg.id)) {
      placed.add(seg.id);
      next.push({
        id: `srow_${seg.id}_${Date.now().toString(36)}`,
        heightPx: DEFAULT_ROW_HEIGHT,
        segmentIds: [seg.id],
      });
    }
  }
  return next;
}

export function applyDockDrop(
  rows: ScopeLayoutRow[],
  draggedId: string,
  targetId: string | null,
  zone: DropZone
): ScopeLayoutRow[] {
  const cleaned: ScopeLayoutRow[] = [];
  for (const r of rows) {
    const ids = r.segmentIds.filter((id) => id !== draggedId);
    if (ids.length > 0) cleaned.push({ ...r, segmentIds: ids });
  }
  if (zone === 'append' || !targetId) {
    cleaned.push({ id: `srow_${Date.now().toString(36)}`, heightPx: DEFAULT_ROW_HEIGHT, segmentIds: [draggedId] });
    return cleaned;
  }
  const rIdx = cleaned.findIndex((r) => r.segmentIds.includes(targetId));
  if (rIdx < 0) {
    cleaned.push({ id: `srow_${Date.now().toString(36)}`, heightPx: DEFAULT_ROW_HEIGHT, segmentIds: [draggedId] });
    return cleaned;
  }
  const targetRow = cleaned[rIdx];
  const sIdx = targetRow.segmentIds.indexOf(targetId);
  if (zone === 'top' || zone === 'bottom') {
    const newRow: ScopeLayoutRow = { id: `srow_${Date.now().toString(36)}`, heightPx: DEFAULT_ROW_HEIGHT, segmentIds: [draggedId] };
    cleaned.splice(zone === 'top' ? rIdx : rIdx + 1, 0, newRow);
  } else {
    targetRow.segmentIds.splice(zone === 'left' ? sIdx : sIdx + 1, 0, draggedId);
  }
  return cleaned;
}

export function undockSegment(rows: ScopeLayoutRow[], seg: ScopeSegment, clientX: number, clientY: number): ScopeLayoutRow[] {
  seg.undocked = true;
  const w = seg.floatRect?.w ?? 420;
  const h = seg.floatRect?.h ?? 200;
  seg.floatRect = clampFloatRect({ x: clientX - w / 2, y: clientY - 14, w, h });
  return rows
    .map((r) => ({ ...r, segmentIds: r.segmentIds.filter((id) => id !== seg.id) }))
    .filter((r) => r.segmentIds.length > 0);
}

export function dockSegment(
  rows: ScopeLayoutRow[],
  seg: ScopeSegment,
  targetId: string | null = null,
  zone: DropZone = 'append'
): ScopeLayoutRow[] {
  seg.undocked = false;
  return applyDockDrop(rows, seg.id, targetId, zone);
}

export function bindRowResizer(
  resizerEl: HTMLElement,
  row: ScopeLayoutRow,
  cellsEl: HTMLElement,
  signal: AbortSignal,
  onRedraw: () => void
): void {
  let dragging = false, startY = 0, startH = row.heightPx;
  resizerEl.addEventListener('mousedown', (e) => {
    dragging = true; startY = e.clientY; startH = row.heightPx;
    e.preventDefault(); e.stopPropagation();
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    row.heightPx = Math.min(MAX_ROW_HEIGHT, Math.max(MIN_ROW_HEIGHT, Math.round(startH + (e.clientY - startY))));
    cellsEl.style.height = `${row.heightPx}px`;
    onRedraw();
  }, { signal });
  window.addEventListener('mouseup', () => { dragging = false; }, { signal });
}

export function mountFloatingWindow(
  host: HTMLElement,
  seg: ScopeSegment,
  card: HTMLElement,
  signal: AbortSignal,
  onRedraw: () => void,
  onBusyChange?: (busy: boolean) => void
): HTMLElement {
  const win = document.createElement('div');
  win.className = 'scope-float-win';
  win.dataset.segId = seg.id;
  const rect = clampFloatRect(seg.floatRect ?? { x: 80, y: 110, w: 420, h: 200 });
  seg.floatRect = rect;
  applyWinStyle(win, rect);
  win.style.zIndex = String(nextFloatZ());
  win.appendChild(card);

  for (const edge of ['r', 'b', 'br', 'bl'] as const) {
    const grip = document.createElement('div');
    grip.className = `sfr-handle sfr-${edge}`;
    grip.addEventListener('mousedown', (e) => {
      e.preventDefault(); e.stopPropagation();
      win.style.zIndex = String(nextFloatZ());
      onBusyChange?.(true);
      const sx = e.clientX, sy = e.clientY, base = { ...(seg.floatRect || rect) };
      const onMove = (me: MouseEvent) => {
        const dx = me.clientX - sx, dy = me.clientY - sy, next = { ...base };
        if (edge === 'r' || edge === 'br') next.w = base.w + dx;
        if (edge === 'b' || edge === 'br' || edge === 'bl') next.h = base.h + dy;
        if (edge === 'bl') {
          const nw = Math.max(280, base.w - dx);
          next.x = base.x + (base.w - nw);
          next.w = nw;
        }
        seg.floatRect = clampFloatRect(next);
        applyWinStyle(win, seg.floatRect);
        onRedraw();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        window.removeEventListener('blur', onUp);
        onBusyChange?.(false);
      };
      window.addEventListener('mousemove', onMove, { signal });
      window.addEventListener('mouseup', onUp, { signal });
      window.addEventListener('blur', onUp, { signal });
    });
    win.appendChild(grip);
  }
  win.addEventListener('mousedown', () => { win.style.zIndex = String(nextFloatZ()); });
  host.appendChild(win);
  return win;
}

function nextFloatZ(): number {
  if (topFloatZ >= 64) topFloatZ = 49;
  return ++topFloatZ;
}

export function renderScopeSegmentsLayout(
  segmentsEl: HTMLElement,
  floatHost: HTMLElement,
  rows: ScopeLayoutRow[],
  segments: ScopeSegment[],
  signal: AbortSignal,
  buildCard: (seg: ScopeSegment, floatWinRef?: { win?: HTMLElement }) => HTMLElement,
  onRedrawAll: () => void,
  onRedrawSeg: (seg: ScopeSegment) => void,
  onFloatBusyChange?: (busy: boolean) => void
): void {
  const segMap = new Map(segments.map((s) => [s.id, s]));
  if (rows.length === 0) {
    const hasFloat = segments.some((s) => s.undocked);
    segmentsEl.innerHTML = `<div class="scope-empty">${
      hasFloat
        ? 'Tüm segmentler yüzen pencere olarak ayrıldı. Panele geri almak için başlığı buraya sürükleyin veya <b>Sabitle</b> butonuna basın.'
        : 'İzlenen sinyal yok. Bir elemana veya kabloya <b>Sağ Tık → Osiloskopta İzle</b> yapın.'
    }</div>`;
  } else {
    segmentsEl.innerHTML = '';
    for (const row of rows) {
      const rowEl = document.createElement('div');
      rowEl.className = 'scope-row';
      const cellsEl = document.createElement('div');
      cellsEl.className = 'scope-row-cells';
      cellsEl.style.height = `${row.heightPx}px`;
      for (const sid of row.segmentIds) {
        const seg = segMap.get(sid);
        if (seg) cellsEl.appendChild(buildCard(seg));
      }
      const resEl = document.createElement('div');
      resEl.className = 'scope-row-resizer';
      resEl.setAttribute('data-tooltip', 'Satır yüksekliğini ayarla (76px – 440px)');
      bindRowResizer(resEl, row, cellsEl, signal, onRedrawAll);
      rowEl.append(cellsEl, resEl);
      segmentsEl.appendChild(rowEl);
    }
  }
  floatHost.innerHTML = '';
  for (const seg of segments) {
    if (!seg.undocked) continue;
    const ref: { win?: HTMLElement } = {};
    ref.win = mountFloatingWindow(floatHost, seg, buildCard(seg, ref), signal, () => onRedrawSeg(seg), onFloatBusyChange);
  }
}

export function syncScopeToolbarDom(
  root: HTMLElement,
  statusEl: HTMLElement,
  triggerBtn: HTMLButtonElement,
  freezeBtn: HTMLButtonElement,
  segments: ScopeSegment[],
  selected: ScopeSegment | null,
  triggerMode: ScopeTriggerMode
): void {
  const selName = selected ? selected.customLabel?.trim() || selected.label : '';
  const statusTxt = selected
    ? `${segments.length} Segment • Seçili: ${selName} (${formatMsPerDiv(selected.msPerDiv)}ms/div)`
    : `${segments.length} Segment`;
  if (statusEl.textContent !== statusTxt) statusEl.textContent = statusTxt;
  const trigTxt = triggerMode === 'trigger' ? '⚡ Tetikleme' : '🌊 Serbest Akış';
  if (triggerBtn.textContent !== trigTxt) triggerBtn.textContent = trigTxt;
  triggerBtn.classList.toggle('btn-active', triggerMode === 'trigger');
  const freezeTxt = selected?.frozen ? '▶ Devam Et' : '⏸ Durdur';
  if (freezeBtn.textContent !== freezeTxt) freezeBtn.textContent = freezeTxt;
  const hasSel = selected !== null;
  const zIn = root.querySelector('#scope-zoom-in') as HTMLButtonElement | null;
  const zOut = root.querySelector('#scope-zoom-out') as HTMLButtonElement | null;
  if (zIn && zIn.disabled !== !hasSel) zIn.disabled = !hasSel;
  if (zOut && zOut.disabled !== !hasSel) zOut.disabled = !hasSel;
  if (freezeBtn.disabled !== !hasSel) freezeBtn.disabled = !hasSel;
}
