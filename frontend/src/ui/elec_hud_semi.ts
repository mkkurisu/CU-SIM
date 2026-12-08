import {
  formatAmpShort,
  formatPowerShort,
  formatVoltShort,
} from '../canvas/symbols_elec_label';
import type { Component, SemiState, TickSnapshot } from '../types/circuit';
import { formatPowerSpec, renderPowerHud } from './elec_hud_power';

const SEMI_HUD_TYPES = new Set([
  'diode', 'zener_diode', 'bjt_npn', 'bjt_pnp', 'jfet_n', 'jfet_p', 'mosfet_n', 'mosfet_p',
]);

export function formatSemiSpec(c: Component): string | null {
  const p = c.props || {};
  switch (c.type) {
    case 'diode': {
      const m = String(p.diodeModel || 'shockley');
      const mLbl = m === 'ideal' ? 'İdeal' : m === 'practical' ? 'Pratik' : m === 'complete' ? 'Komple' : 'Shockley';
      return m === 'ideal' ? mLbl : `${mLbl} • Vf ${num(p.forwardVoltage, 0.7)}V`;
    }
    case 'zener_diode':
      return `Vz ${num(p.zenerVoltage, 5.1)}V • Zz ${num(p.zenerImpedance, 5)}Ω`;
    case 'bjt_npn':
    case 'bjt_pnp':
      return `${c.type === 'bjt_pnp' ? 'PNP' : 'NPN'} • β=${Math.round(num(p.beta, 100))}`;
    case 'jfet_n':
    case 'jfet_p':
      return `${c.type === 'jfet_p' ? 'P-JFET' : 'N-JFET'} • Idss ${+(num(p.idss, 0.008) * 1000).toFixed(1)}mA`;
    case 'mosfet_n':
    case 'mosfet_p': {
      const dep = String(p.mosfetMode || 'enhancement') === 'depletion';
      return `${c.type === 'mosfet_p' ? 'P-' : 'N-'}${dep ? 'D' : 'E'}-MOS`;
    }
    default:
      return formatPowerSpec(c);
  }
}

export function renderSemiHud(c: Component, snap: TickSnapshot, esc: (s: string) => string): string | null {
  const pwrHtml = renderPowerHud(c, snap, esc);
  if (pwrHtml !== null) return pwrHtml;
  if (!SEMI_HUD_TYPES.has(c.type)) return null;
  const st: SemiState | undefined = snap.semiStates?.[c.id];
  const spec = formatSemiSpec(c) || c.type;
  if (!st) return null;

  const regCls = st.overload ? 'elec-live-warn' : 'elec-live-region';
  const regTxt = st.overload ? `${st.region} • ⚠ Aşırı Güç` : st.region;
  const head = `
    <div class="elec-live-head">
      <span>${esc(c.label)}</span>
      <span class="elec-live-tag">${esc(spec)}</span>
    </div>
    <div class="elec-live-row"><span>Bölge</span><b class="${regCls}">${esc(regTxt)}</b></div>`;

  if (c.type === 'diode' || c.type === 'zener_diode') {
    const v = snap.componentVoltages?.[c.id] ?? st.v1 ?? 0;
    const i = snap.componentCurrents?.[c.id] ?? st.i1 ?? 0;
    const pwr = st.power ?? Math.abs(v * i);
    const pKey = c.type === 'zener_diode' ? 'Pz' : 'P';
    return `${head}
      <div class="elec-live-row"><span>V</span><b>${formatVoltShort(v)}</b></div>
      <div class="elec-live-row"><span>I</span><b>${formatAmpShort(i)}</b></div>
      <div class="elec-live-row"><span>${pKey}</span><b class="${st.overload ? 'elec-live-warn' : ''}">${formatPowerShort(pwr)}</b></div>`;
  }

  if (c.type === 'bjt_npn' || c.type === 'bjt_pnp') {
    return `${head}
      <div class="elec-live-row"><span>Vbe</span><b>${formatVoltShort(st.v1 ?? 0)}</b><small>Vce ${formatVoltShort(st.v2 ?? 0)}</small></div>
      <div class="elec-live-row"><span>Ib</span><b>${formatAmpShort(st.i1 ?? 0)}</b><small>Ic ${formatAmpShort(st.i2 ?? 0)}</small></div>
      <div class="elec-live-row"><span>Ie</span><b>${formatAmpShort(st.i3 ?? 0)}</b><small>Pc ${formatPowerShort(st.power ?? 0)}</small></div>`;
  }

  return `${head}
    <div class="elec-live-row"><span>Vgs</span><b>${formatVoltShort(st.v1 ?? 0)}</b><small>Vds ${formatVoltShort(st.v2 ?? 0)}</small></div>
    <div class="elec-live-row"><span>Id</span><b>${formatAmpShort(st.i2 ?? 0)}</b><small>gm ${formatGm(st.gm ?? 0)}</small></div>
    <div class="elec-live-row"><span>Pd</span><b>${formatPowerShort(st.power ?? 0)}</b></div>`;
}

function formatGm(gmS: number): string {
  const n = Math.abs(gmS) < 1e-12 ? 0 : gmS;
  if (n >= 1) return `${n.toFixed(2)} S`;
  if (n > 0 && n < 1e-3) return `${(n * 1e6).toFixed(1)} µS`;
  return `${(n * 1000).toFixed(2)} mS`;
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}
