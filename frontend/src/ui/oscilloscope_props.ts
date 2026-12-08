import {
  DEFAULT_SCOPE_INFO,
  saveScopeDefaults,
  type ScopeCoupling,
  type ScopeInfoFlags,
  type ScopePlotMode,
  type ScopeScaleMode,
  type ScopeSegment,
  type ScopeTriggerMode,
} from '../types/scope';
import { escHtml } from './oscilloscope_draw';
import {
  formatSecPerDiv,
  formatVoltPerDiv,
  MS_PER_DIV_STEPS,
  nearestVoltPerDiv,
  VERTICAL_HALF_DIVS,
  VOLT_PER_DIV_STEPS,
} from './oscilloscope_scales';
import { showToast } from './toast';

export function openScopePropertiesModal(
  seg: ScopeSegment,
  panelTriggerMode: ScopeTriggerMode,
  onApply: () => void
): void {
  document.querySelector('.scope-props-backdrop')?.remove();
  const info: ScopeInfoFlags = { ...DEFAULT_SCOPE_INFO, ...(seg.info || {}) };
  const scaleMode: ScopeScaleMode = seg.scaleMode ?? 'auto';
  const trigMode: ScopeTriggerMode = seg.triggerMode ?? panelTriggerMode;
  const plotMode: ScopePlotMode = seg.plotMode ?? 'yt';
  const coupling: ScopeCoupling = seg.coupling === 'ac' ? 'ac' : 'dc';
  const curVDiv = seg.voltPerDiv ?? nearestVoltPerDiv((seg.manualMaxV ?? 12) / VERTICAL_HALF_DIVS);
  const hasMulti = (seg.traces?.length ?? 0) > 1;
  const stepIdx = findClosestStepIndex(seg.msPerDiv);
  const p = seg.traces?.[0];
  const showV = p ? p.showV : seg.showV !== false;
  const showI = p ? p.showI : seg.showI !== false;
  const showP = p ? p.showP : Boolean(seg.showP);

  const backdrop = document.createElement('div');
  backdrop.className = 'props-backdrop scope-props-backdrop';
  const modal = document.createElement('div');
  modal.className = 'props-modal scope-props-modal';
  modal.innerHTML = `
    <div class="props-header">Osiloskop Özellikleri — ${escHtml(seg.customLabel?.trim() || seg.label)}</div>
    <form id="sp-form">
      <div class="props-row">
        <label data-tooltip="Segment başlığında görünecek özel isim">Özel Etiket (Custom Label)</label>
        <input class="props-input" id="sp-label" type="text" placeholder="${escHtml(seg.label)}" value="${escHtml(seg.customLabel || '')}" />
      </div>
      <div class="props-inline">
        <div class="props-row" style="flex:1">
          <label data-tooltip="Zaman dalga formu (Y–T) veya Curve Tracer (X–Y) çizim modu">Çizim Modu</label>
          <select class="props-select" id="sp-plot-mode">
            <option value="yt" ${plotMode === 'yt' ? 'selected' : ''}>Zaman Ekseni (Y–T)</option>
            <option value="xy_vi" ${plotMode === 'xy_vi' ? 'selected' : ''}>X–Y Modu (V–I Karakteristiği)</option>
            ${hasMulti ? `<option value="xy_traces" ${plotMode === 'xy_traces' ? 'selected' : ''}>X–Y (İz 1 vs İz 2)</option>` : ''}
          </select>
        </div>
        <div class="props-row" style="flex:1">
          <label data-tooltip="DC: Tam sinyal • AC: Ortalama DC (Vavg) çıkarılarak ripple merkezlenir">Kuplaj (Coupling)</label>
          <select class="props-select" id="sp-coupling">
            <option value="dc" ${coupling === 'dc' ? 'selected' : ''}>DC (Doğrudan)</option>
            <option value="ac" ${coupling === 'ac' ? 'selected' : ''}>AC (Ripple Odaklı)</option>
          </select>
        </div>
      </div>
      <div class="props-inline">
        <div class="props-row" style="flex:1">
          <label data-tooltip="Otomatik / Tepe Kilitli (yalnızca büyüyen) / Manuel ölçek">Dikey Ölçek</label>
          <select class="props-select" id="sp-scale-mode">
            <option value="auto" ${scaleMode === 'auto' ? 'selected' : ''}>Auto (Otomatik)</option>
            <option value="max" ${scaleMode === 'max' ? 'selected' : ''}>Auto (Max Scale)</option>
            <option value="manual" ${scaleMode === 'manual' ? 'selected' : ''}>Manual (Manuel)</option>
          </select>
        </div>
        <div class="props-row" style="flex:1">
          <label data-tooltip="Dalga penceresi yakalama modu">Tetikleme (Trigger)</label>
          <select class="props-select" id="sp-trigger">
            <option value="free" ${trigMode === 'free' ? 'selected' : ''}>Serbest Akış</option>
            <option value="trigger" ${trigMode === 'trigger' ? 'selected' : ''}>Tetikleme (Yükselen Kenar)</option>
          </select>
        </div>
      </div>
      <div class="props-inline" id="sp-manual-row" ${scaleMode === 'manual' ? '' : 'style="opacity:0.55"'}>
        <div class="props-row" style="flex:1">
          <label data-tooltip="Standart 1–2–5 kademeli dikey gerilim ölçeği (Shift+Tekerlek)">Volt / DIV</label>
          <select class="props-select" id="sp-man-vdiv" ${scaleMode === 'manual' ? '' : 'disabled'}>
            ${VOLT_PER_DIV_STEPS.map((v) => `<option value="${v}" ${Math.abs(curVDiv - v) < 1e-6 ? 'selected' : ''}>${formatVoltPerDiv(v)}</option>`).join('')}
          </select>
        </div>
        <div class="props-row" style="flex:1">
          <label data-tooltip="Manuel dikey eksen tepe akımı (±mA)">Manuel Tepe I (±mA)</label>
          <input class="props-input" id="sp-man-i" type="number" step="any" min="0.01" value="${+((seg.manualMaxI ?? 0.05) * 1000).toFixed(2)}" ${scaleMode === 'manual' ? '' : 'disabled'} />
        </div>
      </div>
      <div class="props-row scope-props-slider-row" data-tooltip="Fare tekerleği ile Sec/DIV zaman ölçeğini ayarla">
        <div class="slider-card-header">
          <label>Yatay Ölçek (Sec/DIV)</label>
          <span class="slider-val" id="sp-ms-val">${formatSecPerDiv(MS_PER_DIV_STEPS[stepIdx])}</span>
        </div>
        <input class="slider-range" id="sp-ms-range" type="range" min="0" max="${MS_PER_DIV_STEPS.length - 1}" step="1" data-wheel-step="1" data-wheel-fine="1" value="${stepIdx}" />
      </div>
      <div class="props-row">
        <label>Grafikler (Kanallar)</label>
        <div class="scope-props-check-grid">
          <label class="scope-props-check"><input type="checkbox" id="sp-ch-v" ${showV ? 'checked' : ''} /><span>Gerilim (V)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-ch-i" ${showI ? 'checked' : ''} /><span>Akım (I)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-ch-p" ${showP ? 'checked' : ''} /><span>Anlık Güç (P)</span></label>
        </div>
      </div>
      <div class="props-row">
        <label>Gösterilecek Bilgiler</label>
        <div class="scope-props-check-grid">
          <label class="scope-props-check"><input type="checkbox" id="sp-in-vrms" ${info.vRms ? 'checked' : ''} /><span>Vrms / Irms</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-vpp" ${info.vPp ? 'checked' : ''} /><span>Vpp</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-maxmin" ${info.vMaxMin ? 'checked' : ''} /><span>Vmax / Vmin &amp; Imax / Imin</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-avg" ${info.vAvg ? 'checked' : ''} /><span>Ortalama (Vavg / Iavg)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-freq" ${info.freq ? 'checked' : ''} /><span>Frekans (Hz)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-duty" ${info.duty ? 'checked' : ''} /><span>Görev Döngüsü (Duty %)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-phase" ${info.phase ? 'checked' : ''} /><span>Faz Açısı (°)</span></label>
          <label class="scope-props-check"><input type="checkbox" id="sp-in-tags" ${info.scaleTags ? 'checked' : ''} /><span>Ölçek Etiketleri</span></label>
        </div>
      </div>
      <div class="props-actions" style="justify-content:space-between">
        <button type="button" class="btn" id="sp-save-def" data-tooltip="Yeni açılacak tüm osiloskop segmentleri için bu tercihleri kaydet">Varsayılan Olarak Kaydet</button>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" id="sp-cancel">İptal</button>
          <button type="submit" class="btn btn-primary">Uygula</button>
        </div>
      </div>
    </form>
  `;
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  const close = () => { window.removeEventListener('keydown', onKey); backdrop.remove(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  window.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  modal.querySelector('#sp-cancel')?.addEventListener('click', close);

  const scaleSel = modal.querySelector('#sp-scale-mode') as HTMLSelectElement;
  const manVDiv = modal.querySelector('#sp-man-vdiv') as HTMLSelectElement;
  const manI = modal.querySelector('#sp-man-i') as HTMLInputElement;
  const manRow = modal.querySelector('#sp-manual-row') as HTMLElement;
  scaleSel.addEventListener('change', () => {
    const isMan = scaleSel.value === 'manual';
    manVDiv.disabled = !isMan;
    manI.disabled = !isMan;
    manRow.style.opacity = isMan ? '1' : '0.55';
  });

  const msRange = modal.querySelector('#sp-ms-range') as HTMLInputElement;
  const msVal = modal.querySelector('#sp-ms-val') as HTMLElement;
  msRange.addEventListener('input', () => {
    const idx = Math.max(0, Math.min(MS_PER_DIV_STEPS.length - 1, Math.round(parseFloat(msRange.value))));
    msVal.textContent = formatSecPerDiv(MS_PER_DIV_STEPS[idx]);
  });

  const readState = () => {
    const idx = Math.max(0, Math.min(MS_PER_DIV_STEPS.length - 1, Math.round(parseFloat(msRange.value))));
    const nextVDiv = Math.max(0.01, parseFloat(manVDiv.value) || 5);
    const nextV = nextVDiv * VERTICAL_HALF_DIVS;
    const nextI = Math.max(1e-5, (parseFloat(manI.value) || 50) / 1000);
    const chk = (id: string) => Boolean((modal.querySelector(id) as HTMLInputElement)?.checked);
    const nextInfo: ScopeInfoFlags = {
      vRms: chk('#sp-in-vrms'), iRms: chk('#sp-in-vrms'),
      vPp: chk('#sp-in-vpp'), vMaxMin: chk('#sp-in-maxmin'), iMaxMin: chk('#sp-in-maxmin'),
      vAvg: chk('#sp-in-avg'), iAvg: chk('#sp-in-avg'), pAvg: true,
      freq: chk('#sp-in-freq'), duty: chk('#sp-in-duty'), phase: chk('#sp-in-phase'), scaleTags: chk('#sp-in-tags'),
    };
    return {
      customLabel: ((modal.querySelector('#sp-label') as HTMLInputElement)?.value || '').trim(),
      plotMode: ((modal.querySelector('#sp-plot-mode') as HTMLSelectElement)?.value || 'yt') as ScopePlotMode,
      coupling: ((modal.querySelector('#sp-coupling') as HTMLSelectElement)?.value === 'ac' ? 'ac' : 'dc') as ScopeCoupling,
      scaleMode: scaleSel.value as ScopeScaleMode,
      triggerMode: ((modal.querySelector('#sp-trigger') as HTMLSelectElement)?.value || 'free') as ScopeTriggerMode,
      voltPerDiv: nextVDiv, manualMaxV: nextV, manualMaxI: nextI, manualMaxP: nextV * nextI,
      msPerDiv: MS_PER_DIV_STEPS[idx],
      showV: chk('#sp-ch-v'), showI: chk('#sp-ch-i'), showP: chk('#sp-ch-p'),
      info: nextInfo,
    };
  };

  modal.querySelector('#sp-save-def')?.addEventListener('click', () => {
    const s = readState();
    saveScopeDefaults({
      msPerDiv: s.msPerDiv, triggerMode: s.triggerMode, scaleMode: s.scaleMode, coupling: s.coupling,
      manualMaxV: s.manualMaxV, manualMaxI: s.manualMaxI, manualMaxP: s.manualMaxP,
      showV: s.showV, showI: s.showI, showP: s.showP, info: s.info,
    });
    showToast('Osiloskop varsayılanları kaydedildi');
  });

  modal.querySelector('#sp-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = readState();
    seg.customLabel = s.customLabel || undefined;
    seg.plotMode = s.plotMode;
    seg.coupling = s.coupling;
    seg.scaleMode = s.scaleMode;
    if (s.scaleMode === 'auto') seg.vOffset = 0;
    seg.triggerMode = s.triggerMode;
    seg.voltPerDiv = s.voltPerDiv;
    seg.manualMaxV = s.manualMaxV;
    seg.manualMaxI = s.manualMaxI;
    seg.manualMaxP = s.manualMaxP;
    seg.msPerDiv = s.msPerDiv;
    seg.showV = s.showV; seg.showI = s.showI; seg.showP = s.showP;
    if (seg.traces?.[0]) {
      seg.traces[0].showV = s.showV;
      seg.traces[0].showI = s.showI;
      seg.traces[0].showP = s.showP;
    }
    seg.info = s.info;
    close();
    onApply();
  });
}

function findClosestStepIndex(msPerDiv: number): number {
  let best = 0;
  let bestDiff = Infinity;
  MS_PER_DIV_STEPS.forEach((step, idx) => {
    const d = Math.abs(step - msPerDiv);
    if (d < bestDiff) { bestDiff = d; best = idx; }
  });
  return best;
}
