import { getSemiconductorPresets } from '../data/semiconductor_presets';
import type { Component } from '../types/circuit';

export interface PowerFieldSpec {
  id: string;
  key: string;
  label: string;
  tip?: string;
  def: number | boolean;
  scale?: number;
  min?: number;
  max?: number;
  kind?: 'checkbox';
}

export const POWER_FIELD_SPECS: Record<string, PowerFieldSpec[]> = {
  scr: [
    { id: 'trig', key: 'triggerI', label: 'Tetikleme Akımı Igt (mA)', tip: 'Kapı (G) tetikleme eşik akımı', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'hold', key: 'holdingI', label: 'Tutma Akımı Ih (mA)', tip: 'İletimde kalmak için gereken min. anot akımı', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'ron', key: 'rOn', label: 'İletim Direnci Ron (Ω)', def: 0.05, min: 0.001 },
    { id: 'roff', key: 'rOff', label: 'Kesim Direnci Roff (MΩ)', def: 1e6, scale: 1e-6, min: 0.01 },
    { id: 'rg', key: 'gResistance', label: 'Kapı Direnci Rg (Ω)', def: 50, min: 0.1 },
    { id: 'vf', key: 'vf', label: 'İleri Eşik Vf (V)', def: 0.7, min: 0 },
  ],
  gto: [
    { id: 'trig', key: 'triggerI', label: 'Tetikleme Akımı Igt (mA)', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'hold', key: 'holdingI', label: 'Tutma Akımı Ih (mA)', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'tog', key: 'turnOffGain', label: 'Kapama Kazancı (βq)', tip: 'Ia / Ig_neg kapama oranı', def: 4.0, min: 0.5 },
    { id: 'ron', key: 'rOn', label: 'İletim Direnci Ron (Ω)', def: 0.05, min: 0.001 },
    { id: 'roff', key: 'rOff', label: 'Kesim Direnci Roff (MΩ)', def: 1e6, scale: 1e-6, min: 0.01 },
    { id: 'rg', key: 'gResistance', label: 'Kapı Direnci Rg (Ω)', def: 50, min: 0.1 },
    { id: 'vf', key: 'vf', label: 'İleri Eşik Vf (V)', def: 0.7, min: 0 },
  ],
  diac: [
    { id: 'vbo', key: 'vbo', label: 'Kırılma Gerilimi Vbo (V)', tip: 'İki yönlü tetikleme eşiği', def: 32.0, min: 1 },
    { id: 'hold', key: 'holdingI', label: 'Tutma Akımı Ih (mA)', def: 0.005, scale: 1000, min: 0.01 },
    { id: 'ron', key: 'rOn', label: 'İletim Direnci Ron (Ω)', def: 10.0, min: 0.01 },
    { id: 'roff', key: 'rOff', label: 'Kesim Direnci Roff (MΩ)', def: 1e7, scale: 1e-6, min: 0.01 },
  ],
  triac: [
    { id: 'trig', key: 'triggerI', label: 'Tetikleme Akımı Igt (mA)', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'hold', key: 'holdingI', label: 'Tutma Akımı Ih (mA)', def: 0.01, scale: 1000, min: 0.01 },
    { id: 'rg', key: 'gResistance', label: 'Kapı Direnci Rg (Ω)', def: 50, min: 0.1 },
    { id: 'ron', key: 'rOn', label: 'İletim Direnci Ron (Ω)', def: 0.05, min: 0.001 },
    { id: 'roff', key: 'rOff', label: 'Kesim Direnci Roff (MΩ)', def: 1e6, scale: 1e-6, min: 0.01 },
    { id: 'vf', key: 'vf', label: 'Eşik Gerilimi Vf (V)', def: 0.7, min: 0 },
  ],
  igbt: [
    { id: 'vt', key: 'vt', label: 'Kapı Eşiği Vge(th) (V)', def: 4.0, min: 0.2 },
    { id: 'k', key: 'k', label: 'İletkenlik K (A/V²)', def: 1.0, min: 0.01 },
    { id: 'vsat', key: 'vceSat', label: 'Vce(sat) (V)', def: 1.5, min: 0.05 },
    { id: 'ron', key: 'rOn', label: 'İletim Direnci Ron (Ω)', def: 0.1, min: 0.001 },
    { id: 'bdiode', key: 'bodyDiode', label: 'Ters Koruma Diyodu (Anti-Paralel)', def: false, kind: 'checkbox' },
  ],
  transformer_1ph: [
    { id: 'ratio', key: 'turnsRatio', label: 'Sarım Oranı (Np / Ns)', tip: 'Örn. 18.33 → 220V→12V', def: 10.0, min: 0.01 },
    { id: 'lp', key: 'lPrimary', label: 'Primer İndüktansı Lp (H)', def: 4.0, min: 0.001 },
    { id: 'coup', key: 'coupling', label: 'Kuplaj Katsayısı k', def: 0.9999, min: 0.1, max: 0.99999 },
    { id: 'rp', key: 'rPrimary', label: 'Primer Sargı Direnci Rp (Ω)', def: 10.0, min: 0 },
    { id: 'rs', key: 'rSecondary', label: 'Sekonder Sargı Direnci Rs (Ω)', def: 0.5, min: 0 },
  ],
  transformer_ct: [
    { id: 'ratio', key: 'turnsRatio', label: 'Toplam Oran (Np / Nsec)', tip: 'Her yarım sargı Vs/2 üretir', def: 10.0, min: 0.01 },
    { id: 'lp', key: 'lPrimary', label: 'Primer İndüktansı Lp (H)', def: 4.0, min: 0.001 },
    { id: 'coup', key: 'coupling', label: 'Kuplaj Katsayısı k', def: 0.9999, min: 0.1, max: 0.99999 },
    { id: 'rp', key: 'rPrimary', label: 'Primer Sargı Direnci Rp (Ω)', def: 10.0, min: 0 },
    { id: 'rs', key: 'rSecondary', label: 'Toplam Sekonder Direnç Rs (Ω)', def: 0.5, min: 0 },
  ],
  opamp: [
    { id: 'gain', key: 'gain', label: 'Açık Çevrim Kazanç (Aol)', def: 1e5, min: 1 },
    { id: 'vpos', key: 'vPos', label: 'Pozitif Ray +Vcc (V)', def: 15.0, min: -100 },
    { id: 'vneg', key: 'vNeg', label: 'Negatif Ray −Vee (V)', def: -15.0, min: -100 },
    { id: 'rin', key: 'rIn', label: 'Giriş Empedansı Rin (MΩ)', def: 1e7, scale: 1e-6, min: 0.001 },
  ],
  optocoupler: [
    { id: 'ctr', key: 'ctr', label: 'Akım Aktarım Oranı CTR', tip: 'Ic / If (1.0 = %100)', def: 1.0, min: 0.01 },
    { id: 'vf', key: 'vf', label: 'LED İleri Gerilimi Vf (V)', def: 1.2, min: 0.2 },
    { id: 'vsat', key: 'vceSat', label: 'Transistör Vce(sat) (V)', def: 0.2, min: 0.01 },
  ],
  reg_78xx: [
    { id: 'vout', key: 'vOut', label: 'Çıkış Gerilimi Vout (V)', def: 5.0, min: 1.2 },
    { id: 'vdrop', key: 'vDropout', label: 'Dropout Gerilimi (V)', def: 2.0, min: 0.1 },
    { id: 'imax', key: 'iMax', label: 'Akım Sınırı Imax (A)', def: 1.0, min: 0.05 },
  ],
  reg_lm317: [
    { id: 'vref', key: 'vRef', label: 'Referans Gerilimi Vref (V)', def: 1.25, min: 0.5 },
    { id: 'iadj', key: 'iAdj', label: 'ADJ Akımı (µA)', def: 50e-6, scale: 1e6, min: 0 },
    { id: 'vdrop', key: 'vDropout', label: 'Dropout Gerilimi (V)', def: 2.0, min: 0.1 },
    { id: 'imax', key: 'iMax', label: 'Akım Sınırı Imax (A)', def: 1.5, min: 0.05 },
  ],
};

export function renderPowerAnalogFields(comp: Component): string | null {
  const specs = POWER_FIELD_SPECS[comp.type];
  if (!specs) return null;
  const p = comp.props || {};
  const presets = getSemiconductorPresets(comp.type);
  const curPreset = String(p.presetId || '');

  const presetHtml = presets.length > 0 ? `
    <div class="props-row">
      <label data-tooltip="Katalog önayarı seçildiğinde parametreler otomatik doldurulur">Model / Katalog Önayar</label>
      <select class="props-select" id="prop-pwr-preset">
        <option value="" ${!presets.some((x) => x.id === curPreset) ? 'selected' : ''}>Özel (Manuel)</option>
        ${presets.map((pr) => `<option value="${pr.id}" ${curPreset === pr.id ? 'selected' : ''}>${esc(pr.label)}</option>`).join('')}
      </select>
    </div>` : '';

  const rows: string[] = [];
  const nums = specs.filter((s) => s.kind !== 'checkbox');
  for (let i = 0; i < nums.length; i += 2) {
    const pair = nums.slice(i, i + 2).map((f) => renderNumInput(f, p)).join('');
    rows.push(`<div class="props-inline">${pair}</div>`);
  }
  for (const f of specs) {
    if (f.kind !== 'checkbox') continue;
    const chk = Boolean(p[f.key] ?? f.def) ? 'checked' : '';
    rows.push(`<div class="props-row"><label class="props-check"><input type="checkbox" id="prop-pwr-${f.id}" ${chk} /> ${esc(f.label)}</label></div>`);
  }
  return `${presetHtml}${rows.join('')}`;
}

function renderNumInput(f: PowerFieldSpec, p: Record<string, unknown>): string {
  const raw = typeof p[f.key] === 'number' && Number.isFinite(p[f.key]) ? (p[f.key] as number) : Number(f.def);
  const scaled = Number(((raw) * (f.scale ?? 1)).toPrecision(6));
  const tip = f.tip ? ` data-tooltip="${esc(f.tip)}"` : '';
  const minAttr = f.min !== undefined ? ` min="${f.min}"` : '';
  const maxAttr = f.max !== undefined ? ` max="${f.max}"` : '';
  return `<div class="props-row" style="flex:1"><label${tip}>${esc(f.label)}</label>
    <input class="props-input" id="prop-pwr-${f.id}" type="number" step="any"${minAttr}${maxAttr} value="${scaled}" /></div>`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
