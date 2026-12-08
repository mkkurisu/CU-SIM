import { APP_NAME, APP_VERSION } from '../config/app_info';
import { t } from '../i18n';
import type { AppSettings, Language, SymbolStandard, ThemeMode } from '../types/circuit';
import { renderSettingsContent, type SettingsCategoryId } from './settings_sections';

export function openSettingsModal(
  initial: AppSettings,
  onChange: (next: AppSettings) => void
): void {
  document.querySelector('.settings-backdrop')?.remove();

  let settings: AppSettings = { ...initial };
  let draftAccent = settings.accent;
  let activeCat: SettingsCategoryId = 'general';
  let search = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'settings-backdrop';

  const modal = document.createElement('div');
  modal.className = 'settings-modal';
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const close = () => {
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  window.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) close();
  });

  const emitChange = () => {
    onChange({ ...settings });
  };

  const renderBody = () => {
    const l = t(settings.language);
    const cats: Array<{ id: SettingsCategoryId; label: string }> = [
      { id: 'general', label: l.catGeneral },
      { id: 'appearance', label: l.catAppearance },
      { id: 'sim', label: l.catSimPerf },
      { id: 'shortcuts', label: l.catShortcuts },
    ];
    const showAll = search.trim().length > 0;
    const contentHtml = renderSettingsContent(settings, activeCat, search);

    modal.innerHTML = `
      <aside class="settings-sidebar">
        <div class="settings-search-wrap">
          <input type="text" class="props-input" id="sm-search" placeholder="${l.searchSettings}" value="${esc(search)}" />
        </div>
        <nav class="settings-nav">
          ${cats
            .map(
              (c) => `<button type="button" class="settings-nav-item ${!showAll && activeCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`
            )
            .join('')}
        </nav>
        <div class="settings-brand-card">
          <div class="settings-brand-logo" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <rect x="2" y="2" width="24" height="24" rx="6" stroke="currentColor" stroke-width="2"/>
              <path d="M8 14h4l2-5 3 10 2-5h3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div>
            <div class="settings-brand-name">${APP_NAME}</div>
            <div class="settings-brand-ver">${l.versionLabel}: ${APP_VERSION}</div>
          </div>
        </div>
      </aside>
      <main class="settings-main">
        <button type="button" class="settings-close-btn" id="sm-close" data-tooltip="Ayarları Kapat (ESC)">×</button>
        <div class="settings-content">${contentHtml}</div>
      </main>
    `;

    bindEvents();
  };

  const bindEvents = () => {
    modal.querySelector('#sm-close')?.addEventListener('click', close);
    const searchEl = modal.querySelector('#sm-search') as HTMLInputElement | null;
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const pos = searchEl.selectionStart ?? searchEl.value.length;
        search = searchEl.value;
        renderBody();
        const nextEl = modal.querySelector('#sm-search') as HTMLInputElement | null;
        if (nextEl) {
          nextEl.focus();
          nextEl.setSelectionRange(pos, pos);
        }
      });
    }

    modal.querySelectorAll<HTMLButtonElement>('.settings-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.cat as SettingsCategoryId;
        search = '';
        renderBody();
      });
    });

    modal.querySelector('#sm-standard')?.addEventListener('change', (e) => {
      settings.standard = (e.target as HTMLSelectElement).value as SymbolStandard;
      emitChange();
    });
    modal.querySelector('#sm-lang')?.addEventListener('change', (e) => {
      settings.language = (e.target as HTMLSelectElement).value as Language;
      emitChange();
      renderBody();
    });
    modal.querySelector('#sm-theme')?.addEventListener('change', (e) => {
      settings.theme = (e.target as HTMLSelectElement).value as ThemeMode;
      emitChange();
    });
    modal.querySelectorAll<HTMLButtonElement>('.accent-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.accent) {
          settings.accent = btn.dataset.accent;
          draftAccent = btn.dataset.accent;
          emitChange();
          renderBody();
        }
      });
    });
    const customColorEl = modal.querySelector('#sm-accent-custom') as HTMLInputElement | null;
    const previewEl = modal.querySelector('#sm-accent-preview') as HTMLElement | null;
    if (customColorEl) customColorEl.value = draftAccent;
    if (previewEl) previewEl.style.background = draftAccent;
    customColorEl?.addEventListener('input', () => {
      draftAccent = customColorEl.value;
      if (previewEl) previewEl.style.background = draftAccent;
    });
    modal.querySelector('#sm-accent-apply')?.addEventListener('click', () => {
      settings.accent = draftAccent;
      emitChange();
      renderBody();
    });
    modal.querySelector('#sm-vcolor')?.addEventListener('change', (e) => {
      settings.voltageColoring = (e.target as HTMLInputElement).checked;
      emitChange();
    });
    modal.querySelector('#sm-lowopt')?.addEventListener('change', (e) => {
      settings.lowSystemOptimization = (e.target as HTMLInputElement).checked;
      emitChange();
    });
    modal.querySelector('#sm-flow')?.addEventListener('change', (e) => {
      settings.showCurrentFlow = (e.target as HTMLInputElement).checked;
      emitChange();
    });
    modal.querySelector('#sm-elec-assumption')?.addEventListener('change', (e) => {
      settings.electronicAssumption = (e.target as HTMLSelectElement).value === 'realistic' ? 'realistic' : 'ideal';
      emitChange();
    });
    modal.querySelector('#sm-src-dir')?.addEventListener('change', (e) => {
      settings.sourceCurrentDirection = (e.target as HTMLSelectElement).value === 'passive' ? 'passive' : 'generator';
      emitChange();
    });
    modal.querySelector('#sm-mute')?.addEventListener('change', (e) => {
      settings.muted = (e.target as HTMLInputElement).checked;
      emitChange();
    });
  };

  renderBody();
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
