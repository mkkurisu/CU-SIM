import { APP_NAME, APP_SUBTITLE, APP_VERSION } from '../config/app_info';
import type { ModuleId } from '../types/circuit';

interface ModuleCardDef {
  id: ModuleId;
  tag: string;
  title: string;
  desc: string;
}

const MODULES: ModuleCardDef[] = [
  {
    id: 'electromechanical',
    tag: 'EKTS Modu',
    title: 'Elektromekanik Kumanda',
    desc: 'Kontaktörler, zaman röleleri, termik koruma ve 3 fazlı asenkron motor kumanda devreleri.',
  },
  {
    id: 'electronics',
    tag: 'Analog & Dijital',
    title: 'Elektrik-Elektronik',
    desc: 'DC/AC kaynaklar, pasif elemanlar, yarı iletkenler ve canlı sanal osiloskop analizi.',
  },
  {
    id: 'plc',
    tag: 'Ladder Diagram',
    title: 'Sanal PLC',
    desc: 'Merdiven diyagramı editörü, tarama döngüsü (Scan Cycle), TON/TOF ve sayıcı blokları.',
  },
  {
    id: 'hybrid',
    tag: 'Tam Entegrasyon',
    title: 'Hibrit Proje',
    desc: 'Elektronik sensör, Sanal PLC ve elektromekanik güç devrelerinin tek tuvalde haberleşmesi.',
  },
  {
    id: 'tutorial',
    tag: 'Müfredat',
    title: 'Eğitim & Müfredat',
    desc: 'ÇÜ ders notlarıyla uyumlu konu anlatımları ve tek tıkla açılan hazır deney devreleri.',
  },
];

export function renderLauncher(
  container: HTMLElement,
  onSelectModule: (moduleId: ModuleId) => void
): void {
  container.innerHTML = `
    <div class="launcher-root">
      <div class="launcher-shell">
        <header class="launcher-header">
          <div class="launcher-title">
            <h1>${APP_NAME}</h1>
            <p>${APP_SUBTITLE}</p>
          </div>
          <span class="launcher-badge">Versiyon: ${APP_VERSION}</span>
        </header>

        <main class="launcher-grid">
          ${MODULES.map(
            (m) => `
            <button class="module-card" data-module="${m.id}">
              <div>
                <span class="module-card-tag">${m.tag}</span>
                <h2>${m.title}</h2>
                <p>${m.desc}</p>
              </div>
              <span class="module-card-cta">Yeni Sekmede Aç →</span>
            </button>`
          ).join('')}
        </main>

        <footer class="launcher-footer">
          <span>Go Backend + Saf HTML5 2D Canvas (60 FPS)</span>
          <span>Ortak JSON Şeması v1.0</span>
        </footer>
      </div>
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('.module-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.module as ModuleId | undefined;
      if (id) onSelectModule(id);
    });
  });
}
