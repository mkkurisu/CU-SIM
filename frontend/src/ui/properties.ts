import type { Component, SymbolStandard } from '../types/circuit';

const FIXED_LABEL_TYPES = new Set(['src_l1', 'src_l2', 'src_l3', 'src_n', 'ground_pe']);
const COIL_TYPES = new Set(['contactor_coil', 'timer_coil', 'timer_tof_coil']);
const CONTACT_TYPES = new Set(['contact_no', 'contact_nc', 'contact_3no', 'contact_3nc']);
const FUSE_CURRENTS = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63];

export interface PropertiesResult {
  label: string;
  props: Record<string, unknown>;
}

export function openPropertiesPopup(
  comp: Component,
  clientX: number,
  clientY: number,
  standard: SymbolStandard,
  onSave: (updated: PropertiesResult) => void
): void {
  document.querySelector('.props-backdrop')?.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'props-backdrop';

  const modal = document.createElement('div');
  modal.className = 'props-modal';
  modal.style.left = `${Math.min(window.innerWidth - 328, Math.max(12, clientX))}px`;
  modal.style.top = `${Math.min(window.innerHeight - 380, Math.max(12, clientY))}px`;

  const isFixedLabel = FIXED_LABEL_TYPES.has(comp.type);
  const isCoil = COIL_TYPES.has(comp.type);
  const labelTitle = CONTACT_TYPES.has(comp.type)
    ? 'Eşleşecek Bobin / ZR / Termik İsmi'
    : isCoil
    ? 'Bobin İsmi (Maks. 3 Karakter)'
    : 'Eleman İsmi (Label)';

  modal.innerHTML = `
    <div class="props-header">Özellikler — ${escapeHtml(comp.label)}</div>
    <form id="props-form">
      <div class="props-row">
        <label>${labelTitle}</label>
        <input class="props-input" id="prop-label" type="text"
          value="${escapeHtml(comp.label)}"
          ${isFixedLabel ? 'disabled' : ''}
          ${isCoil ? 'maxlength="3"' : ''} />
      </div>
      ${renderSpecificFields(comp, standard)}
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
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cleanup(); };
  window.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) cleanup(); });
  modal.querySelector('#prop-cancel')?.addEventListener('click', cleanup);

  const labelInput = modal.querySelector('#prop-label') as HTMLInputElement;
  if (!isFixedLabel) { labelInput.focus(); labelInput.select(); }

  modal.querySelector('#props-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    let nextLabel = isFixedLabel ? comp.label : labelInput.value.trim() || comp.label;
    if (isCoil) nextLabel = nextLabel.slice(0, 3);
    const nextProps = collectSpecificProps(comp, modal);
    cleanup();
    onSave({ label: nextLabel, props: nextProps });
  });
}

function renderSpecificFields(comp: Component, standard: SymbolStandard): string {
  const p = comp.props || {};
  switch (comp.type) {
    case 'src_l1':
    case 'src_l2':
    case 'src_l3': {
      const defAngle = comp.type === 'src_l2' ? -120 : comp.type === 'src_l3' ? 120 : 0;
      return `
        <div class="props-row">
          <label>Gerilim Etkin Değeri (V RMS)</label>
          <input class="props-input" id="prop-vrms" type="number" step="1" min="1" value="${numVal(p.voltageRms, 220)}" />
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Frekans (Hz)</label>
            <input class="props-input" id="prop-freq" type="number" step="1" min="1" value="${numVal(p.frequency, 50)}" /></div>
          <div class="props-row" style="flex:1"><label>Faz Açısı (°)</label>
            <input class="props-input" id="prop-angle" type="number" step="1" value="${numVal(p.phaseAngle, defAngle)}" /></div>
        </div>`;
    }
    case 'src_3ph':
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Gerilim (V RMS)</label>
            <input class="props-input" id="prop-vrms" type="number" step="1" min="1" value="${numVal(p.voltageRms, 220)}" /></div>
          <div class="props-row" style="flex:1"><label>Frekans (Hz)</label>
            <input class="props-input" id="prop-freq" type="number" step="1" min="1" value="${numVal(p.frequency, 50)}" /></div>
        </div>
        <div class="props-row">
          <label>Faz Açıları L1 / L2 / L3 (°)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-ang1" type="number" step="1" value="${numVal(p.phaseAngleL1, 0)}" />
            <input class="props-input" id="prop-ang2" type="number" step="1" value="${numVal(p.phaseAngleL2, -120)}" />
            <input class="props-input" id="prop-ang3" type="number" step="1" value="${numVal(p.phaseAngleL3, 120)}" />
          </div>
        </div>`;
    case 'signal_lamp': {
      const col = String(p.color || 'green');
      return `
        <div class="props-row"><label>Lamba Rengi</label>
          <select class="props-select" id="prop-lamp-color">
            <option value="green" ${col === 'green' ? 'selected' : ''}>Yeşil</option>
            <option value="red" ${col === 'red' ? 'selected' : ''}>Kırmızı</option>
            <option value="yellow" ${col === 'yellow' ? 'selected' : ''}>Sarı</option>
          </select>
        </div>`;
    }
    case 'fuse':
    case 'fuse_3ph': {
      const rated = numVal(p.ratedCurrent, comp.type === 'fuse_3ph' ? 16 : 10);
      const rawCurve = String(p.curve || (comp.type === 'fuse_3ph' ? 'C' : 'B'));
      const isDel = rawCurve === 'C' || rawCurve === 'G';
      const icn = numVal(p.icnKa, 6);
      const c1 = standard === 'DIN' ? 'L' : 'B';
      const c2 = standard === 'DIN' ? 'G' : 'C';
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Anma Akımı In</label>
            <select class="props-select" id="prop-rated">
              ${FUSE_CURRENTS.map((a) => `<option value="${a}" ${rated === a ? 'selected' : ''}>${a} A</option>`).join('')}
            </select></div>
          <div class="props-row" style="flex:1"><label>Açma Eğrisi</label>
            <select class="props-select" id="prop-curve">
              <option value="${c1}" ${!isDel ? 'selected' : ''}>${c1} (Hızlı)</option>
              <option value="${c2}" ${isDel ? 'selected' : ''}>${c2} (Gecikmeli)</option>
            </select></div>
        </div>
        <div class="props-row"><label>Kesme Kapasitesi (Icn)</label>
          <select class="props-select" id="prop-icn">
            <option value="4.5" ${icn === 4.5 ? 'selected' : ''}>4.5 kA</option>
            <option value="6" ${icn === 6 ? 'selected' : ''}>6 kA</option>
            <option value="10" ${icn === 10 ? 'selected' : ''}>10 kA</option>
          </select>
        </div>`;
    }
    case 'thermal_relay':
      return `<div class="props-row"><label>Ayarlanan Nominal Akım In (A)</label>
        <input class="props-input" id="prop-in" type="number" step="0.1" min="0.1" value="${numVal(p.nominalCurrent, 4.5)}" /></div>`;
    case 'resistor': {
      const { val, unit } = pickResistorUnit(numVal(p.ohms, 1000));
      return `
        <div class="props-row"><label>Direnç Değeri</label>
          <div class="props-inline">
            <input class="props-input" id="prop-res-val" type="number" step="any" min="0.001" value="${val}" />
            <select class="props-select" id="prop-res-unit" style="width: 90px">
              <option value="0.001" ${unit === 'm' ? 'selected' : ''}>mΩ</option>
              <option value="1" ${unit === '1' ? 'selected' : ''}>Ω</option>
              <option value="1000" ${unit === 'k' ? 'selected' : ''}>kΩ</option>
              <option value="1000000" ${unit === 'M' ? 'selected' : ''}>MΩ</option>
            </select>
          </div>
        </div>
        <div class="props-row"><label>Güç Kapasitesi (W)</label>
          <input class="props-input" id="prop-pw" type="number" step="any" min="0.05" value="${numVal(p.powerW, 500)}" />
        </div>`;
    }
    case 'contactor_coil':
      return `<div class="props-row"><label>Bobin Çalışma Gerilimi (V AC)</label>
        <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${numVal(p.coilVoltage, 220)}" /></div>`;
    case 'timer_coil':
    case 'timer_tof_coil':
      return `
        <div class="props-row"><label>Gecikme Süresi (sn)</label>
          <input class="props-input" id="prop-delay" type="number" step="0.1" min="0.1" value="${numVal(p.delaySec, 3)}" /></div>
        <div class="props-row"><label>Bobin Çalışma Gerilimi (V AC)</label>
          <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${numVal(p.coilVoltage, 220)}" /></div>`;
    case 'motor_3ph':
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Nominal Akım (A)</label>
            <input class="props-input" id="prop-amp" type="number" step="0.1" min="0.1" value="${numVal(p.nominalCurrent, 4.5)}" /></div>
          <div class="props-row" style="flex:1"><label>Güç (kW)</label>
            <input class="props-input" id="prop-kw" type="number" step="0.1" min="0.1" value="${numVal(p.powerKw, 2.2)}" /></div>
        </div>
        <div class="props-row"><label>Güç Katsayısı (cos φ)</label>
          <input class="props-input" id="prop-cosphi" type="number" step="0.01" min="0.1" max="1" value="${numVal(p.cosPhi, 0.85)}" /></div>`;
    default:
      return '';
  }
}

function collectSpecificProps(comp: Component, modal: HTMLElement): Record<string, unknown> {
  const next = { ...(comp.props || {}) };
  const readNum = (sel: string, fallback: number, positiveOnly = true): number => {
    const el = modal.querySelector(sel) as HTMLInputElement | HTMLSelectElement | null;
    const v = el ? parseFloat(el.value) : NaN;
    if (!Number.isFinite(v)) return fallback;
    return positiveOnly && v <= 0 ? fallback : v;
  };

  if (comp.type === 'src_l1' || comp.type === 'src_l2' || comp.type === 'src_l3') {
    const defAng = comp.type === 'src_l2' ? -120 : comp.type === 'src_l3' ? 120 : 0;
    next.voltageRms = readNum('#prop-vrms', 220);
    next.frequency = readNum('#prop-freq', 50);
    next.phaseAngle = readNum('#prop-angle', defAng, false);
  } else if (comp.type === 'src_3ph') {
    next.voltageRms = readNum('#prop-vrms', 220);
    next.frequency = readNum('#prop-freq', 50);
    next.phaseAngleL1 = readNum('#prop-ang1', 0, false);
    next.phaseAngleL2 = readNum('#prop-ang2', -120, false);
    next.phaseAngleL3 = readNum('#prop-ang3', 120, false);
  } else if (comp.type === 'signal_lamp') {
    const el = modal.querySelector('#prop-lamp-color') as HTMLSelectElement | null;
    if (el) next.color = el.value;
  } else if (comp.type === 'fuse' || comp.type === 'fuse_3ph') {
    next.ratedCurrent = readNum('#prop-rated', 10);
    const curveEl = modal.querySelector('#prop-curve') as HTMLSelectElement | null;
    if (curveEl) next.curve = curveEl.value;
    next.icnKa = readNum('#prop-icn', 6);
  } else if (comp.type === 'thermal_relay') {
    next.nominalCurrent = readNum('#prop-in', 4.5);
  } else if (comp.type === 'resistor') {
    const val = readNum('#prop-res-val', 1000);
    next.ohms = val * readNum('#prop-res-unit', 1);
    next.powerW = readNum('#prop-pw', 500);
  } else if (comp.type === 'contactor_coil') {
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'timer_coil' || comp.type === 'timer_tof_coil') {
    next.delaySec = readNum('#prop-delay', 3);
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'motor_3ph') {
    next.nominalCurrent = readNum('#prop-amp', 4.5);
    next.powerKw = readNum('#prop-kw', 2.2);
    next.cosPhi = Math.min(1, Math.max(0.1, readNum('#prop-cosphi', 0.85)));
  }
  return next;
}

function pickResistorUnit(ohms: number): { val: number; unit: 'm' | '1' | 'k' | 'M' } {
  if (ohms >= 1_000_000) return { val: +(ohms / 1_000_000).toFixed(4), unit: 'M' };
  if (ohms >= 1_000) return { val: +(ohms / 1_000).toFixed(4), unit: 'k' };
  if (ohms < 1) return { val: +(ohms * 1000).toFixed(4), unit: 'm' };
  return { val: ohms, unit: '1' };
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
