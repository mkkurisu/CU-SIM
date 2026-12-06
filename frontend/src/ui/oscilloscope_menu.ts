import { api } from '../services/api';
import type { ScopeScaleMode, ScopeSegment } from '../types/scope';
import { sampleAtTime } from './oscilloscope_cursor';
import { escHtml } from './oscilloscope_draw';
import { showToast } from './toast';

export interface ScopeMenuActions {
  onCombine: (sourceId: string) => void;
  onSplit: () => void;
  onToggleDock: () => void;
  onSetScaleMode: (mode: ScopeScaleMode) => void;
  onToggleFreeze: () => void;
  onReset: () => void;
  onExportCSV: () => void;
  onOpenProperties: () => void;
  onClose: () => void;
}

let activeCleanup: (() => void) | null = null;

export function closeScopeContextMenu(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  document.querySelector('.scope-context-menu')?.remove();
}

export function openScopeContextMenu(
  seg: ScopeSegment,
  allSegments: ScopeSegment[],
  clientX: number,
  clientY: number,
  actions: ScopeMenuActions
): void {
  closeScopeContextMenu();

  const others = allSegments.filter((s) => s.id !== seg.id);
  const scaleMode = seg.scaleMode ?? 'auto';
  const menu = document.createElement('div');
  menu.className = 'context-menu scope-context-menu';

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('mousedown', onOutside);
    window.removeEventListener('contextmenu', onOutside);
    window.removeEventListener('keydown', onKey);
    menu.remove();
    if (activeCleanup === cleanup) activeCleanup = null;
  };
  activeCleanup = cleanup;

  const addItem = (label: string, onClick: () => void, cls = ''): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctx-item ${cls}`.trim();
    btn.textContent = label;
    btn.addEventListener('click', (e) => { e.stopPropagation(); cleanup(); onClick(); });
    menu.appendChild(btn);
    return btn;
  };

  // 1. Birleştir (Combine) submenu
  const combWrap = document.createElement('div');
  combWrap.className = 'ctx-submenu-wrap';
  combWrap.innerHTML = `<button type="button" class="ctx-item ctx-submenu-trigger"><span>Birleştir (Combine)</span><span>▸</span></button>`;
  const combSub = document.createElement('div');
  combSub.className = 'ctx-submenu';
  if (others.length === 0) {
    const empty = document.createElement('button');
    empty.type = 'button';
    empty.className = 'ctx-item muted';
    empty.disabled = true;
    empty.textContent = '(Başka segment yok)';
    combSub.appendChild(empty);
  } else {
    for (const o of others) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ctx-item';
      const title = o.customLabel?.trim() || o.label;
      item.innerHTML = `<span class="scope-dot" style="display:inline-block;margin-right:6px;background:${o.traces?.[0]?.vColor || o.color}"></span>${escHtml(title)}`;
      item.addEventListener('click', (e) => { e.stopPropagation(); cleanup(); actions.onCombine(o.id); });
      combSub.appendChild(item);
    }
  }
  combWrap.appendChild(combSub);
  menu.appendChild(combWrap);

  if ((seg.traces?.length ?? 0) > 1) {
    addItem('Segmentleri Ayır', actions.onSplit);
  }

  addItem(seg.undocked ? 'Panele Sabitle (Dock)' : 'Yüzen Pencereye Al (Undock)', actions.onToggleDock);

  // Dikey Ölçek submenu
  const scaleWrap = document.createElement('div');
  scaleWrap.className = 'ctx-submenu-wrap';
  scaleWrap.innerHTML = `<button type="button" class="ctx-item ctx-submenu-trigger"><span>Dikey Ölçek</span><span>▸</span></button>`;
  const scaleSub = document.createElement('div');
  scaleSub.className = 'ctx-submenu';
  const scaleOpts: Array<[ScopeScaleMode, string]> = [
    ['auto', 'Otomatik (Auto)'],
    ['max', 'Tepe Kilitli (Max Scale)'],
    ['manual', 'Manuel'],
  ];
  for (const [m, lbl] of scaleOpts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctx-item';
    b.textContent = `${scaleMode === m ? '●' : '○'} ${lbl}`;
    b.addEventListener('click', (e) => { e.stopPropagation(); cleanup(); actions.onSetScaleMode(m); });
    scaleSub.appendChild(b);
  }
  scaleWrap.appendChild(scaleSub);
  menu.appendChild(scaleWrap);

  addItem(seg.frozen ? '▶ Devam Et' : '⏸ Duraklat', actions.onToggleFreeze);
  addItem('↺ Sıfırla (Reset)', actions.onReset);
  addItem('📄 CSV Dışa Aktar...', actions.onExportCSV);
  addItem('⚙ Özellikler...', actions.onOpenProperties);

  const sep = document.createElement('div');
  sep.className = 'menu-sep';
  menu.appendChild(sep);
  addItem('✕ Segmenti Kapat', actions.onClose, 'danger');

  document.body.appendChild(menu);
  const mw = menu.offsetWidth || 205;
  const mh = menu.offsetHeight || 260;
  const left = Math.min(window.innerWidth - mw - 8, Math.max(8, clientX));
  const top = Math.min(window.innerHeight - mh - 8, Math.max(8, clientY));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  if (left + mw + 195 > window.innerWidth) {
    combSub.classList.add('flip-left');
    scaleSub.classList.add('flip-left');
  }

  const onOutside = (e: MouseEvent) => { if (!menu.contains(e.target as Node)) cleanup(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cleanup(); };
  window.setTimeout(() => {
    if (closed) return;
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('contextmenu', onOutside);
    window.addEventListener('keydown', onKey);
  }, 0);
}

export function buildScopeCSV(seg: ScopeSegment): string {
  const traces = seg.traces?.length ? seg.traces : [];
  if (traces.length <= 1) {
    const samples = traces[0]?.samples ?? seg.samples;
    const rows = ['time_s,V,I,P'];
    for (const s of samples) {
      rows.push(`${s.t},${s.v},${s.i},${s.v * s.i}`);
    }
    return rows.join('\n') + '\n';
  }

  const headers = ['time_s'];
  for (const tr of traces) {
    const safe = tr.label.replace(/[\s,;]+/g, '_');
    headers.push(`${safe}_V`, `${safe}_I`, `${safe}_P`);
  }
  const rows = [headers.join(',')];
  const baseSamples = traces[0].samples;
  for (const s of baseSamples) {
    const cols = [String(s.t), String(s.v), String(s.i), String(s.v * s.i)];
    for (let k = 1; k < traces.length; k++) {
      const pt = sampleAtTime(traces[k].samples, s.t);
      const v = pt?.v ?? 0;
      const i = pt?.i ?? 0;
      cols.push(String(v), String(i), String(v * i));
    }
    rows.push(cols.join(','));
  }
  return rows.join('\n') + '\n';
}

export async function exportScopeSegmentCSV(seg: ScopeSegment): Promise<void> {
  const csv = buildScopeCSV(seg);
  const rawName = (seg.customLabel?.trim() || seg.label || 'osiloskop').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `${rawName || 'osiloskop'}.csv`;
  try {
    const saved = await api.exportScopeCSV(fileName, csv);
    if (saved) showToast(`CSV kaydedildi: ${saved.split(/[/\\]/).pop()}`);
  } catch {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV indirildi: ${fileName}`);
  }
}
