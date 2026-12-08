import { findSemiconductorPreset } from '../data/semiconductor_presets';
import type { Component } from '../types/circuit';
import { POWER_FIELD_SPECS } from './properties_power_fields';

export function bindPowerAnalogPropertyEvents(comp: Component, modal: HTMLElement): void {
  const specs = POWER_FIELD_SPECS[comp.type];
  if (!specs) return;

  const presetSel = modal.querySelector('#prop-pwr-preset') as HTMLSelectElement | null;
  presetSel?.addEventListener('change', () => {
    const preset = findSemiconductorPreset(comp.type, presetSel.value);
    if (!preset) return;
    for (const f of specs) {
      const val = preset.props[f.key];
      if (val === undefined) continue;
      const el = modal.querySelector(`#prop-pwr-${f.id}`) as HTMLInputElement | null;
      if (!el) continue;
      if (f.kind === 'checkbox') {
        el.checked = Boolean(val);
      } else if (typeof val === 'number') {
        el.value = String(Number((val * (f.scale ?? 1)).toPrecision(6)));
      }
    }
  });

  modal.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((inp) => {
    if (inp.id === 'prop-pwr-preset' || inp.id === 'prop-label') return;
    inp.addEventListener('input', () => { if (presetSel) presetSel.value = ''; });
    inp.addEventListener('change', () => { if (presetSel) presetSel.value = ''; });
  });
}

export function collectPowerAnalogProps(
  comp: Component,
  modal: HTMLElement,
  next: Record<string, unknown>,
  readNum: (sel: string, fallback: number, positiveOnly?: boolean) => number
): boolean {
  const specs = POWER_FIELD_SPECS[comp.type];
  if (!specs) return false;

  const presetEl = modal.querySelector('#prop-pwr-preset') as HTMLSelectElement | null;
  if (presetEl) next.presetId = presetEl.value || '';

  for (const f of specs) {
    const sel = `#prop-pwr-${f.id}`;
    if (f.kind === 'checkbox') {
      next[f.key] = Boolean((modal.querySelector(sel) as HTMLInputElement | null)?.checked);
      continue;
    }
    const scale = f.scale ?? 1;
    const fbDisp = Number(f.def) * scale;
    const positiveOnly = (f.min ?? 0) > 0;
    let disp = readNum(sel, fbDisp, positiveOnly);
    if (f.min !== undefined) disp = Math.max(f.min, disp);
    if (f.max !== undefined) disp = Math.min(f.max, disp);
    next[f.key] = disp / scale;
  }
  return true;
}
