import { t } from '../i18n';
import type { Language, ModuleId } from '../types/circuit';
import { openNewTabModal } from './new_tab_modal';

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

export class TabBar {
  private container: HTMLElement;
  private actions: TabBarActions;
  private lang: Language = 'tr';
  private activeId = 'start';
  private items: TabBarItem[] = [];
  private lastRenderKey = '';

  constructor(container: HTMLElement, lang: Language, actions: TabBarActions) {
    this.container = container;
    this.lang = lang;
    this.actions = actions;
    this.render();
  }

  update(activeId: string, items: TabBarItem[], lang: Language): void {
    const key = `${activeId}|${lang}|${items
      .map((i) => `${i.id}:${i.title}:${i.dirty ? 1 : 0}:${i.running ? 1 : 0}`)
      .join(',')}`;
    if (key === this.lastRenderKey) return;
    this.lastRenderKey = key;
    this.activeId = activeId;
    this.items = items;
    this.lang = lang;
    this.render();
  }

  private render(): void {
    const l = t(this.lang);
    const showAdd = this.activeId !== 'start' && this.items.length > 0;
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
        ${
          showAdd
            ? `<div class="tab-add-wrap">
                <button type="button" class="tab-add-btn" id="tab-add-btn" title="Yeni Sekme">+</button>
              </div>`
            : ''
        }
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
      openNewTabModal((mod) => this.actions.onNewModule(mod));
    });
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
