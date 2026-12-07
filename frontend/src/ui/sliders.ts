import type { Component, PinnedSliderEntry } from '../types/circuit';
import { formatNum, getSliderDefs, getSliderFallback, type SliderParamDef } from './slider_defs';

export { getSliderDefs, type SliderParamDef };

let globalWheelInstalled = false;

export function installGlobalSliderWheel(): void {
  if (globalWheelInstalled) return;
  globalWheelInstalled = true;

  window.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.deltaY === 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const range =
        (target.closest('input[type="range"]') as HTMLInputElement | null) ||
        (target
          .closest('.slider-card, .elec-ctrl-group, .vp-slider-row, .props-row, .scope-props-slider-row')
          ?.querySelector('input[type="range"]') as HTMLInputElement | null);
      if (!range || range.disabled) return;

      e.preventDefault();
      e.stopPropagation();

      const min = parseFloat(range.min || '0');
      const max = parseFloat(range.max || '100');
      if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return;
      const attrStep = parseFloat(range.step || '1');
      const fineAttr = parseFloat(range.dataset.wheelFine || '');
      const normalAttr = parseFloat(range.dataset.wheelStep || '');
      const fine = Number.isFinite(fineAttr) && fineAttr > 0 ? fineAttr : attrStep > 0 ? attrStep : (max - min) / 200;
      const normal =
        Number.isFinite(normalAttr) && normalAttr > 0
          ? normalAttr
          : (max - min) / fine >= 25
          ? Math.max(fine, roundSmartStep((max - min) / 25))
          : fine;

      const cur = parseFloat(range.value || String(min));
      const dir = e.deltaY < 0 ? 1 : -1;
      const delta = e.shiftKey ? fine : normal;
      const snapBase = attrStep > 0 ? attrStep : fine;
      const rawNext = Math.min(max, Math.max(min, (Number.isFinite(cur) ? cur : min) + dir * delta));
      const snapped = min + Math.round((rawNext - min) / snapBase) * snapBase;
      const next = Math.min(max, Math.max(min, +snapped.toPrecision(7)));
      if (Math.abs(next - cur) < 1e-12) return;

      range.value = String(next);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      if (!range.classList.contains('slider-range')) {
        range.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
    { passive: false }
  );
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

      const fallback = getSliderFallback(def.key, comp.type);
      const curRaw = numProp(comp.props?.[def.key], fallback);
      let uiVal = Math.min(max, Math.max(min, def.fromProp(curRaw)));

      const card = document.createElement('div');
      card.className = 'slider-card';
      card.setAttribute('data-tooltip', 'Fare tekerleği ile ayarla • Shift + Tekerlek: 10× ince ayar');
      card.innerHTML = `
        <div class="slider-card-header">
          <span class="slider-title">${esc(comp.label)} • ${esc(def.title)}</span>
          <div class="slider-meta">
            <span class="slider-val">${esc(def.format(uiVal))}</span>
            <button type="button" class="slider-remove" data-tooltip="Sürgüden Kaldır">×</button>
          </div>
        </div>
        <input class="slider-range" type="range" min="${min}" max="${max}" step="${fineStep}"
          data-wheel-step="${normalStep}" data-wheel-fine="${fineStep}" value="${uiVal}" />
        <div class="slider-bounds"><span>${formatNum(min, 2)}</span><span>${formatNum(max, 2)} ${esc(def.unit)}</span></div>
      `;

      const valEl = card.querySelector('.slider-val') as HTMLElement;
      const rangeEl = card.querySelector('.slider-range') as HTMLInputElement;

      rangeEl.addEventListener('input', () => {
        uiVal = parseFloat(rangeEl.value);
        valEl.textContent = def.format(uiVal);
        onLiveChange(comp.id, def.key, def.toProp(uiVal));
      });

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
