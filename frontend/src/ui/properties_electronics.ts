import type { Component } from '../types/circuit';

const LED_COLORS = ['red', 'green', 'yellow', 'blue', 'white'];

export function renderElectronicsFields(comp: Component): string | null {
  const p = comp.props || {};
  switch (comp.type) {
    case 'dc_source':
      return `
        <div class="props-row"><label>DC Gerilim (V)</label>
          <input class="props-input" id="prop-dc-v" type="number" step="0.1" value="${numVal(p.voltage, 5)}" />
        </div>`;
    case 'ac_source':
      return `
        <div class="props-row"><label>Gerilim Etkin Değeri (Vrms)</label>
          <input class="props-input" id="prop-ac-vrms" type="number" step="0.1" min="0.1" value="${numVal(p.voltageRms, 12)}" />
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Frekans (Hz)</label>
            <input class="props-input" id="prop-ac-freq" type="number" step="1" min="0.1" value="${numVal(p.frequency, 50)}" /></div>
          <div class="props-row" style="flex:1"><label>Faz Açısı (°)</label>
            <input class="props-input" id="prop-ac-phase" type="number" step="1" value="${numVal(p.phaseAngle, 0)}" /></div>
        </div>`;
    case 'capacitor': {
      const { val, unit } = pickScaledUnit(numVal(p.capacitance, 100e-6), [
        { scale: 1e-3, code: 'm' },
        { scale: 1e-6, code: 'u' },
        { scale: 1e-9, code: 'n' },
        { scale: 1e-12, code: 'p' },
      ]);
      return `
        <div class="props-row"><label>Kapasite (C)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-cap-val" type="number" step="any" min="0.001" value="${val}" />
            <select class="props-select" id="prop-cap-unit" style="width:90px">
              <option value="1e-12" ${unit === 'p' ? 'selected' : ''}>pF</option>
              <option value="1e-9" ${unit === 'n' ? 'selected' : ''}>nF</option>
              <option value="1e-6" ${unit === 'u' ? 'selected' : ''}>µF</option>
              <option value="1e-3" ${unit === 'm' ? 'selected' : ''}>mF</option>
            </select>
          </div>
        </div>`;
    }
    case 'inductor': {
      const { val, unit } = pickScaledUnit(numVal(p.inductance, 10e-3), [
        { scale: 1, code: '1' },
        { scale: 1e-3, code: 'm' },
        { scale: 1e-6, code: 'u' },
      ]);
      return `
        <div class="props-row"><label>Endüktans (L)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-ind-val" type="number" step="any" min="0.001" value="${val}" />
            <select class="props-select" id="prop-ind-unit" style="width:90px">
              <option value="1e-6" ${unit === 'u' ? 'selected' : ''}>µH</option>
              <option value="1e-3" ${unit === 'm' ? 'selected' : ''}>mH</option>
              <option value="1" ${unit === '1' ? 'selected' : ''}>H</option>
            </select>
          </div>
        </div>`;
    }
    case 'diode':
      return `
        <div class="props-row"><label>İleri Eşik Gerilimi Vf (V)</label>
          <input class="props-input" id="prop-vf" type="number" step="0.05" min="0.1" value="${numVal(p.forwardVoltage, 0.7)}" />
        </div>`;
    case 'led': {
      const col = String(p.color || 'red');
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>LED Rengi</label>
            <select class="props-select" id="prop-led-color">
              ${LED_COLORS.map((c) => `<option value="${c}" ${col === c ? 'selected' : ''}>${c.toUpperCase()}</option>`).join('')}
            </select></div>
          <div class="props-row" style="flex:1"><label>İleri Gerilim Vf (V)</label>
            <input class="props-input" id="prop-vf" type="number" step="0.1" min="0.5" value="${numVal(p.forwardVoltage, 2.0)}" /></div>
        </div>
        <div class="props-row"><label>Nominal Akım (mA)</label>
          <input class="props-input" id="prop-led-ma" type="number" step="1" min="1" value="${+(numVal(p.nominalCurrent, 0.02) * 1000).toFixed(1)}" />
        </div>`;
    }
    case 'switch_spst': {
      const closed = Boolean(p.closed);
      return `
        <div class="props-row"><label>Başlangıç Konumu</label>
          <select class="props-select" id="prop-sw-closed">
            <option value="0" ${!closed ? 'selected' : ''}>Açık (Open)</option>
            <option value="1" ${closed ? 'selected' : ''}>Kapalı (Closed)</option>
          </select>
        </div>`;
    }
    default:
      return null;
  }
}

export function collectElectronicsProps(
  comp: Component,
  modal: HTMLElement,
  next: Record<string, unknown>,
  readNum: (sel: string, fallback: number, positiveOnly?: boolean) => number
): boolean {
  switch (comp.type) {
    case 'dc_source':
      next.voltage = readNum('#prop-dc-v', 5, false);
      return true;
    case 'ac_source':
      next.voltageRms = readNum('#prop-ac-vrms', 12);
      next.frequency = readNum('#prop-ac-freq', 50);
      next.phaseAngle = readNum('#prop-ac-phase', 0, false);
      return true;
    case 'capacitor': {
      const val = readNum('#prop-cap-val', 100);
      next.capacitance = val * readNum('#prop-cap-unit', 1e-6);
      return true;
    }
    case 'inductor': {
      const val = readNum('#prop-ind-val', 10);
      next.inductance = val * readNum('#prop-ind-unit', 1e-3);
      return true;
    }
    case 'diode':
      next.forwardVoltage = readNum('#prop-vf', 0.7);
      return true;
    case 'led': {
      const colEl = modal.querySelector('#prop-led-color') as HTMLSelectElement | null;
      if (colEl) next.color = colEl.value;
      next.forwardVoltage = readNum('#prop-vf', 2.0);
      next.nominalCurrent = readNum('#prop-led-ma', 20) / 1000;
      return true;
    }
    case 'switch_spst': {
      const swEl = modal.querySelector('#prop-sw-closed') as HTMLSelectElement | null;
      if (swEl) next.closed = swEl.value === '1';
      return true;
    }
    default:
      return false;
  }
}

function pickScaledUnit(raw: number, tiers: Array<{ scale: number; code: string }>): { val: number; unit: string } {
  for (const t of tiers) {
    if (raw >= t.scale * 0.999) {
      return { val: +(raw / t.scale).toFixed(4), unit: t.code };
    }
  }
  const last = tiers[tiers.length - 1];
  return { val: +(raw / last.scale).toFixed(4), unit: last.code };
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}
