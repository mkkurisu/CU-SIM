import type { Component, ScenarioConfig, ScenarioSnapshot, ScenarioType } from '../types/circuit';
import { drawVirtualPlantScene } from './virtual_plant_draw';

interface BindingField { key: string; label: string; def: string; }

const SCENARIO_FIELDS: Record<ScenarioType, BindingField[]> = {
  elevator: [
    { key: 'motor', label: 'Motor', def: 'MO1' },
    { key: 'ls1', label: 'Zemin Kat', def: 'LS1' },
    { key: 'ls2', label: 'Orta Kat', def: 'LS2' },
    { key: 'ls3', label: 'Üst Kat', def: 'LS3' },
  ],
  conveyor: [
    { key: 'motor', label: 'Bant Motoru', def: 'MO1' },
    { key: 'ls1', label: 'Sol Uç', def: 'LS1' },
    { key: 'ls2', label: 'Sağ Uç', def: 'LS2' },
  ],
  gate: [
    { key: 'motor', label: 'Kapı Motoru', def: 'MO1' },
    { key: 'ls1', label: 'Tam Kapalı', def: 'LS1' },
    { key: 'ls2', label: 'Tam Açık', def: 'LS2' },
    { key: 'ph1', label: 'Fotosel', def: 'PH1' },
    { key: 'lamp', label: 'İkaz Lamba', def: 'H1' },
    { key: 'buzzer', label: 'Buzzer', def: 'BZ1' },
  ],
  water_tank: [
    { key: 'motor1', label: 'Pompa 1', def: 'MO1' },
    { key: 'motor2', label: 'Pompa 2 (Yedek)', def: 'MO2' },
    { key: 'ls1', label: 'Alt Şamandıra', def: 'LS1' },
    { key: 'ls2', label: 'Üst Şamandıra', def: 'LS2' },
  ],
};

export interface VirtualPlantCallbacks {
  getComponents: () => Component[];
  isLight: () => boolean;
  onConfigure: (cfg: ScenarioConfig) => void;
  onAction: (action: string, value?: number) => void;
  onLayoutChange: () => void;
}

export class VirtualPlantPanel {
  private open: boolean;
  private widthPx: number;
  private scenarioType: ScenarioType;
  private bindings: Record<string, string>;
  private latestSnap: ScenarioSnapshot;
  private rafId = 0;
  private canvasEl: HTMLCanvasElement | null = null;
  private ac = new AbortController();

  constructor(
    private slotEl: HTMLElement,
    private openBtn: HTMLButtonElement,
    initial: { open: boolean; widthPx: number; scenario: ScenarioType; bindings: Record<string, string> },
    private cb: VirtualPlantCallbacks
  ) {
    this.open = initial.open;
    this.widthPx = Math.min(560, Math.max(250, initial.widthPx || 320));
    this.scenarioType = initial.scenario || 'elevator';
    this.bindings = this.buildBindings(this.scenarioType, initial.bindings);
    this.latestSnap = this.fallbackSnapshot();

    this.openBtn.addEventListener('click', () => this.setOpen(true), { signal: this.ac.signal });
    this.render();
    this.syncVisibility();
    this.startLoop();
    if (this.open) this.emitConfig();
  }

  getState(): { open: boolean; widthPx: number; scenario: ScenarioType; bindings: Record<string, string> } {
    return { open: this.open, widthPx: this.widthPx, scenario: this.scenarioType, bindings: { ...this.bindings } };
  }

  updateSnapshot(snap?: ScenarioSnapshot): void {
    if (!snap) return;
    this.latestSnap = snap;
    this.updateLiveControls();
  }

  refreshComponentList(): void {
    const dl = this.slotEl.querySelector('#vp-tag-list');
    if (!dl) return;
    const labels = Array.from(new Set(this.cb.getComponents().map((c) => c.label.trim()).filter(Boolean))).sort();
    dl.innerHTML = labels.map((l) => `<option value="${esc(l)}"></option>`).join('');
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.ac.abort();
  }

  private setOpen(next: boolean): void {
    this.open = next;
    this.syncVisibility();
    this.emitConfig();
    requestAnimationFrame(() => this.cb.onLayoutChange());
  }

  private syncVisibility(): void {
    this.slotEl.hidden = !this.open;
    this.slotEl.style.width = `${this.widthPx}px`;
    this.openBtn.hidden = this.open;
  }

  private emitConfig(): void {
    this.cb.onConfigure({ type: this.scenarioType, enabled: this.open, bindings: { ...this.bindings } });
  }

  private buildBindings(type: ScenarioType, prev: Record<string, string>): Record<string, string> {
    const next: Record<string, string> = {};
    for (const f of SCENARIO_FIELDS[type]) {
      next[f.key] = prev[f.key] !== undefined ? prev[f.key] : f.def;
    }
    return next;
  }

  private fallbackSnapshot(): ScenarioSnapshot {
    return {
      type: this.scenarioType, enabled: this.open, bindings: { ...this.bindings },
      position: this.scenarioType === 'conveyor' ? 0.5 : 0, level: this.scenarioType === 'water_tank' ? 0.35 : 0,
      velocity: 0, motor1Dir: 0, motor1Speed: 0, motor2Speed: 0, obstacleActive: false,
      drainRate: 0.25, lampOn: false, buzzerOn: false, activeSensors: {}, triggeredLabels: {},
    };
  }

  private render(): void {
    const fields = SCENARIO_FIELDS[this.scenarioType];
    this.slotEl.innerHTML = `
      <div class="vp-resizer" id="vp-resizer" title="Genişliği Ayarla"></div>
      <div class="vp-inner">
        <div class="vp-header">
          <span class="vp-title">🏭 Sanal Tesis</span>
          <button type="button" class="sidebar-collapse-btn" id="vp-close-btn" title="Gizle">»</button>
        </div>
        <div class="vp-controls-bar">
          <select class="props-select" id="vp-scenario-sel">
            <option value="elevator" ${this.scenarioType === 'elevator' ? 'selected' : ''}>1. Asansör Sistemi</option>
            <option value="conveyor" ${this.scenarioType === 'conveyor' ? 'selected' : ''}>2. Konveyör Bant</option>
            <option value="gate" ${this.scenarioType === 'gate' ? 'selected' : ''}>3. Otomatik Garaj Kapısı</option>
            <option value="water_tank" ${this.scenarioType === 'water_tank' ? 'selected' : ''}>4. Su Deposu / Hidrofor</option>
          </select>
        </div>
        <div class="vp-bindings">
          <datalist id="vp-tag-list"></datalist>
          ${fields.map((f) => `
            <label class="vp-bind-item">
              <span><i class="vp-led" data-led="${f.key}"></i>${f.label}</span>
              <input class="vp-bind-input" list="vp-tag-list" data-bind="${f.key}" value="${esc(this.bindings[f.key] ?? f.def)}" />
            </label>`).join('')}
        </div>
        <div class="vp-canvas-wrap"><canvas class="vp-canvas" id="vp-canvas"></canvas></div>
        <div class="vp-footer" id="vp-footer">${this.renderFooterHtml()}</div>
      </div>
    `;
    this.canvasEl = this.slotEl.querySelector('#vp-canvas');
    this.refreshComponentList();
    this.bindEvents();
    this.updateLiveControls();
  }

  private renderFooterHtml(): string {
    if (this.scenarioType === 'conveyor') {
      return `<button type="button" class="btn btn-primary vp-action-btn" id="vp-reset-box">↺ Kutuyu Ortala / Sıfırla</button>`;
    }
    if (this.scenarioType === 'gate') {
      return `
        <button type="button" class="btn vp-action-btn ${this.latestSnap.obstacleActive ? 'btn-pause-active' : ''}" id="vp-obstacle-btn">
          ${this.latestSnap.obstacleActive ? '🚧 Engeli Kaldır (PH1)' : '🚧 Engel / Fotosel Koy (PH1)'}
        </button>
        <div class="vp-badges">
          <span class="vp-badge" id="vp-lamp-badge">💡 H1</span>
          <span class="vp-badge" id="vp-buzz-badge">🔊 BZ1</span>
        </div>`;
    }
    if (this.scenarioType === 'water_tank') {
      const pct = Math.round((this.latestSnap.drainRate ?? 0.25) * 100);
      return `
        <div class="vp-slider-row">
          <span>Tahliye Vanası: <b id="vp-drain-val">%${pct}</b></span>
          <input type="range" id="vp-drain-slider" min="0" max="100" step="5" value="${pct}" />
        </div>`;
    }
    return `<div class="vp-telemetry" id="vp-elev-tel">Konum: %0 • Kat: Zemin</div>`;
  }

  private bindEvents(): void {
    this.slotEl.querySelector('#vp-close-btn')?.addEventListener('click', () => this.setOpen(false));
    this.slotEl.querySelector('#vp-scenario-sel')?.addEventListener('change', (e) => {
      this.scenarioType = (e.target as HTMLSelectElement).value as ScenarioType;
      this.bindings = this.buildBindings(this.scenarioType, {});
      this.latestSnap = this.fallbackSnapshot();
      this.render();
      this.emitConfig();
    });

    this.slotEl.querySelectorAll<HTMLInputElement>('[data-bind]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.dataset.bind;
        if (key) { this.bindings[key] = inp.value.trim(); this.emitConfig(); }
      });
    });

    this.slotEl.querySelector('#vp-reset-box')?.addEventListener('click', () => this.cb.onAction('reset_box', 0));
    this.slotEl.querySelector('#vp-obstacle-btn')?.addEventListener('click', () => this.cb.onAction('toggle_obstacle', 0));
    const drainSlider = this.slotEl.querySelector('#vp-drain-slider') as HTMLInputElement | null;
    drainSlider?.addEventListener('input', () => {
      const pct = parseFloat(drainSlider.value) || 0;
      const lbl = this.slotEl.querySelector('#vp-drain-val');
      if (lbl) lbl.textContent = `%${Math.round(pct)}`;
      this.cb.onAction('set_drain', pct / 100);
    });

    const resizer = this.slotEl.querySelector('#vp-resizer') as HTMLElement | null;
    resizer?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = this.widthPx;
      const onMove = (ev: MouseEvent) => {
        this.widthPx = Math.min(560, Math.max(250, startW + (startX - ev.clientX)));
        this.slotEl.style.width = `${this.widthPx}px`;
        this.cb.onLayoutChange();
      };
      const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  private updateLiveControls(): void {
    const s = this.latestSnap;
    this.slotEl.querySelectorAll<HTMLElement>('[data-led]').forEach((led) => {
      const k = led.dataset.led || '';
      const active = Boolean(s.activeSensors?.[k]) || (k.startsWith('motor') && (k === 'motor2' ? s.motor2Speed > 0.01 : s.motor1Speed > 0.01)) || (k === 'lamp' && s.lampOn) || (k === 'buzzer' && s.buzzerOn);
      led.classList.toggle('on', active);
    });
    const obsBtn = this.slotEl.querySelector('#vp-obstacle-btn');
    if (obsBtn) {
      obsBtn.classList.toggle('btn-pause-active', s.obstacleActive);
      obsBtn.textContent = s.obstacleActive ? '🚧 Engeli Kaldır (PH1)' : '🚧 Engel / Fotosel Koy (PH1)';
    }
    this.slotEl.querySelector('#vp-lamp-badge')?.classList.toggle('on', s.lampOn);
    this.slotEl.querySelector('#vp-buzz-badge')?.classList.toggle('on', s.buzzerOn);
    const elevTel = this.slotEl.querySelector('#vp-elev-tel');
    if (elevTel) {
      const floor = s.activeSensors?.ls3 ? 'Üst Kat' : s.activeSensors?.ls2 ? 'Orta Kat' : s.activeSensors?.ls1 ? 'Zemin Kat' : 'Hareket Halinde';
      elevTel.textContent = `Konum: %${Math.round(s.position * 100)} • ${floor}`;
    }
  }

  private startLoop(): void {
    const draw = (now: number) => {
      if (this.open && this.canvasEl) {
        const rect = this.canvasEl.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          const dpr = window.devicePixelRatio || 1;
          const pw = Math.floor(rect.width * dpr);
          const ph = Math.floor(rect.height * dpr);
          if (this.canvasEl.width !== pw || this.canvasEl.height !== ph) {
            this.canvasEl.width = pw;
            this.canvasEl.height = ph;
          }
          const ctx = this.canvasEl.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawVirtualPlantScene(ctx, rect.width, rect.height, this.latestSnap, this.cb.isLight(), now);
          }
        }
      }
      this.rafId = requestAnimationFrame(draw);
    };
    this.rafId = requestAnimationFrame(draw);
  }
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
