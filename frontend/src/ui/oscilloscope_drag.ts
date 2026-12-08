import type { ScopeFloatingRect, ScopeSegment } from '../types/scope';

export type DropZone = 'top' | 'bottom' | 'left' | 'right' | 'append';

export interface SegmentDragOpts {
  seg: ScopeSegment;
  startEvent: MouseEvent;
  drawerEl: HTMLElement;
  bodyEl: HTMLElement;
  segmentsEl: HTMLElement;
  floatWin?: HTMLElement;
  onDragStateChange?: (active: boolean) => void;
  onDockDrop: (targetId: string | null, zone: DropZone) => void;
  onUndock: (cx: number, cy: number) => void;
}

export function clampFloatRect(r: ScopeFloatingRect): ScopeFloatingRect {
  const w = Math.min(window.innerWidth - 24, Math.max(280, r.w));
  const h = Math.min(window.innerHeight - 60, Math.max(120, r.h));
  const x = Math.min(window.innerWidth - w - 8, Math.max(8, r.x));
  const y = Math.min(window.innerHeight - h - 8, Math.max(48, r.y));
  return { x, y, w, h };
}

export function applyWinStyle(win: HTMLElement, r: ScopeFloatingRect): void {
  win.style.left = `${r.x}px`;
  win.style.top = `${r.y}px`;
  win.style.width = `${r.w}px`;
  win.style.height = `${r.h}px`;
}

export function startSegmentDrag(opts: SegmentDragOpts): void {
  const { seg, startEvent, drawerEl, bodyEl, segmentsEl, floatWin, onDragStateChange, onDockDrop, onUndock } = opts;
  const sx = startEvent.clientX, sy = startEvent.clientY;
  const startRect = seg.floatRect ? { ...seg.floatRect } : { x: sx - 200, y: sy - 14, w: 420, h: 200 };
  let started = false;
  let ghost: HTMLElement | null = null;
  let preview: HTMLElement | null = null;
  let pendingDrop: { targetId: string | null; zone: DropZone; outside: boolean } = {
    targetId: null, zone: 'append', outside: Boolean(seg.undocked),
  };

  const ensureVisuals = () => {
    if (!ghost) {
      ghost = document.createElement('div');
      ghost.className = 'scope-drag-ghost';
      document.body.appendChild(ghost);
    }
    if (!preview) {
      preview = document.createElement('div');
      preview.className = 'scope-drop-preview';
      preview.hidden = true;
      document.body.appendChild(preview);
    }
  };

  const onMove = (e: MouseEvent) => {
    if (!started && Math.hypot(e.clientX - sx, e.clientY - sy) < 5) return;
    if (!started) onDragStateChange?.(true);
    started = true;
    ensureVisuals();

    const dRect = drawerEl.getBoundingClientRect();
    const inDrawer = e.clientX >= dRect.left && e.clientX <= dRect.right && e.clientY >= dRect.top && e.clientY <= dRect.bottom;
    const label = seg.customLabel?.trim() || seg.label;

    if (inDrawer) {
      pendingDrop = computeDropTarget(e.clientX, e.clientY, seg.id, bodyEl, drawerEl, segmentsEl, preview!);
      if (ghost) {
        ghost.textContent = seg.undocked ? `⬇ Panele Sabitle: ${label}` : `⋮⋮ Yerleştir: ${label}`;
        ghost.style.left = `${e.clientX + 14}px`;
        ghost.style.top = `${e.clientY + 14}px`;
        ghost.hidden = false;
      }
      return;
    }

    if (preview) preview.hidden = true;
    pendingDrop = { targetId: null, zone: 'append', outside: true };
    if (seg.undocked && floatWin) {
      if (ghost) ghost.hidden = true;
      seg.floatRect = clampFloatRect({
        x: startRect.x + (e.clientX - sx), y: startRect.y + (e.clientY - sy), w: startRect.w, h: startRect.h,
      });
      applyWinStyle(floatWin, seg.floatRect);
    } else if (ghost) {
      ghost.textContent = `⬈ Bırak: Yüzen Pencere (${label})`;
      ghost.style.left = `${e.clientX + 14}px`;
      ghost.style.top = `${e.clientY + 14}px`;
      ghost.hidden = false;
    }
  };

  const onUp = (e: MouseEvent) => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('blur', onBlur);
    ghost?.remove();
    preview?.remove();
    if (started) onDragStateChange?.(false);
    if (!started) return;
    if (!pendingDrop.outside) onDockDrop(pendingDrop.targetId, pendingDrop.zone);
    else if (!seg.undocked) onUndock(e.clientX, e.clientY);
  };
  const onBlur = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('blur', onBlur);
    ghost?.remove();
    preview?.remove();
    if (started) onDragStateChange?.(false);
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('blur', onBlur);
}

function computeDropTarget(
  cx: number, cy: number, draggedId: string,
  bodyEl: HTMLElement, drawerEl: HTMLElement, segmentsEl: HTMLElement, preview: HTMLElement
): { targetId: string | null; zone: DropZone; outside: boolean } {
  const cards = Array.from(segmentsEl.querySelectorAll<HTMLElement>('.scope-segment[data-seg-id]'));
  const hitCard = cards.find((el) => {
    if (el.dataset.segId === draggedId) return false;
    const r = el.getBoundingClientRect();
    return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
  });

  if (hitCard && !bodyEl.hidden) {
    const r = hitCard.getBoundingClientRect();
    const rx = (cx - r.left) / Math.max(1, r.width);
    const ry = (cy - r.top) / Math.max(1, r.height);
    let zone: DropZone = ry < 0.5 ? 'top' : 'bottom';
    if (rx < 0.25) zone = 'left';
    else if (rx > 0.75) zone = 'right';

    const px = zone === 'right' ? r.left + r.width / 2 : r.left;
    const py = zone === 'bottom' ? r.top + r.height / 2 : r.top;
    const pw = zone === 'left' || zone === 'right' ? r.width / 2 : r.width;
    const ph = zone === 'top' || zone === 'bottom' ? r.height / 2 : r.height;
    preview.style.left = `${px}px`; preview.style.top = `${py}px`;
    preview.style.width = `${pw}px`; preview.style.height = `${ph}px`;
    preview.hidden = false;
    return { targetId: hitCard.dataset.segId || null, zone, outside: false };
  }

  const dr = drawerEl.getBoundingClientRect();
  preview.style.left = `${dr.left + 6}px`;
  preview.style.top = `${bodyEl.hidden ? dr.top + 4 : Math.max(dr.top + 38, dr.bottom - 44)}px`;
  preview.style.width = `${Math.max(80, dr.width - 12)}px`;
  preview.style.height = `${bodyEl.hidden ? Math.max(26, dr.height - 8) : 38}px`;
  preview.hidden = false;
  return { targetId: null, zone: 'append', outside: false };
}

export function bindScopeCanvasPan(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  canAltLeftPan: () => boolean,
  onPan: (deltaX: number, deltaY: number, plotWidth: number, plotHeight: number) => void,
  onPanStateChange?: (panning: boolean) => void
): void {
  let active = false;
  let lastX = 0;
  let lastY = 0;

  const stopPan = () => {
    if (!active) return;
    active = false;
    canvas.classList.remove('panning');
    document.body.style.cursor = '';
    onPanStateChange?.(false);
  };

  canvas.addEventListener('auxclick', (e) => {
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { signal });

  canvas.addEventListener('mousedown', (e) => {
    const isMiddle = e.button === 1;
    const isAltLeft = e.button === 0 && e.altKey && canAltLeftPan();
    if (!isMiddle && !isAltLeft) return;
    e.preventDefault();
    e.stopPropagation();
    active = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.classList.add('panning');
    document.body.style.cursor = 'grabbing';
    onPanStateChange?.(true);
  }, { signal });

  window.addEventListener('mousemove', (e) => {
    if (!active) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (dx === 0 && dy === 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0) onPan(dx, dy, rect.width, rect.height);
  }, { signal });

  window.addEventListener('mouseup', stopPan, { signal });
  window.addEventListener('blur', stopPan, { signal });
  signal.addEventListener('abort', stopPan, { once: true });
}
