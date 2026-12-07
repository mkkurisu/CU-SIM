import type { ContextTarget } from '../canvas/interaction';
import { getSliderDefs } from './sliders';

export interface ContextMenuCallbacks {
  hasClipboard: () => boolean;
  onEdit: () => void;
  onCopy: () => void;
  onRotate: () => void;
  onFlipX?: () => void;
  onFlipY?: () => void;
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

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  const items: Array<{ label: string; disabled?: boolean; muted?: boolean; danger?: boolean; action: () => void }> = [];

  if (target.kind === 'component') {
    if (target.comp.type === 'text_note') {
      items.push(
        { label: 'Düzenle', action: cb.onEdit },
        { label: 'Kopyala', action: cb.onCopy },
        { label: 'Döndür (90°)', action: cb.onRotate },
        ...(cb.onFlipX ? [{ label: 'Yatay Aynala (X)', action: cb.onFlipX }] : []),
        ...(cb.onFlipY ? [{ label: 'Dikey Aynala (Y)', action: cb.onFlipY }] : []),
        { label: 'Sil', danger: true, action: cb.onDelete }
      );
    } else {
      items.push(
        { label: 'Düzenle', action: cb.onEdit },
        { label: 'Kopyala', action: cb.onCopy },
        { label: 'Döndür (90°)', action: cb.onRotate },
        ...(cb.onFlipX ? [{ label: 'Yatay Aynala (X)', action: cb.onFlipX }] : []),
        ...(cb.onFlipY ? [{ label: 'Dikey Aynala (Y)', action: cb.onFlipY }] : []),
        { label: 'Sil', danger: true, action: cb.onDelete }
      );
      if (getSliderDefs(target.comp).length > 0) {
        items.push({ label: 'Sürgü Ekle', action: cb.onAddSlider });
      }
      if (target.comp.type === 'limit_switch' && cb.onSetLimitMode) {
        const mode = target.comp.props?.actuationMode === 'latching' ? 'latching' : 'momentary';
        const setMode = cb.onSetLimitMode;
        items.push(
          { label: `${mode === 'momentary' ? '●' : '○'} Yaylı (Momentary)`, action: () => setMode('momentary') },
          { label: `${mode === 'latching' ? '●' : '○'} Kalıcı (Latching)`, action: () => setMode('latching') }
        );
      }
      items.push(
        { label: 'Osiloskopta İzle', action: cb.onWatchOscilloscope },
        { label: 'Bilgi', muted: true, action: cb.onInfo }
      );
    }
  } else if (target.kind === 'wire') {
    items.push(
      { label: 'Kopyala', action: cb.onCopy },
      { label: 'Sil', danger: true, action: cb.onDelete },
      { label: 'Osiloskopta İzle', action: cb.onWatchOscilloscope }
    );
  } else {
    const canPaste = cb.hasClipboard();
    items.push(
      { label: 'Yapıştır', disabled: !canPaste, action: cb.onPaste },
      { label: 'Metin', action: cb.onAddText }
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
