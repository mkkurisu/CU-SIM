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
  private lastScrolledActiveId = '';

  constructor(container: HTMLElement, lang: Language, actions: TabBarActions) {
    this.container = container;
    this.lang = lang;
    this.actions = actions;
    this.container.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        const strip = this.container.querySelector('.tabbar-strip') as HTMLElement | null;
        if (!strip) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          strip.scrollLeft += delta;
        }
      },
      { passive: false }
    );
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
    const prevStrip = this.container.querySelector('.tabbar-strip') as HTMLElement | null;
    const prevScrollLeft = prevStrip ? prevStrip.scrollLeft : 0;
    const activeChanged = this.lastScrolledActiveId !== this.activeId;
    this.lastScrolledActiveId = this.activeId;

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
            ${item.running ? '<span class="tab-run-dot" data-tooltip="Simülasyon Çalışıyor"></span>' : ''}
            <span class="tab-title">${esc(item.title)}${item.dirty ? ' •' : ''}</span>
            <button type="button" class="tab-close" data-close="${esc(item.id)}" data-tooltip="Sekmeyi Kapat">×</button>
          </div>`
          )
          .join('')}
        ${
          showAdd
            ? `<div class="tab-add-wrap">
                <button type="button" class="tab-add-btn" id="tab-add-btn" data-tooltip="Yeni Modül Sekmesi Aç">+</button>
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

    const nextStrip = this.container.querySelector('.tabbar-strip') as HTMLElement | null;
    if (nextStrip) {
      nextStrip.scrollLeft = prevScrollLeft;
      if (activeChanged) {
        const activeEl = nextStrip.querySelector('.tab-item.active') as HTMLElement | null;
        if (activeEl) {
          requestAnimationFrame(() => {
            activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
          });
        }
      }
    }
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
