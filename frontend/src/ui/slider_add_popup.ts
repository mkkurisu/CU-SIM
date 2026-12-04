import type { Component, PinnedSliderEntry } from '../types/circuit';
import { getPinnedSliderEntries, getSliderDefs } from './sliders';

export function openSliderAddPopup(
  comp: Component,
  clientX: number,
  clientY: number,
  onCommit: (entries: PinnedSliderEntry[]) => void
): void {
  document.querySelector('.slider-add-backdrop')?.remove();

  const defs = getSliderDefs(comp);
  const existingMap = new Map(getPinnedSliderEntries(comp).map((e) => [e.key, e]));

  const backdrop = document.createElement('div');
  backdrop.className = 'props-backdrop slider-add-backdrop';

  const modal = document.createElement('div');
  modal.className = 'props-modal';
  modal.style.left = `${Math.min(window.innerWidth - 360, Math.max(12, clientX))}px`;
  modal.style.top = `${Math.min(window.innerHeight - 380, Math.max(12, clientY))}px`;

  if (defs.length === 0) {
    modal.innerHTML = `
      <div class="props-header">Sürgü Ekle — ${esc(comp.label)}</div>
      <p class="confirm-message">Bu eleman için canlı sürgüye eklenebilir bir parametre bulunmuyor.</p>
      <div class="props-actions">
        <button type="button" class="btn btn-primary" id="sa-close">Tamam</button>
      </div>
    `;
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    const close = () => {
      window.removeEventListener('keydown', onKey);
      backdrop.remove();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
    modal.querySelector('#sa-close')?.addEventListener('click', close);
    return;
  }

  modal.innerHTML = `
    <div class="props-header">Sürgü Ekle — ${esc(comp.label)}</div>
    <form id="sa-form">
      <div class="sa-list">
        ${defs
          .map((d) => {
            const cur = existingMap.get(d.key);
            const checked = cur !== undefined;
            const minVal = cur?.min ?? d.min;
            const maxVal = cur?.max ?? d.max;
            return `
            <div class="sa-item" data-key="${d.key}">
              <label class="sa-check">
                <input type="checkbox" class="sa-toggle" ${checked ? 'checked' : ''} />
                <span>${esc(d.title)} (${esc(d.unit)})</span>
              </label>
              <div class="props-inline">
                <div class="props-row" style="flex:1;margin-bottom:0">
                  <label>Min</label>
                  <input type="number" step="any" class="props-input sa-min" value="${minVal}" />
                </div>
                <div class="props-row" style="flex:1;margin-bottom:0">
                  <label>Max</label>
                  <input type="number" step="any" class="props-input sa-max" value="${maxVal}" />
                </div>
              </div>
            </div>`;
          })
          .join('')}
      </div>
      <div class="props-note" id="sa-error" style="color:var(--danger)" hidden></div>
      <div class="props-actions">
        <button type="button" class="btn" id="sa-cancel">İptal</button>
        <button type="submit" class="btn btn-primary">Uygula</button>
      </div>
    </form>
  `;

  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const close = () => {
    window.removeEventListener('keydown', onKey);
    backdrop.remove();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  window.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  modal.querySelector('#sa-cancel')?.addEventListener('click', close);

  const errEl = modal.querySelector('#sa-error') as HTMLElement;
  modal.querySelector('#sa-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const result: PinnedSliderEntry[] = [];
    for (const row of Array.from(modal.querySelectorAll<HTMLElement>('.sa-item'))) {
      const key = row.dataset.key || '';
      const def = defs.find((d) => d.key === key);
      const checked = (row.querySelector('.sa-toggle') as HTMLInputElement).checked;
      if (!def || !checked) continue;

      const minVal = parseFloat((row.querySelector('.sa-min') as HTMLInputElement).value);
      const maxVal = parseFloat((row.querySelector('.sa-max') as HTMLInputElement).value);
      if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal) {
        errEl.textContent = `${def.title}: Max değeri Min değerinden büyük olmalıdır.`;
        errEl.hidden = false;
        return;
      }
      result.push({ key, min: minVal, max: maxVal });
    }
    if (!comp.props) comp.props = {};
    comp.props.sliders = result;
    close();
    onCommit(result);
  });
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
