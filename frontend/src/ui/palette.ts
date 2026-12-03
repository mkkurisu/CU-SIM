import { PALETTE_ITEMS } from '../canvas/symbols';
import type { PaletteItem } from '../types/circuit';

export function renderPalette(
  container: HTMLElement,
  onQuickAdd: (item: PaletteItem) => void
): void {
  container.innerHTML = `
    <h3>Eleman Paleti</h3>
    <div class="palette-list"></div>
    <div class="palette-hints">
      <div><strong>W / Kablo:</strong> Dik kablo çiz</div>
      <div><strong>Orta Tık / Space:</strong> Kaydır (Pan)</div>
      <div><strong>Sağ Tık (Eleman):</strong> Özellikler</div>
      <div><strong>Ctrl+C / V:</strong> Kopyala / Yapıştır</div>
      <div><strong>R / Del / ESC:</strong> Döndür / Sil / Seçim</div>
    </div>
  `;

  const list = container.querySelector('.palette-list') as HTMLElement;
  for (const item of PALETTE_ITEMS) {
    const el = document.createElement('div');
    el.className = 'palette-item';
    el.draggable = true;
    el.innerHTML = `
      <div class="palette-item-title">${item.title}</div>
      <div class="palette-item-sub">${item.subtitle}</div>
    `;
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('text/plain', item.type);
    });
    el.addEventListener('dblclick', () => onQuickAdd(item));
    list.appendChild(el);
  }
}
