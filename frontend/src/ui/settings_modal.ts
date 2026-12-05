import { APP_NAME, APP_VERSION } from '../config/app_info';
import { t } from '../i18n';
import type { AppSettings, Language, SymbolStandard, ThemeMode } from '../types/circuit';

type CategoryId = 'general' | 'appearance' | 'sim' | 'shortcuts';

const ACCENTS = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#ef4444'];

const SHORTCUTS: Array<[string, string]> = [
  ['ESC', 'Seçim aracına geç / Seçimi temizle'],
  ['W', 'Kablo çizim aracı'],
  ['T', 'Metin notu ekleme aracı'],
  ['R', 'Seçili elemanı 90° döndür'],
  ['Delete / Backspace', 'Seçili eleman veya kabloyu sil'],
  ['Ctrl + Z / Ctrl + Y', 'Geri Al / İleri Al'],
  ['Ctrl + Tık', 'Çoklu seçim (eleman / kablo ekle veya çıkar)'],
  ['Ctrl + C / Ctrl + V', 'Seçimi kopyala / İmlece yapıştır'],
  ['Orta Tık / Space + Sürükle', 'Tuvali kaydır (Pan)'],
  ['Fare Tekerleği', 'Yakınlaştır / Uzaklaştır (Zoom)'],
  ['0', 'Görünümü sıfırla'],
  ['Sürgü Üzerinde Tekerlek', 'Hassas ayar (Shift ile 10× ince)'],
];

export function openSettingsModal(
  initial: AppSettings,
  onChange: (next: AppSettings) => void
): void {
  document.querySelector('.settings-backdrop')?.remove();

  let settings: AppSettings = { ...initial };
  let activeCat: CategoryId = 'general';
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
    const cats: Array<{ id: CategoryId; label: string }> = [
      { id: 'general', label: l.catGeneral },
      { id: 'appearance', label: l.catAppearance },
      { id: 'sim', label: l.catSimPerf },
      { id: 'shortcuts', label: l.catShortcuts },
    ];

    const q = search.trim().toLowerCase();
    const showAll = q.length > 0;
    const match = (text: string) => !showAll || text.toLowerCase().includes(q);

    const generalHtml = `
      <section class="settings-section" data-sec="general">
        <h3>${l.catGeneral}</h3>
        ${
          match(`${l.normTitle} ansi din iec sembol`)
            ? `<div class="settings-row">
                <div><div class="settings-row-title">${l.normTitle}</div>
                <div class="settings-row-desc">Elektromekanik sembol ve sigorta eğri gösterimi (ANSI / DIN / IEC).</div></div>
                <select class="sim-select" id="sm-standard">
                  <option value="ANSI" ${settings.standard === 'ANSI' ? 'selected' : ''}>ANSI / NEMA</option>
                  <option value="DIN" ${settings.standard === 'DIN' ? 'selected' : ''}>DIN</option>
                  <option value="IEC" ${settings.standard === 'IEC' ? 'selected' : ''}>IEC</option>
                </select>
              </div>`
            : ''
        }
        ${
          match(`${l.langTitle} türkçe english dil`)
            ? `<div class="settings-row">
                <div><div class="settings-row-title">${l.langTitle}</div>
                <div class="settings-row-desc">Arayüz ve zaman rölesi etiket dili.</div></div>
                <select class="sim-select" id="sm-lang">
                  <option value="tr" ${settings.language === 'tr' ? 'selected' : ''}>Türkçe</option>
                  <option value="en" ${settings.language === 'en' ? 'selected' : ''}>English</option>
                </select>
              </div>`
            : ''
        }
      </section>`;

    const appearanceHtml = `
      <section class="settings-section" data-sec="appearance">
        <h3>${l.catAppearance}</h3>
        ${
          match(`${l.themeTitle} koyu açık tema dark light`)
            ? `<div class="settings-row">
                <div><div class="settings-row-title">${l.themeTitle}</div>
                <div class="settings-row-desc">Çalışma alanı ve tuval arka plan görünümü.</div></div>
                <select class="sim-select" id="sm-theme">
                  <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>${l.darkTheme}</option>
                  <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>${l.lightTheme}</option>
                </select>
              </div>`
            : ''
        }
        ${
          match(`${l.accentTitle} vurgu renk accent`)
            ? `<div class="settings-row">
                <div><div class="settings-row-title">${l.accentTitle}</div>
                <div class="settings-row-desc">Seçim çerçevesi, aktif buton ve motor vurgu rengi.</div></div>
                <div class="accent-swatches">
                  ${ACCENTS.map(
                    (c) => `<button type="button" class="accent-swatch ${settings.accent === c ? 'active' : ''}" data-accent="${c}" style="background:${c}"></button>`
                  ).join('')}
                  <input type="color" id="sm-accent-custom" value="${settings.accent}" title="Özel Renk" />
                </div>
              </div>`
            : ''
        }
      </section>`;

    const simHtml = `
      <section class="settings-section" data-sec="sim">
        <h3>${l.catSimPerf}</h3>
        ${
          match(`${l.lowSysOpt} düşük sistem optimizasyon sekme performans`)
            ? `<label class="settings-row settings-switch-row">
                <div><div class="settings-row-title">${l.lowSysOpt}</div>
                <div class="settings-row-desc">Başka sekmeye geçildiğinde önceki simülasyonu otomatik duraklatır. Kapalıyken tüm sekmeler arka planda koşar.</div></div>
                <input type="checkbox" class="settings-switch" id="sm-lowopt" ${settings.lowSystemOptimization ? 'checked' : ''} />
              </label>`
            : ''
        }
        ${
          match(`${l.currentFlow} akım gösterimi`)
            ? `<label class="settings-row settings-switch-row">
                <div><div class="settings-row-title">${l.currentFlow}</div>
                <div class="settings-row-desc">Enerjili iletken hatlar üzerinde akım yönü noktalarını gösterir.</div></div>
                <input type="checkbox" class="settings-switch" id="sm-flow" ${settings.showCurrentFlow ? 'checked' : ''} />
              </label>`
            : ''
        }
        ${
          match(`${l.muteSounds} ses mute buzzer`)
            ? `<label class="settings-row settings-switch-row">
                <div><div class="settings-row-title">${l.muteSounds}</div>
                <div class="settings-row-desc">Buzzer sesli ikaz çıkışını susturur.</div></div>
                <input type="checkbox" class="settings-switch" id="sm-mute" ${settings.muted ? 'checked' : ''} />
              </label>`
            : ''
        }
      </section>`;

    const shortcutsHtml = `
      <section class="settings-section" data-sec="shortcuts">
        <h3>${l.catShortcuts}</h3>
        <div class="shortcuts-grid">
          ${SHORTCUTS.filter(([k, d]) => match(`${k} ${d}`))
            .map(([k, d]) => `<div class="shortcut-row"><kbd>${k}</kbd><span>${d}</span></div>`)
            .join('')}
        </div>
      </section>`;

    const contentHtml = showAll
      ? `${generalHtml}${appearanceHtml}${simHtml}${shortcutsHtml}`
      : activeCat === 'general'
      ? generalHtml
      : activeCat === 'appearance'
      ? appearanceHtml
      : activeCat === 'sim'
      ? simHtml
      : shortcutsHtml;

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
        <button type="button" class="settings-close-btn" id="sm-close" title="Kapat">×</button>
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
        activeCat = btn.dataset.cat as CategoryId;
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
          emitChange();
          renderBody();
        }
      });
    });
    modal.querySelector('#sm-accent-custom')?.addEventListener('input', (e) => {
      settings.accent = (e.target as HTMLInputElement).value;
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
