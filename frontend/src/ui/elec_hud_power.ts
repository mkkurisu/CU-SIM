import {
  formatAmpShort,
  formatPowerShort,
  formatVoltShort,
} from '../canvas/symbols_elec_label';
import type { Component, SemiState, TickSnapshot } from '../types/circuit';

const POWER_HUD_TYPES = new Set([
  'scr', 'gto', 'diac', 'triac', 'igbt',
  'transformer_1ph', 'transformer_ct', 'opamp', 'optocoupler', 'reg_78xx', 'reg_lm317',
]);

export function formatPowerSpec(c: Component): string | null {
  const p = c.props || {};
  switch (c.type) {
    case 'scr': return `SCR • Igt ${+(num(p.triggerI, 0.01) * 1000).toFixed(1)}mA`;
    case 'gto': return `GTO • βq=${num(p.turnOffGain, 4)}`;
    case 'diac': return `DIAC • Vbo ${num(p.vbo, 32)}V`;
    case 'triac': return `TRIAC • Igt ${+(num(p.triggerI, 0.01) * 1000).toFixed(1)}mA`;
    case 'igbt': return `IGBT • Vge(th) ${num(p.vt, 4)}V`;
    case 'transformer_1ph': return `Trafo 1~ • ${num(p.turnsRatio, 10)}:1`;
    case 'transformer_ct': return `Trafo CT • ${num(p.turnsRatio, 10)}:1`;
    case 'opamp': return `Op-Amp • ±${Math.abs(num(p.vPos, 15))}V`;
    case 'optocoupler': return `Opto • CTR %${Math.round(num(p.ctr, 1) * 100)}`;
    case 'reg_78xx': return `78XX • ${num(p.vOut, 5)}V / ${num(p.iMax, 1)}A`;
    case 'reg_lm317': return `LM317 • Vref ${num(p.vRef, 1.25)}V`;
    default: return null;
  }
}

export function renderPowerHud(c: Component, snap: TickSnapshot, esc: (s: string) => string): string | null {
  if (!POWER_HUD_TYPES.has(c.type)) return null;
  const st: SemiState | undefined = snap.semiStates?.[c.id];
  const spec = formatPowerSpec(c) || c.type;
  if (!st) return null;

  const isWarn = Boolean(st.overload);
  const regCls = isWarn ? 'elec-live-warn' : 'elec-live-region';
  const regTxt = isWarn ? `${st.region} • ⚠ Akım Sınırı` : st.region;
  const row = (lbl: string, val: string, rLbl = '', rVal = '', cls = '') =>
    `<div class="elec-live-row"><span>${lbl}</span><b class="${cls}">${val}</b>${rLbl ? `<small>${rLbl} ${rVal}</small>` : ''}</div>`;

  const head = `<div class="elec-live-head"><span>${esc(c.label)}</span><span class="elec-live-tag">${esc(spec)}</span></div>`
    + `<div class="elec-live-row"><span>Bölge</span><b class="${regCls}">${esc(regTxt)}</b></div>`;

  switch (c.type) {
    case 'scr':
    case 'gto':
      return head +
        row('Vak', formatVoltShort(st.v1 ?? 0), 'Vgk', formatVoltShort(st.v2 ?? 0)) +
        row('Ia', formatAmpShort(st.i2 ?? 0), 'Ig', formatAmpShort(st.i1 ?? 0)) +
        row('Ik', formatAmpShort(st.i3 ?? 0), 'P', formatPowerShort(st.power ?? 0));
    case 'diac':
      return head +
        row('V', formatVoltShort(st.v1 ?? 0)) +
        row('I', formatAmpShort(st.i1 ?? 0)) +
        row('P', formatPowerShort(st.power ?? 0));
    case 'triac':
      return head +
        row('Vmt', formatVoltShort(st.v1 ?? 0), 'Vgk', formatVoltShort(st.v2 ?? 0)) +
        row('Imt', formatAmpShort(st.i2 ?? 0), 'Ig', formatAmpShort(st.i1 ?? 0)) +
        row('P', formatPowerShort(st.power ?? 0));
    case 'igbt':
      return head +
        row('Vge', formatVoltShort(st.v1 ?? 0), 'Vce', formatVoltShort(st.v2 ?? 0)) +
        row('Ic', formatAmpShort(st.i2 ?? 0), 'Ie', formatAmpShort(st.i3 ?? 0)) +
        row('gm', formatGm(st.gm ?? 0), 'Pd', formatPowerShort(st.power ?? 0));
    case 'transformer_1ph':
      return head +
        row('Vp', formatVoltShort(st.v1 ?? 0), 'Vs', formatVoltShort(st.v2 ?? 0)) +
        row('Ip', formatAmpShort(st.i1 ?? 0), 'Is', formatAmpShort(st.i2 ?? 0)) +
        row('Kayıp', formatPowerShort(st.power ?? 0));
    case 'transformer_ct':
      return head +
        row('Vp', formatVoltShort(st.v1 ?? 0), 'Vs(top)', formatVoltShort(st.v2 ?? 0)) +
        row('Ip', formatAmpShort(st.i1 ?? 0), 'Is1', formatAmpShort(st.i2 ?? 0)) +
        row('Is2', formatAmpShort(st.i3 ?? 0), 'Kayıp', formatPowerShort(st.power ?? 0));
    case 'opamp':
      return head +
        row('Vd', formatVoltShort(st.v1 ?? 0), 'Vout', formatVoltShort(st.v2 ?? 0)) +
        row('Iin', formatAmpShort(st.i1 ?? 0), 'Iout', formatAmpShort(st.i2 ?? 0)) +
        row('P', formatPowerShort(st.power ?? 0));
    case 'optocoupler':
      return head +
        row('Vled', formatVoltShort(st.v1 ?? 0), 'Vce', formatVoltShort(st.v2 ?? 0)) +
        row('If', formatAmpShort(st.i1 ?? 0), 'Ic', formatAmpShort(st.i2 ?? 0)) +
        row('CTR', `%${Math.round((st.gm ?? 0) * 100)}`, 'P', formatPowerShort(st.power ?? 0));
    case 'reg_78xx':
      return head +
        row('Vin', formatVoltShort(st.v1 ?? 0), 'Vout', formatVoltShort(st.v2 ?? 0)) +
        row('Iout', formatAmpShort(st.i1 ?? 0), 'Iin', formatAmpShort(st.i2 ?? 0)) +
        row('Pd', formatPowerShort(st.power ?? 0), '', '', isWarn ? 'elec-live-warn' : '');
    case 'reg_lm317':
      return head +
        row('Vin', formatVoltShort(st.v1 ?? 0), 'Vout', formatVoltShort(st.v2 ?? 0)) +
        row('Iout', formatAmpShort(st.i1 ?? 0), 'Iin', formatAmpShort(st.i2 ?? 0)) +
        row('Iadj', formatAmpShort(st.i3 ?? 0), 'Pd', formatPowerShort(st.power ?? 0), isWarn ? 'elec-live-warn' : '');
    default:
      return null;
  }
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
