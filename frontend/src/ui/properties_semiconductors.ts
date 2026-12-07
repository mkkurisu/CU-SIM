import { findSemiconductorPreset, getSemiconductorPresets } from '../data/semiconductor_presets';
import type { Component } from '../types/circuit';

const SEMI_TYPES = new Set([
  'diode', 'zener_diode', 'bjt_npn', 'bjt_pnp', 'jfet_n', 'jfet_p', 'mosfet_n', 'mosfet_p',
]);

export function renderSemiconductorFields(comp: Component): string | null {
  if (!SEMI_TYPES.has(comp.type)) return null;
  const p = comp.props || {};
  const presets = getSemiconductorPresets(comp.type);
  const curPreset = String(p.presetId || '');
  const presetHtml = `
    <div class="props-row">
      <label data-tooltip="Katalog önayarı seçildiğinde ilgili parametreler otomatik doldurulur">Model / Katalog Önayar</label>
      <select class="props-select" id="prop-semi-preset">
        <option value="" ${!presets.some((x) => x.id === curPreset) ? 'selected' : ''}>Özel (Manuel)</option>
        ${presets.map((pr) => `<option value="${pr.id}" ${curPreset === pr.id ? 'selected' : ''}>${esc(pr.label)}</option>`).join('')}
      </select>
    </div>`;

  switch (comp.type) {
    case 'diode': {
      const m = String(p.diodeModel || 'shockley');
      return `${presetHtml}
        <div class="props-row"><label data-tooltip="Shockley: Üstel I-V • Pratik: Sabit Vf • İdeal: 0V • Komple: Vf + rd">Diyot Modeli</label>
          <select class="props-select" id="prop-dio-model">
            <option value="shockley" ${m === 'shockley' ? 'selected' : ''}>Gerçekçi (Shockley)</option>
            <option value="practical" ${m === 'practical' ? 'selected' : ''}>Pratik (Sabit Vf)</option>
            <option value="ideal" ${m === 'ideal' ? 'selected' : ''}>İdeal (0V)</option>
            <option value="complete" ${m === 'complete' ? 'selected' : ''}>Komple (Vf + rd)</option>
          </select></div>
        <div class="props-inline" id="prop-dio-vf-row" ${m === 'ideal' ? 'hidden' : ''}>
          <div class="props-row" style="flex:1"><label>İleri Eşik Gerilimi Vf (V)</label>
            <input class="props-input" id="prop-vf" type="number" step="any" min="0" value="${numVal(p.forwardVoltage, 0.7)}" /></div>
          <div class="props-row" id="prop-dio-rd-col" style="flex:1" ${m === 'complete' ? '' : 'hidden'}><label>Dinamik Direnç rd (Ω)</label>
            <input class="props-input" id="prop-dio-rd" type="number" step="any" min="0.01" value="${numVal(p.rd, 10)}" /></div>
        </div>
        <div class="props-inline" id="prop-dio-sh-row" ${m === 'shockley' ? '' : 'hidden'}>
          <div class="props-row" style="flex:1"><label data-tooltip="Ters doyum akımı Is (Si ders notu: 3.5e-15 A)">Doyum Akımı Is (A)</label>
            <input class="props-input" id="prop-dio-is" type="number" step="any" min="1e-20" value="${numVal(p.saturationCurrent, 3.5e-15)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="Emisyon katsayısı η (1.0 – 2.0)">İdealite (η)</label>
            <input class="props-input" id="prop-dio-eta" type="number" step="any" min="0.5" max="3" value="${numVal(p.emissionCoeff, 1.0)}" /></div>
        </div>`;
    }
    case 'zener_diode':
      return `${presetHtml}
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="Zener kırılma (regülasyon) gerilimi Vz">Zener Gerilimi Vz (V)</label>
            <input class="props-input" id="prop-z-vz" type="number" step="any" min="0.5" value="${numVal(p.zenerVoltage, 5.1)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="Zener dinamik empedansı Zz (0 = ideal)">Empedans Zz (Ω)</label>
            <input class="props-input" id="prop-z-zz" type="number" step="any" min="0" value="${numVal(p.zenerImpedance, 5.0)}" /></div>
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>İleri Gerilim Vf (V)</label>
            <input class="props-input" id="prop-z-vf" type="number" step="any" min="0" value="${numVal(p.forwardVoltage, 0.7)}" /></div>
          <div class="props-row" style="flex:1"><label>Maks. Güç PzMax (mW)</label>
            <input class="props-input" id="prop-z-pmax" type="number" step="any" min="10" value="${+(numVal(p.maxPower, 0.5) * 1000).toFixed(1)}" /></div>
        </div>`;
    case 'bjt_npn':
    case 'bjt_pnp':
      return `${presetHtml}
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="DC akım kazancı β (hFE)">Akım Kazancı β</label>
            <input class="props-input" id="prop-bjt-beta" type="number" step="any" min="1" value="${numVal(p.beta, 100)}" /></div>
          <div class="props-row" style="flex:1"><label>Vbe(on) (V)</label>
            <input class="props-input" id="prop-bjt-vbe" type="number" step="any" min="0.1" value="${numVal(p.vbeOn, 0.7)}" /></div>
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Vce(sat) (V)</label>
            <input class="props-input" id="prop-bjt-vsat" type="number" step="any" min="0.02" value="${numVal(p.vceSat, 0.3)}" /></div>
          <div class="props-row" style="flex:1"><label>Maks. Güç PcMax (mW)</label>
            <input class="props-input" id="prop-bjt-pmax" type="number" step="any" min="10" value="${+(numVal(p.pcMax, 0.5) * 1000).toFixed(1)}" /></div>
        </div>`;
    case 'jfet_n':
    case 'jfet_p': {
      const defVp = comp.type === 'jfet_p' ? 4.0 : -4.0;
      return `${presetHtml}
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label data-tooltip="Vgs = 0 iken doyum akımı Idss (mA)">Idss (mA)</label>
            <input class="props-input" id="prop-fet-idss" type="number" step="any" min="0.01" value="${+(numVal(p.idss, 0.008) * 1000).toFixed(3)}" /></div>
          <div class="props-row" style="flex:1"><label data-tooltip="Kısılma gerilimi Vp / Vgs(off)">Kısılma Vp (V)</label>
            <input class="props-input" id="prop-fet-vp" type="number" step="any" value="${numVal(p.vp, defVp)}" /></div>
        </div>`;
    }
    case 'mosfet_n':
    case 'mosfet_p': {
      const isP = comp.type === 'mosfet_p';
      const mode = String(p.mosfetMode || 'enhancement');
      const kVal = numVal(p.k, 0.0005);
      const isAmpUnit = kVal >= 0.1;
      const kShown = isAmpUnit ? +kVal.toFixed(4) : +(kVal * 1000).toFixed(4);
      const hasBody = Boolean(p.bodyDiode);
      return `${presetHtml}
        <div class="props-row"><label>MOSFET Tipi</label>
          <select class="props-select" id="prop-mos-mode">
            <option value="enhancement" ${mode !== 'depletion' ? 'selected' : ''}>Çoğaltan (E-MOSFET)</option>
            <option value="depletion" ${mode === 'depletion' ? 'selected' : ''}>Azaltan (D-MOSFET)</option>
          </select></div>
        <div class="props-inline" id="prop-mos-enh-row" ${mode === 'depletion' ? 'hidden' : ''}>
          <div class="props-row" style="flex:1"><label>Eşik Gerilimi Vt (V)</label>
            <input class="props-input" id="prop-mos-vt" type="number" step="any" value="${numVal(p.vt, isP ? -2.0 : 2.0)}" /></div>
          <div class="props-row" style="flex:1.3"><label data-tooltip="İletim sabiti k = I_D(on)/(V_GS(on)-V_T)²">İletim Sabiti k</label>
            <div class="props-inline">
              <input class="props-input" id="prop-mos-k" type="number" step="any" min="0.001" value="${kShown}" />
              <select class="props-select" id="prop-mos-k-unit" style="width:92px">
                <option value="0.001" ${!isAmpUnit ? 'selected' : ''}>mA/V²</option>
                <option value="1" ${isAmpUnit ? 'selected' : ''}>A/V²</option>
              </select>
            </div>
          </div>
        </div>
        <div class="props-inline" id="prop-mos-dep-row" ${mode === 'depletion' ? '' : 'hidden'}>
          <div class="props-row" style="flex:1"><label>Idss (mA)</label>
            <input class="props-input" id="prop-fet-idss" type="number" step="any" min="0.01" value="${+(numVal(p.idss, 0.008) * 1000).toFixed(3)}" /></div>
          <div class="props-row" style="flex:1"><label>Kısılma Vp (V)</label>
            <input class="props-input" id="prop-fet-vp" type="number" step="any" value="${numVal(p.vp, isP ? 4.0 : -4.0)}" /></div>
        </div>
        <div class="props-row">
          <label class="scope-props-check"><input type="checkbox" id="prop-mos-body" ${hasBody ? 'checked' : ''} /><span>Dahili Gövde (Damper) Diyotu</span></label>
        </div>`;
    }
    default:
      return null;
  }
}

export function bindSemiconductorPropertyEvents(comp: Component, modal: HTMLElement): void {
  if (!SEMI_TYPES.has(comp.type)) return;
  const presetSel = modal.querySelector('#prop-semi-preset') as HTMLSelectElement | null;
  const dioModelSel = modal.querySelector('#prop-dio-model') as HTMLSelectElement | null;
  const mosModeSel = modal.querySelector('#prop-mos-mode') as HTMLSelectElement | null;

  const syncVisibility = () => {
    if (dioModelSel) {
      const m = dioModelSel.value;
      const vfRow = modal.querySelector('#prop-dio-vf-row') as HTMLElement | null;
      const rdCol = modal.querySelector('#prop-dio-rd-col') as HTMLElement | null;
      const shRow = modal.querySelector('#prop-dio-sh-row') as HTMLElement | null;
      if (vfRow) vfRow.hidden = m === 'ideal';
      if (rdCol) rdCol.hidden = m !== 'complete';
      if (shRow) shRow.hidden = m !== 'shockley';
    }
    if (mosModeSel) {
      const dep = mosModeSel.value === 'depletion';
      const enhRow = modal.querySelector('#prop-mos-enh-row') as HTMLElement | null;
      const depRow = modal.querySelector('#prop-mos-dep-row') as HTMLElement | null;
      if (enhRow) enhRow.hidden = dep;
      if (depRow) depRow.hidden = !dep;
    }
  };
  syncVisibility();

  const setVal = (sel: string, val: unknown, scale = 1) => {
    const el = modal.querySelector(sel) as HTMLInputElement | HTMLSelectElement | null;
    if (!el || val === undefined) return;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(val);
    else if (typeof val === 'number') el.value = String(+(val * scale).toPrecision(6));
    else el.value = String(val);
  };

  presetSel?.addEventListener('change', () => {
    const preset = findSemiconductorPreset(comp.type, presetSel.value);
    if (!preset) return;
    const pr = preset.props;
    if (comp.type === 'diode') {
      setVal('#prop-dio-model', pr.diodeModel);
      setVal('#prop-vf', pr.forwardVoltage);
      setVal('#prop-dio-rd', pr.rd);
      setVal('#prop-dio-is', pr.saturationCurrent);
      setVal('#prop-dio-eta', pr.emissionCoeff);
    } else if (comp.type === 'zener_diode') {
      setVal('#prop-z-vz', pr.zenerVoltage);
      setVal('#prop-z-zz', pr.zenerImpedance);
      setVal('#prop-z-vf', pr.forwardVoltage);
      setVal('#prop-z-pmax', pr.maxPower, 1000);
    } else if (comp.type === 'bjt_npn' || comp.type === 'bjt_pnp') {
      setVal('#prop-bjt-beta', pr.beta);
      setVal('#prop-bjt-vbe', pr.vbeOn);
      setVal('#prop-bjt-vsat', pr.vceSat);
      setVal('#prop-bjt-pmax', pr.pcMax, 1000);
    } else if (comp.type === 'jfet_n' || comp.type === 'jfet_p') {
      setVal('#prop-fet-idss', pr.idss, 1000);
      setVal('#prop-fet-vp', pr.vp);
    } else if (comp.type === 'mosfet_n' || comp.type === 'mosfet_p') {
      setVal('#prop-mos-mode', pr.mosfetMode);
      setVal('#prop-mos-vt', pr.vt);
      if (typeof pr.k === 'number') {
        const amp = pr.k >= 0.1;
        setVal('#prop-mos-k-unit', amp ? '1' : '0.001');
        setVal('#prop-mos-k', pr.k, amp ? 1 : 1000);
      }
      setVal('#prop-fet-idss', pr.idss, 1000);
      setVal('#prop-fet-vp', pr.vp);
      setVal('#prop-mos-body', pr.bodyDiode);
    }
    syncVisibility();
  });

  dioModelSel?.addEventListener('change', syncVisibility);
  mosModeSel?.addEventListener('change', syncVisibility);

  modal.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((inp) => {
    if (inp.id === 'prop-semi-preset' || inp.id === 'prop-label') return;
    inp.addEventListener('input', () => { if (presetSel) presetSel.value = ''; });
    inp.addEventListener('change', () => { if (presetSel) presetSel.value = ''; });
  });
}

export function collectSemiconductorProps(
  comp: Component,
  modal: HTMLElement,
  next: Record<string, unknown>,
  readNum: (sel: string, fallback: number, positiveOnly?: boolean) => number
): boolean {
  if (!SEMI_TYPES.has(comp.type)) return false;
  const presetEl = modal.querySelector('#prop-semi-preset') as HTMLSelectElement | null;
  next.presetId = presetEl?.value || '';
  switch (comp.type) {
    case 'diode': {
      const mEl = modal.querySelector('#prop-dio-model') as HTMLSelectElement | null;
      next.diodeModel = mEl?.value || 'shockley';
      next.forwardVoltage = Math.max(0, readNum('#prop-vf', 0.7, false));
      next.rd = readNum('#prop-dio-rd', 10);
      next.saturationCurrent = readNum('#prop-dio-is', 3.5e-15);
      next.emissionCoeff = readNum('#prop-dio-eta', 1.0);
      return true;
    }
    case 'zener_diode':
      next.zenerVoltage = readNum('#prop-z-vz', 5.1);
      next.zenerImpedance = Math.max(0, readNum('#prop-z-zz', 5.0, false));
      next.forwardVoltage = Math.max(0, readNum('#prop-z-vf', 0.7, false));
      next.maxPower = readNum('#prop-z-pmax', 500) / 1000;
      return true;
    case 'bjt_npn':
    case 'bjt_pnp':
      next.beta = readNum('#prop-bjt-beta', 100);
      next.vbeOn = readNum('#prop-bjt-vbe', 0.7);
      next.vceSat = readNum('#prop-bjt-vsat', 0.3);
      next.pcMax = readNum('#prop-bjt-pmax', 500) / 1000;
      return true;
    case 'jfet_n':
    case 'jfet_p':
      next.idss = readNum('#prop-fet-idss', 8) / 1000;
      next.vp = readNum('#prop-fet-vp', comp.type === 'jfet_p' ? 4.0 : -4.0, false);
      return true;
    case 'mosfet_n':
    case 'mosfet_p': {
      const modeEl = modal.querySelector('#prop-mos-mode') as HTMLSelectElement | null;
      next.mosfetMode = modeEl?.value || 'enhancement';
      next.vt = readNum('#prop-mos-vt', comp.type === 'mosfet_p' ? -2.0 : 2.0, false);
      next.k = readNum('#prop-mos-k', 0.5) * readNum('#prop-mos-k-unit', 0.001);
      next.idss = readNum('#prop-fet-idss', 8) / 1000;
      next.vp = readNum('#prop-fet-vp', comp.type === 'mosfet_p' ? 4.0 : -4.0, false);
      next.bodyDiode = Boolean((modal.querySelector('#prop-mos-body') as HTMLInputElement | null)?.checked);
      return true;
    }
    default:
      return false;
  }
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
