import type { Component, PinnedSliderEntry } from '../types/circuit';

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
          format: (v) => `%${formatNum(v, 1)}`,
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
          format: (v) => (v >= 1000 ? `${formatNum(v / 1000, 3)} kΩ` : `${formatNum(v, 2)} Ω`),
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
          format: (v) => `${formatNum(v, 2)} V`,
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
          format: (v) => `${formatNum(v, 2)} Hz`,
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
          format: (v) => `${formatNum(v, 2)} sn`,
        },
      ];
    default:
      return [];
  }
}

export function getPinnedSliderEntries(comp: Component): PinnedSliderEntry[] {
  const raw = comp.props?.sliders;
  if (!Array.isArray(raw)) return [];
  const defs = new Map(getSliderDefs(comp).map((d) => [d.key, d]));
  const out: PinnedSliderEntry[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (typeof item === 'string' && defs.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push({ key: item });
    } else if (item && typeof item === 'object') {
      const rec = item as Partial<PinnedSliderEntry>;
      if (typeof rec.key === 'string' && defs.has(rec.key) && !seen.has(rec.key)) {
        seen.add(rec.key);
        out.push({
          key: rec.key,
          min: typeof rec.min === 'number' && Number.isFinite(rec.min) ? rec.min : undefined,
          max: typeof rec.max === 'number' && Number.isFinite(rec.max) ? rec.max : undefined,
        });
      }
    }
  }
  return out;
}

export function removePinnedSlider(comp: Component, key: string): void {
  if (!comp.props) return;
  comp.props.sliders = getPinnedSliderEntries(comp).filter((e) => e.key !== key);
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
    const defs = new Map(getSliderDefs(comp).map((d) => [d.key, d]));
    const entries = getPinnedSliderEntries(comp);
    for (const entry of entries) {
      const def = defs.get(entry.key);
      if (!def) continue;
      count++;
      const min = entry.min ?? def.min;
      const max = entry.max !== undefined && entry.max > min ? entry.max : Math.max(min + 1, def.max);
      const normalStep = roundSmartStep((max - min) / 100);
      const fineStep = +(normalStep / 10).toPrecision(4);

      const fallback =
        def.key === 'loadRatio'
          ? 1.0
          : def.key === 'voltageRms'
          ? 220
          : def.key === 'frequency'
          ? 50
          : def.key === 'delaySec'
          ? 3
          : 1000;
      const curRaw = numProp(comp.props?.[def.key], fallback);
      let uiVal = Math.min(max, Math.max(min, def.fromProp(curRaw)));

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
        <input class="slider-range" type="range" min="${min}" max="${max}" step="${fineStep}" value="${uiVal}" />
        <div class="slider-bounds"><span>${formatNum(min, 2)}</span><span>${formatNum(max, 2)} ${esc(def.unit)}</span></div>
      `;

      const valEl = card.querySelector('.slider-val') as HTMLElement;
      const rangeEl = card.querySelector('.slider-range') as HTMLInputElement;

      const applyVal = (next: number) => {
        const clamped = Math.min(max, Math.max(min, next));
        uiVal = Math.round(clamped / fineStep) * fineStep;
        uiVal = Math.min(max, Math.max(min, +uiVal.toPrecision(6)));
        rangeEl.value = String(uiVal);
        valEl.textContent = def.format(uiVal);
        onLiveChange(comp.id, def.key, def.toProp(uiVal));
      };

      rangeEl.addEventListener('input', () => {
        uiVal = parseFloat(rangeEl.value);
        valEl.textContent = def.format(uiVal);
        onLiveChange(comp.id, def.key, def.toProp(uiVal));
      });

      card.addEventListener(
        'wheel',
        (e: WheelEvent) => {
          e.preventDefault();
          e.stopPropagation();
          const dir = e.deltaY < 0 ? 1 : -1;
          const step = e.shiftKey ? fineStep : normalStep;
          applyVal(uiVal + dir * step);
        },
        { passive: false }
      );

      card.querySelector('.slider-remove')?.addEventListener('click', () => {
        onRemove(comp.id, def.key);
      });
      list.appendChild(card);
    }
  }

  if (count === 0) {
    list.innerHTML =
      '<div class="palette-empty">Henüz sürgü eklenmedi.<br/><br/>Bir elemana <b>Sağ Tık</b> yapıp <b>"Sürgü Ekle"</b> seçeneğini kullanın.</div>';
  }
}

function roundSmartStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0.1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const nice = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
  return +(nice * mag).toPrecision(4);
}

function formatNum(v: number, maxDec: number): string {
  return Number(v.toFixed(maxDec)).toString();
}

function numProp(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
