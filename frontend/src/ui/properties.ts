import type { Component } from '../types/circuit';

const FIXED_LABEL_TYPES = new Set([
  'src_l1',
  'src_l2',
  'src_l3',
  'src_n',
  'ground_pe',
]);

export interface PropertiesResult {
  label: string;
  props: Record<string, unknown>;
}

export function openPropertiesPopup(
  comp: Component,
  clientX: number,
  clientY: number,
  onSave: (updated: PropertiesResult) => void
): void {
  document.querySelector('.props-backdrop')?.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'props-backdrop';

  const modal = document.createElement('div');
  modal.className = 'props-modal';

  const left = Math.min(window.innerWidth - 328, Math.max(12, clientX));
  const top = Math.min(window.innerHeight - 280, Math.max(12, clientY));
  modal.style.left = `${left}px`;
  modal.style.top = `${top}px`;

  const isFixedLabel = FIXED_LABEL_TYPES.has(comp.type);
  const labelTitle = isContactType(comp.type)
    ? 'Eşleşecek Bobin / Röle İsmi'
    : 'Eleman İsmi (Label)';

  modal.innerHTML = `
    <div class="props-header">Özellikler — ${comp.label}</div>
    <form id="props-form">
      <div class="props-row">
        <label>${labelTitle}</label>
        <input class="props-input" id="prop-label" type="text" value="${escapeHtml(comp.label)}" ${isFixedLabel ? 'disabled' : ''} />
      </div>
      ${renderSpecificFields(comp)}
      <div class="props-actions">
        <button type="button" class="btn" id="prop-cancel">İptal</button>
        <button type="submit" class="btn btn-primary">Kaydet</button>
      </div>
    </form>
  `;

  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const cleanup = () => {
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cleanup();
  };
  window.addEventListener('keydown', onKey);

  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) cleanup();
  });
  modal.querySelector('#prop-cancel')?.addEventListener('click', cleanup);

  const labelInput = modal.querySelector('#prop-label') as HTMLInputElement;
  if (!isFixedLabel) {
    labelInput.focus();
    labelInput.select();
  }

  modal.querySelector('#props-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nextLabel = isFixedLabel
      ? comp.label
      : labelInput.value.trim() || comp.label;
    const nextProps = collectSpecificProps(comp, modal);
    cleanup();
    onSave({ label: nextLabel, props: nextProps });
  });
}

function renderSpecificFields(comp: Component): string {
  const p = comp.props || {};
  switch (comp.type) {
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_3ph': {
      const v = numVal(p.voltageRms, 220);
      const f = numVal(p.frequency, 50);
      const note =
        comp.type === 'src_3ph'
          ? '<div class="props-note">Faz açıları: L1: 0°, L2: -120°, L3: +120°</div>'
          : '';
      return `
        <div class="props-row">
          <label>Gerilim Etkin Değeri (V RMS)</label>
          <input class="props-input" id="prop-vrms" type="number" step="1" min="1" value="${v}" />
        </div>
        <div class="props-row">
          <label>Frekans (Hz)</label>
          <input class="props-input" id="prop-freq" type="number" step="1" min="1" value="${f}" />
        </div>
        ${note}`;
    }
    case 'resistor': {
      const ohms = numVal(p.ohms, 1000);
      const useK = ohms >= 1000 && ohms % 1000 === 0;
      const val = useK ? ohms / 1000 : ohms;
      return `
        <div class="props-row">
          <label>Direnç Değeri</label>
          <div class="props-inline">
            <input class="props-input" id="prop-res-val" type="number" step="any" min="0.01" value="${val}" />
            <select class="props-select" id="prop-res-unit" style="width: 85px">
              <option value="1" ${!useK ? 'selected' : ''}>Ω</option>
              <option value="1000" ${useK ? 'selected' : ''}>kΩ</option>
            </select>
          </div>
        </div>`;
    }
    case 'contactor_coil': {
      const cv = numVal(p.coilVoltage, 220);
      return `
        <div class="props-row">
          <label>Bobin Çalışma Gerilimi (V AC)</label>
          <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${cv}" />
        </div>`;
    }
    case 'timer_coil': {
      const delay = numVal(p.delaySec, 3);
      const cv = numVal(p.coilVoltage, 220);
      return `
        <div class="props-row">
          <label>Gecikme Süresi (sn)</label>
          <input class="props-input" id="prop-delay" type="number" step="0.1" min="0.1" value="${delay}" />
        </div>
        <div class="props-row">
          <label>Bobin Çalışma Gerilimi (V AC)</label>
          <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${cv}" />
        </div>`;
    }
    case 'motor_3ph': {
      const amp = numVal(p.nominalCurrent, 4.5);
      const kw = numVal(p.powerKw, 2.2);
      return `
        <div class="props-row">
          <label>Nominal Akım (A)</label>
          <input class="props-input" id="prop-amp" type="number" step="0.1" min="0.1" value="${amp}" />
        </div>
        <div class="props-row">
          <label>Nominal Güç (kW)</label>
          <input class="props-input" id="prop-kw" type="number" step="0.1" min="0.1" value="${kw}" />
        </div>`;
    }
    default:
      return '';
  }
}

function collectSpecificProps(
  comp: Component,
  modal: HTMLElement
): Record<string, unknown> {
  const next = { ...(comp.props || {}) };
  const readNum = (sel: string, fallback: number): number => {
    const el = modal.querySelector(sel) as HTMLInputElement | null;
    const v = el ? parseFloat(el.value) : NaN;
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };

  if (
    comp.type === 'src_l1' ||
    comp.type === 'src_l2' ||
    comp.type === 'src_l3' ||
    comp.type === 'src_3ph'
  ) {
    next.voltageRms = readNum('#prop-vrms', 220);
    next.frequency = readNum('#prop-freq', 50);
  } else if (comp.type === 'resistor') {
    const val = readNum('#prop-res-val', 1000);
    const unitEl = modal.querySelector('#prop-res-unit') as HTMLSelectElement | null;
    const mult = unitEl ? parseFloat(unitEl.value) : 1;
    next.ohms = val * (Number.isFinite(mult) ? mult : 1);
  } else if (comp.type === 'contactor_coil') {
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'timer_coil') {
    next.delaySec = readNum('#prop-delay', 3);
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'motor_3ph') {
    next.nominalCurrent = readNum('#prop-amp', 4.5);
    next.powerKw = readNum('#prop-kw', 2.2);
  }
  return next;
}

function isContactType(t: string): boolean {
  return (
    t === 'contact_no' ||
    t === 'contact_nc' ||
    t === 'timer_contact_no' ||
    t === 'timer_contact_nc'
  );
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
