import type { ContextTarget } from '../canvas/interaction';

export interface ContextMenuCallbacks {
  hasClipboard: () => boolean;
  onEdit: () => void;
  onCopy: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onAddSlider: () => void;
  onWatchOscilloscope: () => void;
  onInfo: () => void;
  onPaste: () => void;
  onAddText: () => void;
}

export function closeContextMenu(): void {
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
    items.push(
      { label: 'Düzenle', action: cb.onEdit },
      { label: 'Kopyala', action: cb.onCopy },
      { label: 'Döndür (90°)', action: cb.onRotate },
      { label: 'Sil', danger: true, action: cb.onDelete },
      { label: 'Sürgü Ekle', action: cb.onAddSlider },
      { label: 'Osiloskopta İzle', action: cb.onWatchOscilloscope },
      { label: 'Bilgi', muted: true, action: cb.onInfo }
    );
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

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctx-item ${item.danger ? 'danger' : ''} ${item.muted ? 'muted' : ''}`;
    btn.textContent = item.label;
    btn.disabled = Boolean(item.disabled);
    btn.addEventListener('click', () => {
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
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };
  const cleanup = () => {
    window.removeEventListener('mousedown', onDown);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('wheel', cleanup);
    menu.remove();
  };
  window.addEventListener('mousedown', onDown);
  window.addEventListener('keydown', onKey);
  window.addEventListener('wheel', cleanup, { passive: true });
}
