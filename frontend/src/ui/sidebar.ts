import { PALETTE_ITEMS } from '../canvas/symbols';
import { t } from '../i18n';
import type {
  AppSettings,
  Component,
  Language,
  ModuleId,
  PaletteCategory,
  PaletteItem,
  SymbolStandard,
  ThemeMode,
} from '../types/circuit';
import { renderSlidersTab } from './sliders';

const ACCENTS = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#ef4444'];

const CATEGORIES: Array<{ id: PaletteCategory; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'sources', label: 'Güç Kaynakları' },
  { id: 'buttons', label: 'Butonlar' },
  { id: 'coils', label: 'Bobinler' },
  { id: 'contacts', label: 'Kontaklar' },
  { id: 'protection', label: 'Koruma' },
  { id: 'passive', label: 'Pasif Elemanlar' },
  { id: 'active', label: 'Aktif Elemanlar' },
  { id: 'measurement', label: 'Ölçüm Elemanları' },
];

export interface SidebarCallbacks {
  onQuickAdd: (item: PaletteItem) => void;
  onSettingsChange: (next: AppSettings) => void;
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
  private activeTab: 'palette' | 'sliders' | 'settings' = 'palette';
  private searchQuery = '';
  private category: PaletteCategory = 'all';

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
          <button class="sidebar-tab ${this.activeTab === 'palette' ? 'active' : ''}" id="tab-palette">
            ${labels.paletteTab}
          </button>
          <button class="sidebar-tab ${this.activeTab === 'sliders' ? 'active' : ''}" id="tab-sliders">
            ${labels.slidersTab}
          </button>
          <button class="sidebar-tab ${this.activeTab === 'settings' ? 'active' : ''}" id="tab-settings">
            ${labels.settingsTab}
          </button>
        </div>
        <button class="sidebar-collapse-btn" id="btn-collapse" title="Paneli Gizle">«</button>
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
    this.root.querySelector('#tab-settings')?.addEventListener('click', () => {
      this.activeTab = 'settings';
      this.render();
    });
    this.root.querySelector('#btn-collapse')?.addEventListener('click', () => this.setCollapsed(true));

    const body = this.root.querySelector('#sidebar-body') as HTMLElement;
    if (this.activeTab === 'palette') this.renderPaletteTab(body);
    else if (this.activeTab === 'sliders') {
      renderSlidersTab(body, this.callbacks.getComponents(), this.callbacks.onSliderChange, this.callbacks.onSliderRemove);
    } else this.renderSettingsTab(body);
  }

  private renderPaletteTab(body: HTMLElement): void {
    const filters = document.createElement('div');
    filters.className = 'palette-filters';
    filters.innerHTML = `
      <input class="props-input" id="palette-search" type="text" placeholder="Eleman ara..." value="${this.searchQuery}" />
      <select class="sim-select" id="palette-cat">
        ${CATEGORIES.map(
          (c) => `<option value="${c.id}" ${this.category === c.id ? 'selected' : ''}>${c.label}</option>`
        ).join('')}
      </select>
    `;
    body.appendChild(filters);

    const list = document.createElement('div');
    list.className = 'palette-list';
    body.appendChild(list);

    const renderList = () => {
      list.innerHTML = '';
      const q = this.searchQuery.trim().toLowerCase();
      const filtered = PALETTE_ITEMS.filter((item) => {
        if (!item.modules.includes(this.moduleId)) return false;
        if (this.category !== 'all' && item.category !== this.category) return false;
        if (q && !item.title.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) return false;
        return true;
      });

      if (filtered.length === 0) {
        list.innerHTML = '<div class="palette-empty">Bu modül/filtrede eleman bulunamadı.</div>';
        return;
      }

      for (const item of filtered) {
        const el = document.createElement('div');
        el.className = 'palette-item';
        el.draggable = true;
        el.innerHTML = `
          <div class="palette-item-title">${item.title}</div>
          <div class="palette-item-sub">${item.subtitle}</div>
        `;
        el.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', item.type));
        el.addEventListener('dblclick', () => this.callbacks.onQuickAdd(item));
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
      <div><strong>Sağ Tık:</strong> Özellikler • <strong>Ctrl+V:</strong> İmlece Yapıştır</div>
    `;
    body.appendChild(hints);
  }

  private renderSettingsTab(body: HTMLElement): void {
    const labels = t(this.settings.language);
    body.innerHTML = `
      <div class="settings-panel">
        <div class="settings-group">
          <label>${labels.normTitle}</label>
          <select class="sim-select" id="set-standard">
            <option value="ANSI" ${this.settings.standard === 'ANSI' ? 'selected' : ''}>Amerikan (ANSI/NEMA)</option>
            <option value="DIN" ${this.settings.standard === 'DIN' ? 'selected' : ''}>Alman (DIN)</option>
            <option value="IEC" ${this.settings.standard === 'IEC' ? 'selected' : ''}>Uluslararası (IEC)</option>
          </select>
        </div>
        <div class="settings-group">
          <label>${labels.langTitle}</label>
          <select class="sim-select" id="set-lang">
            <option value="tr" ${this.settings.language === 'tr' ? 'selected' : ''}>Türkçe</option>
            <option value="en" ${this.settings.language === 'en' ? 'selected' : ''}>English</option>
          </select>
        </div>
        <div class="settings-group">
          <label>${labels.themeTitle}</label>
          <select class="sim-select" id="set-theme">
            <option value="dark" ${this.settings.theme === 'dark' ? 'selected' : ''}>${labels.darkTheme}</option>
            <option value="light" ${this.settings.theme === 'light' ? 'selected' : ''}>${labels.lightTheme}</option>
          </select>
        </div>
        <div class="settings-group">
          <label>${labels.accentTitle}</label>
          <div class="accent-swatches">
            ${ACCENTS.map(
              (c) => `<button class="accent-swatch ${this.settings.accent === c ? 'active' : ''}" data-accent="${c}" style="background:${c}"></button>`
            ).join('')}
          </div>
        </div>
        <label class="settings-toggle">
          <input type="checkbox" id="set-flow" ${this.settings.showCurrentFlow ? 'checked' : ''} />
          <span>${labels.currentFlow}</span>
        </label>
        <label class="settings-toggle">
          <input type="checkbox" id="set-mute" ${this.settings.muted ? 'checked' : ''} />
          <span>${labels.muteSounds}</span>
        </label>
      </div>
    `;

    body.querySelector('#set-standard')?.addEventListener('change', (e) => {
      this.settings.standard = (e.target as HTMLSelectElement).value as SymbolStandard;
      this.callbacks.onSettingsChange({ ...this.settings });
    });
    body.querySelector('#set-lang')?.addEventListener('change', (e) => {
      this.settings.language = (e.target as HTMLSelectElement).value as Language;
      this.callbacks.onSettingsChange({ ...this.settings });
      this.render();
    });
    body.querySelector('#set-theme')?.addEventListener('change', (e) => {
      this.settings.theme = (e.target as HTMLSelectElement).value as ThemeMode;
      this.callbacks.onSettingsChange({ ...this.settings });
    });
    body.querySelector('#set-flow')?.addEventListener('change', (e) => {
      this.settings.showCurrentFlow = (e.target as HTMLInputElement).checked;
      this.callbacks.onSettingsChange({ ...this.settings });
    });
    body.querySelector('#set-mute')?.addEventListener('change', (e) => {
      this.settings.muted = (e.target as HTMLInputElement).checked;
      this.callbacks.onSettingsChange({ ...this.settings });
    });
    body.querySelectorAll<HTMLButtonElement>('.accent-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = btn.dataset.accent;
        if (c) {
          this.settings.accent = c;
          this.callbacks.onSettingsChange({ ...this.settings });
          this.render();
        }
      });
    });
  }
}
