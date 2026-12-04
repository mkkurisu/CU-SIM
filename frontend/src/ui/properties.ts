import { findMotorPreset } from '../data/motor_presets';
import type { Component, SymbolStandard } from '../types/circuit';
import { collectSpecificProps, renderSpecificFields } from './properties_fields';
import { getSliderDefs, renderPropertiesSliderControls, togglePinnedSlider } from './sliders';

const FIXED_LABEL_TYPES = new Set(['src_l1', 'src_l2', 'src_l3', 'src_n', 'ground_pe']);
const COIL_TYPES = new Set(['contactor_coil', 'timer_coil', 'timer_tof_coil']);
const CONTACT_TYPES = new Set([
  'contact_no',
  'contact_nc',
  'contact_3no',
  'contact_3nc',
  'timer_contact_no',
  'timer_contact_nc',
]);
const SUGGESTION_SOURCES = new Set(['contactor_coil', 'timer_coil', 'timer_tof_coil', 'thermal_relay']);

export interface PropertiesResult {
  label: string;
  props: Record<string, unknown>;
}

export function openPropertiesPopup(
  comp: Component,
  clientX: number,
  clientY: number,
  standard: SymbolStandard,
  allComponents: Component[],
  onSave: (updated: PropertiesResult) => void,
  onCancel?: () => void,
  onSlidersChange?: () => void
): void {
  document.querySelector('.props-backdrop')?.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'props-backdrop';

  const modal = document.createElement('div');
  modal.className = 'props-modal';
  modal.style.left = `${Math.min(window.innerWidth - 356, Math.max(12, clientX))}px`;
  modal.style.top = `${Math.min(window.innerHeight - 440, Math.max(12, clientY))}px`;

  const isText = comp.type === 'text_note';
  const isFixedLabel = FIXED_LABEL_TYPES.has(comp.type);
  const isCoil = COIL_TYPES.has(comp.type);
  const isContact = CONTACT_TYPES.has(comp.type);

  const suggestions = isContact
    ? Array.from(
        new Set(
          allComponents
            .filter((c) => SUGGESTION_SOURCES.has(c.type) && c.label.trim() !== '')
            .map((c) => c.label.trim())
        )
      ).sort((a, b) => a.localeCompare(b, 'tr'))
    : [];

  const labelTitle = isContact
    ? 'Eşleşecek Bobin / ZR / Termik İsmi'
    : isCoil
    ? 'Bobin İsmi (Maks. 3 Karakter)'
    : 'Eleman İsmi (Label)';

  const labelBlock = isText
    ? ''
    : `
      <div class="props-row">
        <label>${labelTitle}</label>
        <input class="props-input" id="prop-label" type="text"
          value="${escapeHtml(comp.label)}"
          ${isContact ? 'list="prop-label-list"' : ''}
          ${isFixedLabel ? 'disabled' : ''}
          ${isCoil ? 'maxlength="3"' : ''} />
        ${
          isContact
            ? `<datalist id="prop-label-list">${suggestions.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}</datalist>
               ${
                 suggestions.length > 0
                   ? `<div class="props-suggestions">${suggestions
                       .map((s) => `<button type="button" class="props-chip" data-lbl="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
                       .join('')}</div>`
                   : '<div class="props-note" style="margin-bottom:0">Tuvalde henüz bobin veya termik röle yok.</div>'
               }`
            : ''
        }
      </div>`;

  modal.innerHTML = `
    <div class="props-header">${isText ? 'Metin Özellikleri' : `Özellikler — ${escapeHtml(comp.label)}`}</div>
    <form id="props-form">
      ${labelBlock}
      ${renderSpecificFields(comp, standard)}
      ${renderPropertiesSliderControls(comp)}
      <div class="props-actions">
        <button type="button" class="btn" id="prop-cancel">İptal</button>
        <button type="submit" class="btn btn-primary">Kaydet</button>
      </div>
    </form>
  `;

  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const cancel = () => {
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
    onCancel?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cancel();
  };
  window.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) cancel();
  });
  modal.querySelector('#prop-cancel')?.addEventListener('click', cancel);

  const labelInput = modal.querySelector('#prop-label') as HTMLInputElement | null;
  const textInput = modal.querySelector('#prop-text') as HTMLInputElement | null;

  modal.querySelectorAll<HTMLButtonElement>('.props-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (labelInput && chip.dataset.lbl) labelInput.value = chip.dataset.lbl;
    });
  });

  const fontRange = modal.querySelector('#prop-font-range') as HTMLInputElement | null;
  const fontSize = modal.querySelector('#prop-font-size') as HTMLInputElement | null;
  const colorInput = modal.querySelector('#prop-text-color') as HTMLInputElement | null;
  fontRange?.addEventListener('input', () => {
    if (fontSize) fontSize.value = fontRange.value;
  });
  fontSize?.addEventListener('input', () => {
    if (fontRange) fontRange.value = fontSize.value;
  });
  modal.querySelectorAll<HTMLButtonElement>('.color-swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      if (colorInput && sw.dataset.color) colorInput.value = sw.dataset.color;
    });
  });

  const presetSel = modal.querySelector('#prop-motor-preset') as HTMLSelectElement | null;
  const noteEl = modal.querySelector('#prop-motor-note') as HTMLElement | null;
  const kwEl = modal.querySelector('#prop-kw') as HTMLInputElement | null;
  const ampEl = modal.querySelector('#prop-amp') as HTMLInputElement | null;
  const cosEl = modal.querySelector('#prop-cosphi') as HTMLInputElement | null;

  presetSel?.addEventListener('change', () => {
    const preset = findMotorPreset(presetSel.value);
    if (!preset) {
      if (noteEl) { noteEl.hidden = true; noteEl.innerHTML = ''; }
      return;
    }
    if (kwEl) kwEl.value = String(preset.powerKw);
    if (ampEl) ampEl.value = String(preset.nominalCurrent);
    if (cosEl) cosEl.value = String(preset.cosPhi);
    if (noteEl) {
      noteEl.innerHTML = `<strong>Tavsiye Edilen Koruma:</strong> ${escapeHtml(preset.protectionNote)}`;
      noteEl.hidden = false;
    }
  });

  // Switch catalog to Custom/Manual automatically when fixed motor specs are manually edited.
  for (const el of [kwEl, ampEl, cosEl]) {
    el?.addEventListener('input', () => {
      if (presetSel && presetSel.value !== '') {
        presetSel.value = '';
        if (noteEl) { noteEl.hidden = true; noteEl.innerHTML = ''; }
      }
    });
  }

  const sliderDefs = getSliderDefs(comp);
  modal.querySelectorAll<HTMLButtonElement>('.props-slider-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sliderKey;
      const def = sliderDefs.find((d) => d.key === key);
      if (!key || !def) return;
      const pinned = togglePinnedSlider(comp, key);
      btn.classList.toggle('pinned', pinned);
      btn.textContent = pinned ? `Sürgüden Kaldır (${def.title})` : `Sürgülere Ekle (${def.title})`;
      onSlidersChange?.();
    });
  });

  if (textInput) {
    textInput.focus();
    textInput.select();
  } else if (labelInput && !isFixedLabel) {
    labelInput.focus();
    labelInput.select();
  }

  modal.querySelector('#props-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nextProps = collectSpecificProps(comp, modal);
    let nextLabel = isText
      ? String(nextProps.text || 'Metin')
      : isFixedLabel
      ? comp.label
      : labelInput?.value.trim() || comp.label;
    if (isCoil) nextLabel = nextLabel.slice(0, 3);
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
    onSave({ label: nextLabel, props: nextProps });
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
