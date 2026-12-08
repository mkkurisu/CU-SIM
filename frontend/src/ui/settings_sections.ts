import { t } from '../i18n';
import type { AppSettings } from '../types/circuit';

export type SettingsCategoryId = 'general' | 'appearance' | 'sim' | 'shortcuts';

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

export function renderSettingsContent(
  settings: AppSettings,
  activeCat: SettingsCategoryId,
  search: string
): string {
  const l = t(settings.language);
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
                <input type="color" id="sm-accent-custom" value="${settings.accent}" data-tooltip="Özel vurgu rengi seçin, ardından Uygula butonuna basın" />
                <span class="accent-draft-preview" id="sm-accent-preview" style="background:${settings.accent}" data-tooltip="Seçilen taslak renk önizlemesi"></span>
                <button type="button" class="btn btn-primary accent-apply-btn" id="sm-accent-apply" data-tooltip="Özel vurgu rengini uygula ve kaydet">Uygula</button>
              </div>
            </div>`
          : ''
      }
      ${
        match(`${l.voltageColoring} gerilim renklendirme falstad potansiyel elektronik`)
          ? `<label class="settings-row settings-switch-row">
              <div><div class="settings-row-title">${l.voltageColoring}</div>
              <div class="settings-row-desc">Elektronik modunda kabloları ve düğüm yollarını anlık potansiyele göre (+Yeşil / 0V Gri / −Kırmızı) renklendirir.</div></div>
              <input type="checkbox" class="settings-switch" id="sm-vcolor" ${settings.voltageColoring ? 'checked' : ''} />
            </label>`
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
        match(`${l.electronicAssumption} elektronik simülasyonu varsayımı ideal ders kitabı gerçeğe yakın parazitik esr rdc early lambda boylestad`)
          ? `<div class="settings-row">
              <div><div class="settings-row-title">${l.electronicAssumption}</div>
              <div class="settings-row-desc">İdeal (Ders Kitabı): Parazitiksiz (ESR=0, R_DC=0, düz BJT/MOSFET), Boylestad el hesaplarıyla uyumlu. Gerçeğe Yakın (Parazitikli): Kondansatör ESR, bobin sargı direnci (R_DC), diyot R_s, BJT Early etkisi, MOSFET gövde diyotu ve kanal boyu modülasyonu (λ) etkin.</div></div>
              <select class="sim-select" id="sm-elec-assumption" data-tooltip="İdeal (Ders Kitabı): Parazitiksiz ders notu/Boylestad el hesaplarıyla uyumlu çözüm. Gerçeğe Yakın (Parazitikli): Kondansatör ESR, bobin R_DC, diyot seri direnci R_s, BJT Early etkisi, MOSFET gövde diyotu ve kanal boyu modülasyonu (λ) etkinleştirilir.">
                <option value="ideal" ${settings.electronicAssumption !== 'realistic' ? 'selected' : ''}>İdeal (Ders Kitabı)</option>
                <option value="realistic" ${settings.electronicAssumption === 'realistic' ? 'selected' : ''}>Gerçeğe Yakın (Parazitikli)</option>
              </select>
            </div>`
          : ''
      }
      ${
        match(`${l.sourceCurrentDir} kaynak akım yönü üreteç spice pasif`)
          ? `<div class="settings-row">
              <div><div class="settings-row-title">${l.sourceCurrentDir}</div>
              <div class="settings-row-desc">Üreteç (+): Kaynağın + ucundan çıkan akım pozitif (+) gösterilir (Falstad uyumlu). SPICE Pasif (−): Pasif işaret kuralı uygulanır.</div></div>
              <select class="sim-select" id="sm-src-dir" data-tooltip="Bağımsız gerilim ve akım kaynaklarında osiloskop/bilgi kutusu akım yönünü seçer">
                <option value="generator" ${settings.sourceCurrentDirection !== 'passive' ? 'selected' : ''}>Üreteç (+) — Falstad Uyumlu</option>
                <option value="passive" ${settings.sourceCurrentDirection === 'passive' ? 'selected' : ''}>SPICE Pasif (−)</option>
              </select>
            </div>`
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

  if (showAll) return `${generalHtml}${appearanceHtml}${simHtml}${shortcutsHtml}`;
  if (activeCat === 'general') return generalHtml;
  if (activeCat === 'appearance') return appearanceHtml;
  if (activeCat === 'sim') return simHtml;
  return shortcutsHtml;
}
