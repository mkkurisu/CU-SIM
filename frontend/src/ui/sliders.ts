import type { Component } from '../types/circuit';

export interface SliderParamDef {
  key: string;
  title: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  fromProp: (v: number) => number;
  toProp: (v: number) => number;
  format: (v: number) => string;
}

export function getSliderDefs(comp: Component): SliderParamDef[] {
  const p = comp.props || {};
  switch (comp.type) {
    case 'motor_3ph':
    case 'motor_3ph_6pin':
      return [
        {
          key: 'loadRatio',
          title: 'Mekanik Yük',
          unit: '%',
          min: 0,
          max: 100,
          step: 1,
          fromProp: (v) => Math.round(Math.min(1, Math.max(0, v)) * 100),
          toProp: (v) => Math.min(100, Math.max(0, v)) / 100,
          format: (v) => `%${Math.round(v)}`,
        },
      ];
    case 'resistor': {
      const cur = numProp(p.ohms, 1000);
      const min = cur <= 20 ? 0.1 : cur <= 500 ? 1 : 10;
      const max = cur <= 20 ? 50 : cur <= 500 ? 1000 : Math.max(5000, Math.ceil(cur * 3));
      const step = cur <= 20 ? 0.1 : cur <= 500 ? 1 : 10;
      return [
        {
          key: 'ohms',
          title: 'Direnç',
          unit: 'Ω',
          min,
          max,
          step,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(2)} kΩ` : `${Number(v.toFixed(1))} Ω`),
        },
      ];
    }
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_3ph':
      return [
        {
          key: 'voltageRms',
          title: 'Gerilim (RMS)',
          unit: 'V',
          min: 0,
          max: 400,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${Math.round(v)} V`,
        },
        {
          key: 'frequency',
          title: 'Frekans',
          unit: 'Hz',
          min: 10,
          max: 120,
          step: 1,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${Math.round(v)} Hz`,
        },
      ];
    case 'timer_coil':
    case 'timer_tof_coil':
      return [
        {
          key: 'delaySec',
          title: 'Gecikme Süresi',
          unit: 'sn',
          min: 0.2,
          max: 30,
          step: 0.2,
          fromProp: (v) => v,
          toProp: (v) => v,
          format: (v) => `${v.toFixed(1)} sn`,
        },
      ];
    default:
      return [];
  }
}

export function getPinnedSliderKeys(comp: Component): string[] {
  const raw = comp.props?.sliders;
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(getSliderDefs(comp).map((d) => d.key));
  return raw.filter((k): k is string => typeof k === 'string' && allowed.has(k));
}

export function togglePinnedSlider(comp: Component, key: string): boolean {
  if (!comp.props) comp.props = {};
  const list = getPinnedSliderKeys(comp);
  const idx = list.indexOf(key);
  if (idx >= 0) {
    list.splice(idx, 1);
    comp.props.sliders = list;
    return false;
  }
  list.push(key);
  comp.props.sliders = list;
  return true;
}

export function renderPropertiesSliderControls(comp: Component): string {
  const defs = getSliderDefs(comp);
  if (defs.length === 0) return '';
  const pinned = new Set(getPinnedSliderKeys(comp));
  return `
    <div class="props-slider-section">
      <div class="props-slider-title">Canlı Sürgü Kontrolü</div>
      <div class="props-slider-btns">
        ${defs
          .map((d) => {
            const on = pinned.has(d.key);
            return `<button type="button" class="props-slider-btn ${on ? 'pinned' : ''}" data-slider-key="${d.key}">
              ${on ? `Sürgüden Kaldır (${esc(d.title)})` : `Sürgülere Ekle (${esc(d.title)})`}
            </button>`;
          })
          .join('')}
      </div>
    </div>`;
}

export function renderSlidersTab(
  body: HTMLElement,
  components: Component[],
  onLiveChange: (compId: string, key: string, propValue: number) => void,
  onRemove: (compId: string, key: string) => void
): void {
  const list = document.createElement('div');
  list.className = 'sliders-list';
  body.appendChild(list);

  let count = 0;
  for (const comp of components) {
    const defs = getSliderDefs(comp);
    const pinned = new Set(getPinnedSliderKeys(comp));
    for (const def of defs) {
      if (!pinned.has(def.key)) continue;
      count++;
      const fallback = def.key === 'loadRatio' ? 1.0 : def.key === 'voltageRms' ? 220 : def.key === 'frequency' ? 50 : def.key === 'delaySec' ? 3 : 1000;
      const curRaw = numProp(comp.props?.[def.key], fallback);
      const uiVal = Math.min(def.max, Math.max(def.min, def.fromProp(curRaw)));

      const card = document.createElement('div');
      card.className = 'slider-card';
      card.innerHTML = `
        <div class="slider-card-header">
          <span class="slider-title">${esc(comp.label)} • ${esc(def.title)}</span>
          <div class="slider-meta">
            <span class="slider-val">${esc(def.format(uiVal))}</span>
            <button type="button" class="slider-remove" title="Sürgüden Kaldır">×</button>
          </div>
        </div>
        <input class="slider-range" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${uiVal}" />
      `;
      const valEl = card.querySelector('.slider-val') as HTMLElement;
      const rangeEl = card.querySelector('.slider-range') as HTMLInputElement;
      rangeEl.addEventListener('input', () => {
        const num = parseFloat(rangeEl.value);
        valEl.textContent = def.format(num);
        onLiveChange(comp.id, def.key, def.toProp(num));
      });
      card.querySelector('.slider-remove')?.addEventListener('click', () => {
        onRemove(comp.id, def.key);
      });
      list.appendChild(card);
    }
  }

  if (count === 0) {
    list.innerHTML =
      '<div class="palette-empty">Henüz sürgü eklenmedi.<br/><br/>Bir elemana <b>Sağ Tık</b> yapıp <b>"Sürgülere Ekle"</b> butonunu kullanın.</div>';
  }
}

function numProp(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
