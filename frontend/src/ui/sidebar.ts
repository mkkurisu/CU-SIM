import { PALETTE_ITEMS } from '../canvas/symbols';
import { t } from '../i18n';
import { loadFavorites, reorderFavorite, toggleFavorite } from '../services/favorites_store';
import type { AppSettings, Component, ModuleId, PaletteCategory, PaletteItem } from '../types/circuit';
import { renderSlidersTab } from './sliders';

const CATEGORIES: Array<{ id: PaletteCategory; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'favorites', label: '★ Favoriler' },
  { id: 'sources', label: 'Güç Kaynakları' },
  { id: 'buttons', label: 'Butonlar' },
  { id: 'coils', label: 'Bobinler' },
  { id: 'contacts', label: 'Kontaklar' },
  { id: 'protection', label: 'Koruma' },
  { id: 'passive', label: 'Pasif Elemanlar' },
  { id: 'active', label: 'Aktif Elemanlar' },
  { id: 'power', label: 'Güç Elektroniği' },
  { id: 'analog', label: 'Analog & Entegreler' },
  { id: 'transformers', label: 'Transformatörler' },
  { id: 'measurement', label: 'Ölçüm Elemanları' },
];

export interface SidebarCallbacks {
  onQuickAdd: (item: PaletteItem) => void;
  onCollapseChange: (collapsed: boolean) => void;
  getComponents: () => Component[];
  onSliderChange: (compId: string, key: string, value: number) => void;
  onSliderRemove: (compId: string, key: string) => void;
}

export class Sidebar {
  private root: HTMLElement;
  private expandBtn: HTMLButtonElement;
  private moduleId: ModuleId;
  private settings: AppSettings;
  private callbacks: SidebarCallbacks;
  private activeTab: 'palette' | 'sliders' = 'palette';
  private searchQuery = '';
  private category: PaletteCategory = 'all';
  private favorites: string[] = [];
  private dragFavType: string | null = null;

  constructor(
    root: HTMLElement,
    expandBtn: HTMLButtonElement,
    moduleId: ModuleId,
    initialSettings: AppSettings,
    callbacks: SidebarCallbacks
  ) {
    this.root = root;
    this.expandBtn = expandBtn;
    this.moduleId = moduleId;
    this.favorites = loadFavorites(moduleId);
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.expandBtn.addEventListener('click', () => this.setCollapsed(false));
    this.render();
  }

  setSettings(next: AppSettings): void {
    this.settings = { ...next };
    this.render();
  }

  refreshSliders(): void {
    if (this.activeTab === 'sliders') {
      const body = this.root.querySelector('#sidebar-body') as HTMLElement | null;
      if (body) {
        body.innerHTML = '';
        renderSlidersTab(body, this.callbacks.getComponents(), this.callbacks.onSliderChange, this.callbacks.onSliderRemove);
      }
    }
  }

  setCollapsed(collapsed: boolean): void {
    this.root.classList.toggle('collapsed', collapsed);
    this.expandBtn.hidden = !collapsed;
    this.callbacks.onCollapseChange(collapsed);
  }

  private render(): void {
    const labels = t(this.settings.language);
    this.root.innerHTML = `
      <div class="sidebar-header">
        <div class="sidebar-tabs">
          <button class="sidebar-tab ${this.activeTab === 'palette' ? 'active' : ''}" id="tab-palette" data-tooltip="Devre elemanları paleti">
            ${labels.paletteTab}
          </button>
          <button class="sidebar-tab ${this.activeTab === 'sliders' ? 'active' : ''}" id="tab-sliders" data-tooltip="Canlı parametre sürgüleri (Fare tekerleği destekli)">
            ${labels.slidersTab}
          </button>
        </div>
        <button class="sidebar-collapse-btn" id="btn-collapse" data-tooltip="Sol Paneli Gizle">«</button>
      </div>
      <div class="sidebar-body" id="sidebar-body"></div>
    `;

    this.root.querySelector('#tab-palette')?.addEventListener('click', () => {
      this.activeTab = 'palette';
      this.render();
    });
    this.root.querySelector('#tab-sliders')?.addEventListener('click', () => {
      this.activeTab = 'sliders';
      this.render();
    });
    this.root.querySelector('#btn-collapse')?.addEventListener('click', () => this.setCollapsed(true));

    const body = this.root.querySelector('#sidebar-body') as HTMLElement;
    if (this.activeTab === 'palette') {
      this.renderPaletteTab(body);
    } else {
      renderSlidersTab(body, this.callbacks.getComponents(), this.callbacks.onSliderChange, this.callbacks.onSliderRemove);
    }
  }

  private renderPaletteTab(body: HTMLElement): void {
    const labels = t(this.settings.language);
    const filters = document.createElement('div');
    filters.className = 'palette-filters';
    const modCats = new Set(PALETTE_ITEMS.filter((i) => i.modules.includes(this.moduleId)).map((i) => i.category));
    filters.innerHTML = `
      <input class="props-input" id="palette-search" type="text" placeholder="Eleman ara..." value="${esc(this.searchQuery)}" />
      <select class="sim-select" id="palette-cat">
        ${CATEGORIES.filter((c) => c.id === 'all' || c.id === 'favorites' || modCats.has(c.id))
          .map((c) => {
            const lbl =
              c.id === 'favorites'
                ? labels.favoritesCat
                : c.id === 'buttons' && this.moduleId === 'electronics'
                ? 'Anahtarlar'
                : c.label;
            return `<option value="${c.id}" ${this.category === c.id ? 'selected' : ''}>${lbl}</option>`;
          })
          .join('')}
      </select>
    `;
    body.appendChild(filters);

    const list = document.createElement('div');
    list.className = 'palette-list';
    body.appendChild(list);

    const renderList = () => {
      list.innerHTML = '';
      const q = this.searchQuery.trim().toLowerCase();
      const filtered = this.getFilteredItems(q);

      if (filtered.length === 0) {
        list.innerHTML = `<div class="palette-empty">${
          this.category === 'favorites'
            ? 'Henüz favori eleman eklenmedi.<br/>Kart sağ üstündeki ★ simgesine tıklayın.'
            : 'Bu modül/filtrede eleman bulunamadı.'
        }</div>`;
        return;
      }

      for (const item of filtered) {
        const favIdx = this.favorites.indexOf(item.type);
        const isFav = favIdx >= 0;
        const isFavView = this.category === 'favorites';

        const el = document.createElement('div');
        el.className = `palette-item ${isFavView ? 'is-fav-view' : ''}`;
        el.draggable = true;
        el.dataset.type = item.type;
        el.setAttribute('data-tooltip', `${item.title} — ${item.subtitle} • Tuvale sürükle veya çift tıkla`);
        el.innerHTML = `
          <div class="palette-item-main">
            <div class="palette-item-title">${esc(item.title)}</div>
            <div class="palette-item-sub">${esc(item.subtitle)}</div>
          </div>
          <div class="palette-item-controls">
            <button type="button" class="palette-star ${isFav ? 'active' : ''}" data-tooltip="${isFav ? 'Favoriden Çıkar' : 'Favoriye Ekle'}">
              <svg viewBox="0 0 24 24" class="palette-star-svg" aria-hidden="true">
                <path d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.2l-5.9 3.1 1.2-6.6L2.5 9.1l6.6-.9z"/>
              </svg>
            </button>
            ${
              isFavView
                ? '<span class="palette-drag-handle" draggable="true" data-tooltip="Sürükle-Bırak Sırala">||</span>'
                : ''
            }
          </div>
        `;

        el.querySelector('.palette-star')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.favorites = toggleFavorite(this.moduleId, this.favorites, item.type);
          renderList();
        });

        const handle = el.querySelector('.palette-drag-handle') as HTMLElement | null;
        if (handle) {
          handle.addEventListener('dragstart', (e) => {
            e.stopPropagation();
            this.dragFavType = item.type;
            e.dataTransfer?.setData('application/x-cu-ecad-fav', item.type);
          });
          handle.addEventListener('dragend', () => { this.dragFavType = null; });
        }

        el.addEventListener('dragstart', (e) => {
          if (this.dragFavType) return;
          e.dataTransfer?.setData('text/plain', item.type);
        });
        el.addEventListener('dblclick', () => this.callbacks.onQuickAdd(item));

        if (isFavView) {
          el.addEventListener('dragover', (e) => {
            if (!this.dragFavType || this.dragFavType === item.type) return;
            e.preventDefault();
            el.classList.add('drag-over');
          });
          el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
          el.addEventListener('drop', (e) => {
            el.classList.remove('drag-over');
            if (!this.dragFavType || this.dragFavType === item.type) return;
            e.preventDefault();
            this.favorites = reorderFavorite(this.moduleId, this.favorites, this.dragFavType, item.type);
            this.dragFavType = null;
            renderList();
          });
        }

        list.appendChild(el);
      }
    };

    filters.querySelector('#palette-search')?.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      renderList();
    });
    filters.querySelector('#palette-cat')?.addEventListener('change', (e) => {
      this.category = (e.target as HTMLSelectElement).value as PaletteCategory;
      renderList();
    });

    renderList();

    const hints = document.createElement('div');
    hints.className = 'palette-hints';
    hints.innerHTML = `
      <div><strong>W / Sürükle:</strong> Kablo çiz</div>
      <div><strong>Orta Tık / Space:</strong> Kaydır (Pan)</div>
      <div><strong>Sağ Tık:</strong> Bağlam Menüsü • <strong>R / Del:</strong> Döndür / Sil</div>
    `;
    body.appendChild(hints);
  }

  private getFilteredItems(q: string): PaletteItem[] {
    if (this.category === 'favorites') {
      const byType = new Map(PALETTE_ITEMS.map((i) => [i.type, i]));
      return this.favorites
        .map((type) => byType.get(type))
        .filter((item): item is PaletteItem => {
          if (!item || !item.modules.includes(this.moduleId)) return false;
          if (q && !item.title.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) return false;
          return true;
        });
    }
    return PALETTE_ITEMS.filter((item) => {
      if (!item.modules.includes(this.moduleId)) return false;
      if (this.category !== 'all' && item.category !== this.category) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) return false;
      return true;
    });
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
