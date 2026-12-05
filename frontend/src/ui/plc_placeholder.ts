import type { ModuleId } from '../types/circuit';

interface PlaceholderMeta {
  badge: string;
  title: string;
  desc: string;
}

const PLACEHOLDERS: Partial<Record<ModuleId, PlaceholderMeta>> = {
  electronics: {
    badge: 'FAZ 3 • Hibrit MNA Çözücü & Analog/Dijital',
    title: 'Elektrik-Elektronik Modülü — Çok Yakında',
    desc: 'Bu modülde MNA matris çözücüsü, DC/AC güç kaynakları, kondansatörler, reaktif güç kompanzasyonu, yarı iletkenler ve canlı RMS/Frekans/cos φ osiloskop dalga formları Faz 3 kapsamında eklenecektir.',
  },
  plc: {
    badge: 'FAZ 4 • S7-200 & Step7-Micro/WIN',
    title: 'Sanal PLC Editörü — Çok Yakında',
    desc: 'Bu modülde Step7-Micro/WIN tarzı Merdiven Diyagramı (Ladder) editörü, S7-200 CPU I/O durum paneli ve gerçek zamanlı PLC tarama döngüsü (Scan Cycle) Faz 4 kapsamında eklenecektir.',
  },
  hybrid: {
    badge: 'FAZ 5 • Tam Sistem Entegrasyonu',
    title: 'Hibrit Proje Modülü — Çok Yakında',
    desc: 'Bu modülde Elektronik sensörler, Sanal PLC mantık blokları ve Elektromekanik güç devrelerinin tek bir tuvalde kuplaj düğümleri üzerinden eşzamanlı haberleşmesi Faz 5 kapsamında eklenecektir.',
  },
  tutorial: {
    badge: 'FAZ 6 • Eğitim, Müfredat & Arıza Bulma',
    title: 'Eğitim & Müfredat Modülü — Çok Yakında',
    desc: 'Bu modülde ÇÜ ders müfredatıyla uyumlu interaktif konu anlatımları, tek tıkla açılan hazır deney föyleri ve Arıza Bulma (Troubleshooting) senaryoları Faz 6 kapsamında eklenecektir.',
  },
};

export function isPlaceholderModule(mod: ModuleId): boolean {
  return mod in PLACEHOLDERS;
}

export function renderModulePlaceholder(
  container: HTMLElement,
  moduleId: ModuleId,
  onBackToStart: () => void
): void {
  const info = PLACEHOLDERS[moduleId] || PLACEHOLDERS.plc!;
  container.innerHTML = `
    <div class="workspace-root">
      <main class="plc-placeholder">
        <div class="plc-placeholder-card">
          <span class="launcher-badge">${info.badge}</span>
          <h2>${info.title}</h2>
          <p>${info.desc}</p>
          <button class="btn btn-primary" id="plc-return-btn">← Başlangıç Sekmesine Dön</button>
        </div>
      </main>
    </div>
  `;

  container.querySelector('#plc-return-btn')?.addEventListener('click', onBackToStart);
}

export function renderPlcPlaceholder(
  container: HTMLElement,
  onBackToStart: () => void
): void {
  renderModulePlaceholder(container, 'plc', onBackToStart);
}
