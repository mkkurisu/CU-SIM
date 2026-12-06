import type { ModuleId } from '../types/circuit';

const MODULES: Array<{ id: ModuleId; tag: string; title: string; desc: string }> = [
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

export function openNewTabModal(onSelectModule: (moduleId: ModuleId) => void): void {
  document.querySelector('.new-tab-backdrop')?.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'new-tab-backdrop';

  const modal = document.createElement('div');
  modal.className = 'new-tab-modal';
  modal.innerHTML = `
    <div class="new-tab-header">
      <h3>Yeni Sekme Aç</h3>
      <button type="button" class="settings-close-btn" id="nt-close" data-tooltip="Kapat">×</button>
    </div>
    <div class="new-tab-grid">
      ${MODULES.map(
        (m) => `
        <button type="button" class="new-tab-card" data-module="${m.id}">
          <span class="module-card-tag">${m.tag}</span>
          <h4>${m.title}</h4>
          <p>${m.desc}</p>
        </button>`
      ).join('')}
    </div>
  `;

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
  modal.querySelector('#nt-close')?.addEventListener('click', close);

  modal.querySelectorAll<HTMLButtonElement>('.new-tab-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.module as ModuleId | undefined;
      close();
      if (id) onSelectModule(id);
    });
  });
}
