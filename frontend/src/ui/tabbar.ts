import { t } from '../i18n';
import type { Language, ModuleId } from '../types/circuit';

export interface TabBarItem {
  id: string;
  title: string;
  dirty: boolean;
  running: boolean;
}

export interface TabBarActions {
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewModule: (moduleId: ModuleId) => void;
}

const MODULE_OPTIONS: Array<{ id: ModuleId; label: string }> = [
  { id: 'electromechanical', label: 'Elektromekanik Kumanda' },
  { id: 'electronics', label: 'Elektrik-Elektronik' },
  { id: 'plc', label: 'Sanal PLC' },
  { id: 'hybrid', label: 'Hibrit Proje' },
  { id: 'tutorial', label: 'Eğitim & Müfredat' },
];

export class TabBar {
  private container: HTMLElement;
  private actions: TabBarActions;
  private lang: Language = 'tr';
  private activeId = 'start';
  private items: TabBarItem[] = [];
  private addOpen = false;
  private ac = new AbortController();

  constructor(container: HTMLElement, lang: Language, actions: TabBarActions) {
    this.container = container;
    this.lang = lang;
    this.actions = actions;
    window.addEventListener('click', () => {
      if (this.addOpen) {
        this.addOpen = false;
        this.syncAddMenu();
      }
    }, { signal: this.ac.signal });
    this.render();
  }

  destroy(): void {
    this.ac.abort();
  }

  update(activeId: string, items: TabBarItem[], lang: Language): void {
    this.activeId = activeId;
    this.items = items;
    this.lang = lang;
    this.render();
  }

  private syncAddMenu(): void {
    const menu = this.container.querySelector('#tab-add-menu') as HTMLElement | null;
    if (menu) menu.hidden = !this.addOpen;
  }

  private render(): void {
    const l = t(this.lang);
    this.container.innerHTML = `
      <div class="tabbar-strip">
        <button type="button" class="tab-item tab-pinned ${this.activeId === 'start' ? 'active' : ''}" data-tab="start">
          <span class="tab-title">⌂ ${esc(l.startTab)}</span>
        </button>
        ${this.items
          .map(
            (item) => `
          <div class="tab-item ${this.activeId === item.id ? 'active' : ''}" data-tab="${esc(item.id)}">
            ${item.running ? '<span class="tab-run-dot" title="Çalışıyor"></span>' : ''}
            <span class="tab-title">${esc(item.title)}${item.dirty ? ' •' : ''}</span>
            <button type="button" class="tab-close" data-close="${esc(item.id)}" title="Kapat">×</button>
          </div>`
          )
          .join('')}
        <div class="tab-add-wrap">
          <button type="button" class="tab-add-btn" id="tab-add-btn" title="Yeni Sekme">+</button>
          <div class="menu-dropdown tab-add-menu" id="tab-add-menu" hidden>
            ${MODULE_OPTIONS.map(
              (m) => `<button type="button" class="menu-item" data-new-mod="${m.id}">${esc(m.label)}</button>`
            ).join('')}
          </div>
        </div>
      </div>
    `;

    this.container.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.tab-close')) return;
        const id = el.dataset.tab;
        if (id) this.actions.onSelectTab(id);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.close;
        if (id) this.actions.onCloseTab(id);
      });
    });

    this.container.querySelector('#tab-add-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.addOpen = !this.addOpen;
      this.syncAddMenu();
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-new-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.addOpen = false;
        this.syncAddMenu();
        const mod = btn.dataset.newMod as ModuleId | undefined;
        if (mod) this.actions.onNewModule(mod);
      });
    });

    this.syncAddMenu();
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
