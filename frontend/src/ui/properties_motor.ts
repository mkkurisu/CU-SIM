import { MOTOR_PRESETS, findMotorPreset } from '../data/motor_presets';
import type { Component } from '../types/circuit';

export function renderMotorFields(comp: Component): string {
  const p = comp.props || {};
  const loadPct = Math.round(Math.min(1, Math.max(0, numVal(p.loadRatio, 1.0))) * 100);
  const presetId = String(p.presetId || '');
  const preset = findMotorPreset(presetId);
  const noteText = preset?.protectionNote || String(p.protectionNote || '');
  const hasBrake = p.hasBrake !== false;
  return `
    <div class="props-row"><label>Hazır Motor Şablonu (380V 3~)</label>
      <select class="props-select" id="prop-motor-preset">
        <option value="">— Özel / Manuel Değer —</option>
        ${MOTOR_PRESETS.map(
          (m) => `<option value="${m.id}" ${presetId === m.id ? 'selected' : ''}>${escapeAttr(m.label)}</option>`
        ).join('')}
      </select>
    </div>
    <div class="props-note props-protection-note" id="prop-motor-note" ${noteText ? '' : 'hidden'}>
      ${noteText ? `<strong>Tavsiye Edilen Koruma:</strong> ${escapeAttr(noteText)}` : ''}
    </div>
    <div class="props-inline">
      <div class="props-row" style="flex:1"><label>Nominal Akım (A)</label>
        <input class="props-input" id="prop-amp" type="number" step="any" min="0.1" value="${numVal(p.nominalCurrent, 4.8)}" /></div>
      <div class="props-row" style="flex:1"><label>Güç (kW)</label>
        <input class="props-input" id="prop-kw" type="number" step="any" min="0.1" value="${numVal(p.powerKw, 2.2)}" /></div>
    </div>
    <div class="props-inline">
      <div class="props-row" style="flex:1"><label>Güç Katsayısı (cos φ)</label>
        <input class="props-input" id="prop-cosphi" type="number" step="any" min="0.1" max="1" value="${numVal(p.cosPhi, 0.83)}" /></div>
      <div class="props-row" style="flex:1"><label>Mekanik Yük (%)</label>
        <input class="props-input" id="prop-load" type="number" step="any" min="0" max="100" value="${loadPct}" /></div>
    </div>
    <div class="props-row">
      <label class="sa-check">
        <input type="checkbox" id="prop-has-brake" ${hasBrake ? 'checked' : ''} />
        <span>Elektromanyetik Fren (Balata)</span>
      </label>
      <div class="props-note" style="margin-bottom:0;margin-top:2px">
        Frenleme devreleri (dinamik / ters akım frenleme) için devre dışı bırakın.
      </div>
    </div>`;
}

export function collectMotorProps(
  next: Record<string, unknown>,
  modal: HTMLElement,
  readNum: (sel: string, fallback: number, positiveOnly?: boolean) => number
): void {
  const presetEl = modal.querySelector('#prop-motor-preset') as HTMLSelectElement | null;
  const preset = findMotorPreset(presetEl?.value);
  if (preset) {
    next.presetId = preset.id;
    next.presetApplication = preset.application;
    next.protectionNote = preset.protectionNote;
  } else {
    delete next.presetId;
    delete next.presetApplication;
    delete next.protectionNote;
  }
  next.nominalCurrent = readNum('#prop-amp', 4.8);
  next.powerKw = readNum('#prop-kw', 2.2);
  next.cosPhi = Math.min(1, Math.max(0.1, readNum('#prop-cosphi', 0.83)));
  next.loadRatio = Math.min(100, Math.max(0, readNum('#prop-load', 100, false))) / 100;
  const brakeEl = modal.querySelector('#prop-has-brake') as HTMLInputElement | null;
  next.hasBrake = Boolean(brakeEl?.checked);
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
