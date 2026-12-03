import { PALETTE_ITEMS } from '../canvas/symbols';
import { t } from '../i18n';
import type {
  AppSettings,
  Language,
  PaletteItem,
  SymbolStandard,
  ThemeMode,
} from '../types/circuit';

const ACCENTS = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#ef4444'];

export interface SidebarCallbacks {
  onQuickAdd: (item: PaletteItem) => void;
  onSettingsChange: (next: AppSettings) => void;
  onCollapseChange: (collapsed: boolean) => void;
}

export class Sidebar {
  private root: HTMLElement;
  private expandBtn: HTMLButtonElement;
  private settings: AppSettings;
  private callbacks: SidebarCallbacks;
  private activeTab: 'palette' | 'settings' = 'palette';

  constructor(
    root: HTMLElement,
    expandBtn: HTMLButtonElement,
    initialSettings: AppSettings,
    callbacks: SidebarCallbacks
  ) {
    this.root = root;
    this.expandBtn = expandBtn;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.expandBtn.addEventListener('click', () => this.setCollapsed(false));
    this.render();
  }

  setSettings(next: AppSettings): void {
    this.settings = { ...next };
    this.render();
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
    this.root.querySelector('#tab-settings')?.addEventListener('click', () => {
      this.activeTab = 'settings';
      this.render();
    });
    this.root.querySelector('#btn-collapse')?.addEventListener('click', () => {
      this.setCollapsed(true);
    });

    const body = this.root.querySelector('#sidebar-body') as HTMLElement;
    if (this.activeTab === 'palette') {
      this.renderPaletteTab(body);
    } else {
      this.renderSettingsTab(body);
    }
  }

  private renderPaletteTab(body: HTMLElement): void {
    const list = document.createElement('div');
    list.className = 'palette-list';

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
      el.addEventListener('dblclick', () => this.callbacks.onQuickAdd(item));
      list.appendChild(el);
    }
    body.appendChild(list);

    const hints = document.createElement('div');
    hints.className = 'palette-hints';
    hints.innerHTML = `
      <div><strong>W / Kablo:</strong> Dik kablo çiz</div>
      <div><strong>Orta Tık / Space:</strong> Kaydır (Pan)</div>
      <div><strong>Sağ Tık (Eleman):</strong> Özellikler</div>
      <div><strong>Ctrl+C / V:</strong> Kopyala / Yapıştır</div>
      <div><strong>R / Del / ESC:</strong> Döndür / Sil / Seçim</div>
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
              (c) => `
              <button class="accent-swatch ${this.settings.accent === c ? 'active' : ''}"
                data-accent="${c}" style="background:${c}"></button>`
            ).join('')}
          </div>
        </div>

        <label class="settings-toggle">
          <input type="checkbox" id="set-flow" ${this.settings.showCurrentFlow ? 'checked' : ''} />
          <span>${labels.currentFlow}</span>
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
