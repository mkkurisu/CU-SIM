import type { Component } from '../types/circuit';
import { collectPowerAnalogProps } from './properties_power';
import { renderPowerAnalogFields } from './properties_power_fields';
import { collectSemiconductorProps, renderSemiconductorFields } from './properties_semiconductors';

const LED_COLORS = ['red', 'green', 'yellow', 'blue', 'white'];

export function renderElectronicsFields(comp: Component): string | null {
  const semiHtml = renderSemiconductorFields(comp);
  if (semiHtml !== null) return semiHtml;
  const pwrHtml = renderPowerAnalogFields(comp);
  if (pwrHtml !== null) return pwrHtml;
  const p = comp.props || {};
  switch (comp.type) {
    case 'dc_source':
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="Kaynağın yüksüz açık devre çıkış gerilimi (V)">DC Gerilim (V)</label>
            <input class="props-input" id="prop-dc-v" type="number" step="any" value="${numVal(p.voltage, 5)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="rInt: Kaynağın iç seri direnci (Ω); 0 ise ideal kaynak">İç Direnç rInt (Ω)</label>
            <input class="props-input" id="prop-dc-rint" type="number" step="any" min="0" value="${numVal(p.rInt, 0)}" /></div>
        </div>`;
    case 'dc_current_source': {
      const curA = numVal(p.current, 0.01);
      const isMa = Math.abs(curA) < 1;
      const val = isMa ? +(curA * 1000).toFixed(4) : +curA.toFixed(4);
      return `
        <div class="props-row"><label data-tooltip="Sabit DC akım kaynağının ürettiği akım değeri">DC Akım (I)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-ic-val" type="number" step="any" value="${val}" />
            <select class="props-select" id="prop-ic-unit" style="width:80px">
              <option value="0.001" ${isMa ? 'selected' : ''}>mA</option>
              <option value="1" ${!isMa ? 'selected' : ''}>A</option>
            </select>
          </div>
        </div>`;
    }
    case 'pwm_source':
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="PWM sinyalinin yüksek (ON) seviye gerilimi">Vhigh (V)</label>
            <input class="props-input" id="prop-pwm-vh" type="number" step="any" value="${numVal(p.vHigh, 5)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="PWM sinyalinin düşük (OFF) seviye gerilimi">Vlow (V)</label>
            <input class="props-input" id="prop-pwm-vl" type="number" step="any" value="${numVal(p.vLow, 0)}" /></div>
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="PWM kare dalga tekrar frekansı (Hz)">Frekans (Hz)</label>
            <input class="props-input" id="prop-pwm-freq" type="number" step="any" min="0.1" value="${numVal(p.frequency, 100)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="dutyCycle: Periyodun yüksek (Vhigh) kalma yüzdesi (%0–%100)">Görev Döngüsü (%)</label>
            <input class="props-input" id="prop-pwm-duty" type="number" step="any" min="0" max="100" value="${numVal(p.dutyCycle, 50)}" /></div>
        </div>`;
    case 'potentiometer': {
      const { val, unit } = pickScaledUnit(numVal(p.ohms, 10000), [
        { scale: 1e6, code: 'M' },
        { scale: 1e3, code: 'k' },
        { scale: 1, code: '1' },
      ]);
      const rawWp = numVal(p.wiperPos, 0.5);
      const pct = Math.round(Math.min(100, Math.max(0, rawWp > 1 ? rawWp : rawWp * 100)));
      return `
        <div class="props-row"><label data-tooltip="Potansiyometrenin A–B uçları arasındaki toplam direnci">Toplam Direnç (R)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-pot-val" type="number" step="any" min="0.1" value="${val}" />
            <select class="props-select" id="prop-pot-unit" style="width:90px">
              <option value="1" ${unit === '1' ? 'selected' : ''}>Ω</option>
              <option value="1000" ${unit === 'k' ? 'selected' : ''}>kΩ</option>
              <option value="1000000" ${unit === 'M' ? 'selected' : ''}>MΩ</option>
            </select>
          </div>
        </div>
        <div class="props-row" data-tooltip="wiperPos: W orta ucu konumu • Fare tekerleği ile ayarla"><label>Sürgü Konumu (%0 – %100)</label>
          <div class="props-inline">
            <input id="prop-pot-wiper-range" type="range" min="0" max="100" step="1" data-wheel-step="5" data-wheel-fine="1" value="${pct}" style="flex:1" />
            <input class="props-input" id="prop-pot-wiper" type="number" min="0" max="100" step="any" value="${pct}" style="width:72px" />
          </div>
        </div>`;
    }
    case 'ac_source':
      return `
        <div class="props-row"><label data-tooltip="Sinüs kaynağının etkin (RMS) gerilimi (Vpk = Vrms · √2)">Gerilim Etkin Değeri (Vrms)</label>
          <input class="props-input" id="prop-ac-vrms" type="number" step="any" min="0.1" value="${numVal(p.voltageRms, 12)}" />
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="Sinüs dalgasının frekansı (Hz)">Frekans (Hz)</label>
            <input class="props-input" id="prop-ac-freq" type="number" step="any" min="0.1" value="${numVal(p.frequency, 50)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="Başlangıç faz açısı (derece)">Faz Açısı (°)</label>
            <input class="props-input" id="prop-ac-phase" type="number" step="any" value="${numVal(p.phaseAngle, 0)}" /></div>
        </div>`;
    case 'capacitor': {
      const { val, unit } = pickScaledUnit(numVal(p.capacitance, 100e-6), [
        { scale: 1e-3, code: 'm' },
        { scale: 1e-6, code: 'u' },
        { scale: 1e-9, code: 'n' },
        { scale: 1e-12, code: 'p' },
      ]);
      return `
        <div class="props-row"><label data-tooltip="Kondansatör sığası (pF / nF / µF / mF)">Kapasite (C)</label>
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
        <div class="props-row"><label data-tooltip="Bobin endüktansı (µH / mH / H)">Endüktans (L)</label>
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
    case 'led': {
      const col = String(p.color || 'red');
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="LED ışık rengi">LED Rengi</label>
            <select class="props-select" id="prop-led-color">
              ${LED_COLORS.map((c) => `<option value="${c}" ${col === c ? 'selected' : ''}>${c.toUpperCase()}</option>`).join('')}
            </select></div>
          <div class="props-row" style="flex:1"><label data-tooltip="LED ileri iletim eşik gerilimi (Vf)">İleri Gerilim Vf (V)</label>
            <input class="props-input" id="prop-vf" type="number" step="any" min="0.5" value="${numVal(p.forwardVoltage, 2.0)}" /></div>
        </div>
        <div class="props-row"><label data-tooltip="Tam parlaklık (%100) referans akımı (mA)">Nominal Akım (mA)</label>
          <input class="props-input" id="prop-led-ma" type="number" step="any" min="1" value="${+(numVal(p.nominalCurrent, 0.02) * 1000).toFixed(1)}" />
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
  if (collectSemiconductorProps(comp, modal, next, readNum)) {
    return true;
  }
  if (collectPowerAnalogProps(comp, modal, next, readNum)) {
    return true;
  }
  switch (comp.type) {
    case 'dc_source':
      next.voltage = readNum('#prop-dc-v', 5, false);
      next.rInt = Math.max(0, readNum('#prop-dc-rint', 0, false));
      return true;
    case 'dc_current_source':
      next.current = readNum('#prop-ic-val', 10, false) * readNum('#prop-ic-unit', 0.001);
      return true;
    case 'pwm_source':
      next.vHigh = readNum('#prop-pwm-vh', 5, false);
      next.vLow = readNum('#prop-pwm-vl', 0, false);
      next.frequency = readNum('#prop-pwm-freq', 100);
      next.dutyCycle = Math.min(100, Math.max(0, readNum('#prop-pwm-duty', 50, false)));
      return true;
    case 'potentiometer': {
      const val = readNum('#prop-pot-val', 10);
      next.ohms = val * readNum('#prop-pot-unit', 1000);
      const pct = Math.min(100, Math.max(0, readNum('#prop-pot-wiper', 50, false)));
      next.wiperPos = pct / 100;
      return true;
    }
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
