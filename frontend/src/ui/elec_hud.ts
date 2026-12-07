import type { CanvasState } from '../canvas/state';
import {
  formatAmpShort,
  formatCap,
  formatInd,
  formatOhmsShort,
  formatPowerShort,
  formatVoltShort,
} from '../canvas/symbols_elec_label';
import type { Component, Wire } from '../types/circuit';
import { formatSemiSpec, renderSemiHud } from './elec_hud_semi';

type LiveTarget = { kind: 'comp'; id: string } | { kind: 'wire'; id: string };

export class ElecLiveHud {
  private el: HTMLDivElement;
  private target: LiveTarget | null = null;

  constructor(private host: HTMLElement, private state: CanvasState) {
    this.el = document.createElement('div');
    this.el.className = 'elec-live-box';
    this.el.hidden = true;
    this.host.appendChild(this.el);
  }

  handlePointerMove(worldX: number, worldY: number): void {
    const snap = this.state.latestTick;
    if (snap.status !== 'running' && snap.status !== 'paused') {
      this.hide();
      return;
    }
    const wire = this.state.findWireAt(worldX, worldY, 7);
    if (wire) {
      if (this.target?.kind !== 'wire' || this.target.id !== wire.id) {
        this.target = { kind: 'wire', id: wire.id };
      }
      this.render();
      return;
    }
    const comp = this.state.findComponentAt(worldX, worldY);
    if (comp && comp.type !== 'text_note') {
      if (this.target?.kind !== 'comp' || this.target.id !== comp.id) {
        this.target = { kind: 'comp', id: comp.id };
      }
      this.render();
      return;
    }
    this.hide();
  }

  updateLive(): void {
    if (!this.target || this.el.hidden) return;
    this.render();
  }

  hide(): void {
    this.target = null;
    this.el.hidden = true;
  }

  destroy(): void {
    this.hide();
    this.el.remove();
  }

  private render(): void {
    if (!this.target) return;
    const snap = this.state.latestTick;
    if (snap.status !== 'running' && snap.status !== 'paused') {
      this.hide();
      return;
    }
    if (this.target.kind === 'comp') {
      const comp = this.state.project.components.find((c) => c.id === this.target?.id);
      if (!comp) { this.hide(); return; }
      this.el.innerHTML = this.renderComp(comp);
      this.el.hidden = false;
      return;
    }
    const idx = this.state.project.wires.findIndex((w) => w.id === this.target?.id);
    if (idx < 0) { this.hide(); return; }
    const wire = this.state.project.wires[idx];
    this.el.innerHTML = this.renderWire(wire, idx + 1);
    this.el.hidden = false;
  }

  private renderComp(c: Component): string {
    const snap = this.state.latestTick;
    const semiHtml = renderSemiHud(c, snap, esc);
    if (semiHtml !== null) return semiHtml;
    const valTag = formatCompSpec(c);
    if (c.type === 'gnd') {
      return `
        <div class="elec-live-head"><span>${esc(c.label)}</span><span class="elec-live-tag">0 V Referans</span></div>
        <div class="elec-live-row"><span>V</span><b>0.00 V</b></div>
      `;
    }
    const v = snap.componentVoltages?.[c.id] ?? 0;
    const vRms = snap.compVoltagesRms?.[c.id] ?? Math.abs(v);
    const i = snap.componentCurrents?.[c.id] ?? 0;
    const iRms = snap.compCurrentsRms?.[c.id] ?? Math.abs(i);
    const pInst = snap.componentPowers?.[c.id] ?? v * i;
    const pAvg = snap.compPowersAvg?.[c.id] ?? pInst;
    return `
      <div class="elec-live-head">
        <span>${esc(c.label)}</span>
        <span class="elec-live-tag">${esc(valTag)}</span>
      </div>
      <div class="elec-live-row"><span>V</span><b>${formatVoltShort(v)}</b><small>RMS ${formatVoltShort(vRms)}</small></div>
      <div class="elec-live-row"><span>I</span><b>${formatAmpShort(i)}</b><small>RMS ${formatAmpShort(iRms)}</small></div>
      <div class="elec-live-row"><span>P</span><b>${formatPowerShort(pInst)}</b><small>Ort ${formatPowerShort(pAvg)}</small></div>
    `;
  }

  private renderWire(w: Wire, numIdx: number): string {
    const snap = this.state.latestTick;
    const v = snap.wireVoltages?.[w.id] ?? 0;
    const vRms = snap.wireVoltagesRms?.[w.id] ?? Math.abs(v);
    const i = snap.wireCurrents?.[w.id] ?? 0;
    const iRms = snap.wireCurrentsRms?.[w.id] ?? Math.abs(i);
    return `
      <div class="elec-live-head">
        <span>Kablo #${numIdx}</span>
        <span class="elec-live-tag">${esc(snap.wireTypes?.[w.id] || 'HAT')}</span>
      </div>
      <div class="elec-live-row"><span>V</span><b>${formatVoltShort(v)}</b><small>RMS ${formatVoltShort(vRms)}</small></div>
      <div class="elec-live-row"><span>I</span><b>${formatAmpShort(i)}</b><small>RMS ${formatAmpShort(iRms)}</small></div>
    `;
  }
}

function formatCompSpec(c: Component): string {
  const semiSpec = formatSemiSpec(c);
  if (semiSpec) return semiSpec;
  const p = c.props || {};
  switch (c.type) {
    case 'resistor': return formatOhmsShort(num(p.ohms, 1000));
    case 'potentiometer': {
      const wp = num(p.wiperPos, 0.5);
      const pct = Math.round((wp > 1 ? wp : wp * 100));
      return `${formatOhmsShort(num(p.ohms, 10000))} (%${pct})`;
    }
    case 'capacitor': return formatCap(num(p.capacitance, 100e-6));
    case 'inductor': return formatInd(num(p.inductance, 10e-3));
    case 'dc_source': {
      const rInt = num(p.rInt, 0);
      return rInt > 0 ? `${num(p.voltage, 5)}V • r=${rInt}Ω` : `${num(p.voltage, 5)} V DC`;
    }
    case 'dc_current_source': return `${formatAmpShort(num(p.current, 0.01))} DC`;
    case 'ac_source': return `${num(p.voltageRms, 12)}V • ${num(p.frequency, 50)}Hz`;
    case 'pwm_source': return `${num(p.vHigh, 5)}V • ${num(p.frequency, 100)}Hz • %${Math.round(num(p.dutyCycle, 50))}`;
    case 'diode': return `Vf ${num(p.forwardVoltage, 0.7)}V`;
    case 'led': return `Vf ${num(p.forwardVoltage, 2.0)}V`;
    case 'switch_spst': return 'SPST Anahtar';
    case 'ammeter': return 'Ampermetre';
    case 'voltmeter': return 'Voltmetre';
    default: return c.type;
  }
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
