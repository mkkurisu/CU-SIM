import { PALETTE_ITEMS } from '../canvas/palette_items';
import type { CanvasState } from '../canvas/state';
import {
  formatAmpShort,
  formatCap,
  formatInd,
  formatOhmsShort,
  formatVoltShort,
} from '../canvas/symbols_elec_label';
import { findMotorPreset } from '../data/motor_presets';
import type { Component, Wire } from '../types/circuit';
import { formatSemiSpec } from './elec_hud_semi';

const COMP_DWELL_MS = 500;
const WIRE_DWELL_MS = 300;
const MOVE_RESET_PX = 4;

type ActiveTarget = { kind: 'comp'; id: string } | { kind: 'wire'; id: string };

export class HoverTooltip {
  private el: HTMLDivElement;
  private timer: number | null = null;
  private pendingKey = '';
  private activeTarget: ActiveTarget | null = null;
  private lastClientX = 0;
  private lastClientY = 0;

  constructor(private host: HTMLElement, private state: CanvasState) {
    this.el = document.createElement('div');
    this.el.className = 'canvas-tooltip';
    this.el.hidden = true;
    this.host.appendChild(this.el);
  }

  handlePointerMove(clientX: number, clientY: number, worldX: number, worldY: number): void {
    const moved = Math.hypot(clientX - this.lastClientX, clientY - this.lastClientY);
    this.lastClientX = clientX;
    this.lastClientY = clientY;

    const snap = this.state.latestTick;
    const simActive = snap.status === 'running' || snap.status === 'paused';
    if (this.state.project.meta.module === 'electronics' && simActive) {
      this.hide();
      return;
    }
    const wire = simActive ? this.state.findWireAt(worldX, worldY, 7) : null;
    if (wire) {
      if (this.activeTarget?.kind === 'wire' && this.activeTarget.id === wire.id) {
        this.positionBox();
        return;
      }
      const key = `w:${wire.id}`;
      if (key === this.pendingKey && moved < MOVE_RESET_PX) return;
      this.schedule(key, WIRE_DWELL_MS, () => {
        this.activeTarget = { kind: 'wire', id: wire.id };
        this.renderAndShow();
      });
      return;
    }

    const comp = this.state.findComponentAt(worldX, worldY);
    if (comp && comp.type !== 'text_note') {
      if (this.activeTarget?.kind === 'comp' && this.activeTarget.id === comp.id) {
        this.positionBox();
        return;
      }
      const key = `c:${comp.id}`;
      if (key === this.pendingKey && moved < MOVE_RESET_PX) return;
      this.schedule(key, COMP_DWELL_MS, () => {
        this.activeTarget = { kind: 'comp', id: comp.id };
        this.renderAndShow();
      });
      return;
    }

    this.hide();
  }

  updateLive(): void {
    if (!this.activeTarget || this.el.hidden) return;
    this.renderAndShow();
  }

  hide(): void {
    this.clearTimer();
    this.pendingKey = '';
    this.activeTarget = null;
    this.el.hidden = true;
  }

  destroy(): void {
    this.hide();
    this.el.remove();
  }

  private schedule(key: string, delayMs: number, fn: () => void): void {
    this.clearTimer();
    this.activeTarget = null;
    this.el.hidden = true;
    this.pendingKey = key;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      fn();
    }, delayMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private renderAndShow(): void {
    if (!this.activeTarget) return;
    let html = '';
    if (this.activeTarget.kind === 'comp') {
      const comp = this.state.project.components.find((c) => c.id === this.activeTarget?.id);
      if (!comp) { this.hide(); return; }
      html = this.buildCompHtml(comp);
    } else {
      const wire = this.state.project.wires.find((w) => w.id === this.activeTarget?.id);
      if (!wire) { this.hide(); return; }
      html = this.buildWireHtml(wire);
    }
    this.el.innerHTML = html;
    this.el.hidden = false;
    this.positionBox();
  }

  private positionBox(): void {
    if (this.el.hidden) return;
    const rect = this.host.getBoundingClientRect();
    const x = this.lastClientX - rect.left + 14;
    const y = this.lastClientY - rect.top + 14;
    const maxX = Math.max(8, rect.width - this.el.offsetWidth - 8);
    const maxY = Math.max(8, rect.height - this.el.offsetHeight - 8);
    this.el.style.left = `${Math.min(maxX, Math.max(8, x))}px`;
    this.el.style.top = `${Math.min(maxY, Math.max(8, y))}px`;
  }

  private buildCompHtml(c: Component): string {
    const meta = PALETTE_ITEMS.find((p) => p.type === c.type);
    const typeName = meta?.title || c.type;
    const snap = this.state.latestTick;
    const simActive = snap.status === 'running' || snap.status === 'paused';
    const rows: string[] = [];
    const p = c.props || {};

    if (c.type === 'motor_3ph' || c.type === 'motor_3ph_6pin') {
      const kw = num(p.powerKw, 2.2);
      const amp = num(p.nominalCurrent, 4.8);
      const cos = num(p.cosPhi, 0.83);
      const load = Math.round(num(p.loadRatio, 1.0) * 100);
      const brakeTxt = p.hasBrake !== false ? 'Açık' : 'Kapalı';
      rows.push(`Güç: <b>${kw} kW</b> • In: <b>${amp} A</b> • cos φ: <b>${cos}</b> • Yük: <b>%${load}</b> • Fren: <b>${brakeTxt}</b>`);
      const preset = findMotorPreset(p.presetId);
      const app = preset?.application || (typeof p.presetApplication === 'string' ? p.presetApplication : '');
      const note = preset?.protectionNote || (typeof p.protectionNote === 'string' ? p.protectionNote : '');
      if (app) rows.push(`<div class="tooltip-note">Uygulama: ${esc(app)}</div>`);
      if (note) rows.push(`<div class="tooltip-note">Koruma: ${esc(note)}</div>`);
      if (simActive) {
        const spdRatio = snap.motorSpeeds?.[c.id] ?? 0;
        const spd = cleanZeroStr(spdRatio * 100, 1);
        const cur = cleanZeroStr(snap.motorCurrents?.[c.id] ?? 0, 3);
        const mode = snap.motorModes?.[c.id];
        if (mode === 'STALL') {
          rows.push(`<div class="tooltip-live" style="color:#f87171">Durum: Tek Faz / Kilitli Rotor • Akım: ${cur} A</div>`);
        } else {
          const modeTxt = mode === 'D' ? ' • Üçgen (Δ)' : mode === 'Y' ? ' • Yıldız (Y)' : '';
          const coastTxt = spdRatio > 0 && (snap.motorDirections?.[c.id] ?? 0) === 0 ? ' • Ataletle Yavaşlıyor' : '';
          rows.push(`<div class="tooltip-live">Hız: %${spd} • Akım: ${cur} A${modeTxt}${coastTxt}</div>`);
        }
      }
    } else if (c.type === 'fuse' || c.type === 'fuse_3ph') {
      rows.push(`Anma: <b>${num(p.ratedCurrent, 10)} A</b> • Eğri: <b>${esc(String(p.curve || 'B'))}</b> • Icn: <b>${num(p.icnKa, 6)} kA</b>`);
      if (simActive && snap.trippedDevices?.[c.id]) rows.push('<div class="tooltip-live" style="color:#f87171">Durum: ATTI (Sıfırlamak için tıklayın)</div>');
    } else if (c.type === 'thermal_relay') {
      rows.push(`Ayar Akımı: <b>${num(p.nominalCurrent, 4.8)} A</b> • Sınıf: <b>Class ${esc(String(p.tripClass || '10A'))}</b>`);
      if (simActive) rows.push(`<div class="tooltip-live">Sanal Isı: %${Math.round(snap.thermalHeat?.[c.id] ?? 0)}</div>`);
    } else if (c.type === 'ammeter' || c.type === 'voltmeter') {
      const val = simActive ? snap.meterValues?.[c.id] ?? 0 : 0;
      rows.push(c.type === 'ammeter' ? 'Seri RMS / DC Akım Ölçer' : 'Paralel Potansiyel Fark Ölçer');
      if (simActive) {
        const txt = c.type === 'ammeter' ? formatAmpShort(val) : formatVoltShort(val);
        rows.push(`<div class="tooltip-live">Ölçüm: ${txt}</div>`);
      }
    } else if (
      c.type === 'dc_source' || c.type === 'dc_current_source' || c.type === 'ac_source' ||
      c.type === 'pwm_source' || c.type === 'potentiometer' || c.type === 'capacitor' ||
      c.type === 'inductor' || c.type === 'diode' || c.type === 'zener_diode' ||
      c.type === 'bjt_npn' || c.type === 'bjt_pnp' || c.type === 'jfet_n' ||
      c.type === 'jfet_p' || c.type === 'mosfet_n' || c.type === 'mosfet_p' ||
      c.type === 'led' || c.type === 'switch_spst' || c.type === 'gnd'
    ) {
      const semiSpec = formatSemiSpec(c);
      if (semiSpec) rows.push(esc(semiSpec));
      else if (c.type === 'dc_source') {
        const rInt = num(p.rInt, 0);
        rows.push(`DC Kaynak: <b>${num(p.voltage, 5)} V</b>${rInt > 0 ? ` • İç Direnç: <b>${rInt} Ω</b>` : ''}`);
      } else if (c.type === 'dc_current_source') rows.push(`DC Akım Kaynağı: <b>${formatAmpShort(num(p.current, 0.01))}</b>`);
      else if (c.type === 'ac_source') rows.push(`AC Kaynak: <b>${num(p.voltageRms, 12)} Vrms</b> • <b>${num(p.frequency, 50)} Hz</b>`);
      else if (c.type === 'pwm_source') rows.push(`PWM: <b>${num(p.vHigh, 5)}/${num(p.vLow, 0)} V</b> • <b>${num(p.frequency, 100)} Hz</b> • <b>%${Math.round(num(p.dutyCycle, 50))}</b>`);
      else if (c.type === 'potentiometer') {
        const wp = num(p.wiperPos, 0.5);
        rows.push(`Potansiyometre: <b>${formatOhmsShort(num(p.ohms, 10000))}</b> • Sürgü: <b>%${Math.round(wp > 1 ? wp : wp * 100)}</b>`);
      } else if (c.type === 'capacitor') rows.push(`Kapasite: <b>${formatCap(num(p.capacitance, 100e-6))}</b>`);
      else if (c.type === 'inductor') rows.push(`Endüktans: <b>${formatInd(num(p.inductance, 10e-3))}</b>`);
      else if (c.type === 'led') rows.push(`Vf: <b>${num(p.forwardVoltage, 2.0)} V</b> • Parlaklık: <b>%${Math.round((snap.ledBrightness?.[c.id] ?? 0) * 100)}</b>`);
      else if (c.type === 'switch_spst') rows.push(`Durum: <b>${(simActive ? snap.componentStates?.[c.id] : p.closed) ? 'Kapalı' : 'Açık'}</b>`);
      else if (meta?.subtitle) rows.push(esc(meta.subtitle));
      if (simActive && c.type !== 'gnd') {
        const v = snap.componentVoltages?.[c.id] ?? 0;
        const i = snap.componentCurrents?.[c.id] ?? 0;
        const irms = snap.compCurrentsRms?.[c.id] ?? Math.abs(i);
        rows.push(`<div class="tooltip-live">V: ${formatVoltShort(v)} • I: ${formatAmpShort(i)} (RMS: ${formatAmpShort(irms)})</div>`);
      }
    } else if (c.type === 'cam_switch') {
      const mode = String(p.mode || '0-1');
      rows.push(`Mod: <b>${esc(mode)}</b>`);
      if (simActive) rows.push(`<div class="tooltip-live">Aktif Konum: ${snap.switchPositions?.[c.id] ?? 0}</div>`);
    } else if (c.type === 'emergency_stop') {
      rows.push('Mantar Kafa Kilitli (NC)');
      if (simActive) rows.push(`<div class="tooltip-live">${snap.componentStates?.[c.id] ? 'KİLİTLİ (Açık)' : 'Kurulu (Kapalı)'}</div>`);
    } else if (c.type === 'limit_switch') {
      const modeLbl = p.actuationMode === 'latching' ? 'Kalıcı (Latching)' : 'Yaylı (Momentary)';
      rows.push(`3 Pin (COM / NC / NO) • <b>${modeLbl}</b>`);
      if (simActive) rows.push(`<div class="tooltip-live">${snap.componentStates?.[c.id] ? 'TETİKLENDİ (NO Kapalı)' : 'Serbest (NC Kapalı)'}</div>`);
    } else if (c.type === 'buzzer') {
      rows.push(`Çalışma: <b>${num(p.voltage, 220)}V AC</b>`);
      if (simActive) rows.push(`<div class="tooltip-live">${snap.componentStates?.[c.id] ? 'Sesli Uyarı Aktif' : 'Beklemede'}</div>`);
    } else if (c.type === 'timer_coil' || c.type === 'timer_tof_coil') {
      rows.push(`Gecikme: <b>${num(p.delaySec, 3)} sn</b> • Bobin: <b>${num(p.coilVoltage, 220)}V</b>`);
    } else if (c.type === 'resistor') {
      rows.push(`Direnç: <b>${num(p.ohms, 1000)} Ω</b> • Güç: <b>${num(p.powerW, 500)} W</b>`);
      if (simActive && this.state.project.meta.module === 'electronics') {
        const v = snap.componentVoltages?.[c.id] ?? 0;
        const i = snap.componentCurrents?.[c.id] ?? 0;
        rows.push(`<div class="tooltip-live">V: ${formatVoltShort(v)} • I: ${formatAmpShort(i)}</div>`);
      }
    } else if (meta?.subtitle) {
      rows.push(esc(meta.subtitle));
    }

    return `
      <div class="tooltip-header"><span>${esc(c.label)}</span><span class="tooltip-type">${esc(typeName)}</span></div>
      ${rows.map((r) => `<div class="tooltip-row">${r}</div>`).join('')}
    `;
  }

  private buildWireHtml(w: Wire): string {
    const snap = this.state.latestTick;
    const netType = snap.wireTypes?.[w.id] || 'NONE';
    const cur = snap.wireCurrents?.[w.id] ?? 0;
    const volt = snap.wireVoltages?.[w.id] ?? 0;
    const netLabel = netType === 'NONE' ? 'Enerjisiz' : netType === 'SHORT' ? 'KISA DEVRE!' : `Hat: ${netType}`;
    const isElec = this.state.project.meta.module === 'electronics';
    const liveStr = isElec
      ? `Akım: ${formatAmpShort(cur)} (RMS: ${formatAmpShort(snap.wireCurrentsRms?.[w.id] ?? Math.abs(cur))}) • Gerilim: ${formatVoltShort(volt)}`
      : `Akım: ${cleanZeroStr(cur, 3)} A • Gerilim: ${cleanZeroStr(volt, 2)} V`;
    return `
      <div class="tooltip-header"><span>İletken Hat</span><span class="tooltip-type">${esc(netLabel)}</span></div>
      <div class="tooltip-live">${liveStr}</div>
    `;
  }
}

function cleanZeroStr(v: number, dec: number): string {
  const n = Math.abs(v) < 1e-12 ? 0 : v;
  const s = n.toFixed(dec);
  return /^-[0.]+$/.test(s) ? s.slice(1) : s;
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
