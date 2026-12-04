import type { ContextTarget } from '../canvas/interaction';

export interface ContextMenuCallbacks {
  hasClipboard: () => boolean;
  isRunning?: () => boolean;
  onEdit: () => void;
  onCopy: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onAddSlider: () => void;
  onWatchOscilloscope: () => void;
  onSetLimitMode?: (mode: 'momentary' | 'latching') => void;
  onInfo: () => void;
  onPaste: () => void;
  onAddText: () => void;
}

let activeCleanup: (() => void) | null = null;

export function closeContextMenu(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  document.querySelector('.context-menu')?.remove();
}

export function openContextMenu(
  target: ContextTarget,
  clientX: number,
  clientY: number,
  cb: ContextMenuCallbacks
): void {
  closeContextMenu();

  const locked = cb.isRunning?.() ?? false;
  const menu = document.createElement('div');
  menu.className = 'context-menu';

  const items: Array<{ label: string; disabled?: boolean; muted?: boolean; danger?: boolean; action: () => void }> = [];

  if (target.kind === 'component') {
    items.push(
      { label: 'Düzenle', disabled: locked, action: cb.onEdit },
      { label: 'Kopyala', disabled: locked, action: cb.onCopy },
      { label: 'Döndür (90°)', disabled: locked, action: cb.onRotate },
      { label: 'Sil', disabled: locked, danger: true, action: cb.onDelete },
      { label: 'Sürgü Ekle', disabled: locked, action: cb.onAddSlider },
      { label: 'Osiloskopta İzle', action: cb.onWatchOscilloscope },
      { label: 'Bilgi', muted: true, action: cb.onInfo }
    );
    if (target.comp.type === 'limit_switch' && cb.onSetLimitMode) {
      const mode = target.comp.props?.actuationMode === 'latching' ? 'latching' : 'momentary';
      const setMode = cb.onSetLimitMode;
      items.splice(5, 0,
        { label: `${mode === 'momentary' ? '●' : '○'} Yaylı (Momentary)`, action: () => setMode('momentary') },
        { label: `${mode === 'latching' ? '●' : '○'} Kalıcı (Latching)`, action: () => setMode('latching') }
      );
    }
  } else if (target.kind === 'wire') {
    items.push(
      { label: 'Kopyala', disabled: locked, action: cb.onCopy },
      { label: 'Sil', disabled: locked, danger: true, action: cb.onDelete },
      { label: 'Osiloskopta İzle', action: cb.onWatchOscilloscope }
    );
  } else {
    const canPaste = !locked && cb.hasClipboard();
    items.push(
      { label: 'Yapıştır', disabled: !canPaste, action: cb.onPaste },
      { label: 'Metin', disabled: locked, action: cb.onAddText }
    );
  }

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('mousedown', onDown);
    window.removeEventListener('contextmenu', onOutsideContext);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('wheel', cleanup);
    menu.remove();
    if (activeCleanup === cleanup) activeCleanup = null;
  };
  activeCleanup = cleanup;

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctx-item ${item.danger ? 'danger' : ''} ${item.muted ? 'muted' : ''}`;
    btn.textContent = item.label;
    btn.disabled = Boolean(item.disabled);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      cleanup();
      if (!item.disabled) item.action();
    });
    menu.appendChild(btn);
  }

  document.body.appendChild(menu);

  const mw = menu.offsetWidth || 180;
  const mh = menu.offsetHeight || 160;
  menu.style.left = `${Math.min(window.innerWidth - mw - 8, Math.max(8, clientX))}px`;
  menu.style.top = `${Math.min(window.innerHeight - mh - 8, Math.max(8, clientY))}px`;

  const onDown = (e: MouseEvent) => {
    if (!menu.contains(e.target as Node)) cleanup();
  };
  const onOutsideContext = (e: MouseEvent) => {
    if (!menu.contains(e.target as Node)) cleanup();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };

  window.setTimeout(() => {
    if (closed) return;
    window.addEventListener('mousedown', onDown);
    window.addEventListener('contextmenu', onOutsideContext);
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', cleanup, { passive: true });
  }, 0);
}
