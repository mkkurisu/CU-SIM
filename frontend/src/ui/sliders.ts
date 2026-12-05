import type { Component, PinnedSliderEntry } from '../types/circuit';
import { formatNum, getSliderDefs, getSliderFallback, type SliderParamDef } from './slider_defs';

export { getSliderDefs, type SliderParamDef };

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

      const fallback = comp.type === 'ac_source' && def.key === 'voltageRms' ? 12 : getSliderFallback(def.key);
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

function numProp(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
