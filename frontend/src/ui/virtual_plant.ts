import type { Component, ScenarioConfig, ScenarioSnapshot, ScenarioType, TickSnapshot } from '../types/circuit';
import { showToast } from './toast';
import { drawVirtualPlantScene, type PlantAnimState } from './virtual_plant_draw';
import { BASE_SCENARIO_FIELDS, escAttr, renderVirtualPlantPanelHtml } from './virtual_plant_ui';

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
  private pressEnabled: boolean;
  private useDrainPump: boolean;
  private bindings: Record<string, string>;
  private latestSnap: ScenarioSnapshot;
  private simRunning = false;
  private simSpeed = 1;
  private lastFaultActive = false;
  private anim: PlantAnimState = { animTime: 0, m1Angle: 0, m2Angle: 0, m3Angle: 0, beltPhase: 0 };
  private lastFrameMs = 0;
  private rafId = 0;
  private canvasEl: HTMLCanvasElement | null = null;
  private ac = new AbortController();

  constructor(
    private slotEl: HTMLElement,
    private openBtn: HTMLButtonElement,
    initial: {
      open: boolean; widthPx: number; scenario: ScenarioType;
      pressEnabled: boolean; useDrainPump: boolean; bindings: Record<string, string>;
    },
    private cb: VirtualPlantCallbacks
  ) {
    this.open = initial.open;
    this.widthPx = Math.min(560, Math.max(250, initial.widthPx || 320));
    this.scenarioType = initial.scenario || 'elevator';
    this.pressEnabled = Boolean(initial.pressEnabled);
    this.useDrainPump = Boolean(initial.useDrainPump);
    this.bindings = this.buildBindings(this.scenarioType, initial.bindings);
    this.latestSnap = this.fallbackSnapshot();

    this.openBtn.addEventListener('click', () => this.setOpen(true), { signal: this.ac.signal });
    this.render();
    this.syncVisibility();
    this.startLoop();
    if (this.open) this.emitConfig();
  }

  getState() {
    return {
      open: this.open, widthPx: this.widthPx, scenario: this.scenarioType,
      pressEnabled: this.pressEnabled, useDrainPump: this.useDrainPump, bindings: { ...this.bindings },
    };
  }

  updateTick(tick: TickSnapshot): void {
    this.simRunning = tick.status === 'running';
    this.simSpeed = tick.speed || 1;
    if (!tick.scenario) return;
    if (tick.scenario.faultActive && !this.lastFaultActive && tick.scenario.faultMessage) {
      showToast(tick.scenario.faultMessage, 'error');
    }
    this.lastFaultActive = Boolean(tick.scenario.faultActive);
    this.latestSnap = tick.scenario;
    this.updateLiveControls();
  }

  refreshComponentList(): void {
    const dl = this.slotEl.querySelector('#vp-tag-list');
    if (!dl) return;
    const labels = Array.from(new Set(this.cb.getComponents().map((c) => c.label.trim()).filter(Boolean))).sort();
    dl.innerHTML = labels.map((l) => `<option value="${escAttr(l)}"></option>`).join('');
  }

  destroy(): void { cancelAnimationFrame(this.rafId); this.ac.abort(); }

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
    this.cb.onConfigure({
      type: this.scenarioType, enabled: this.open,
      pressEnabled: this.pressEnabled, useDrainPump: this.useDrainPump, bindings: { ...this.bindings },
    });
  }

  private buildBindings(type: ScenarioType, prev: Record<string, string>): Record<string, string> {
    const next: Record<string, string> = {};
    const extra = [
      ...BASE_SCENARIO_FIELDS[type],
      ...(type === 'conveyor' ? [{ key: 'motor2', label: '', def: 'MO2' }, { key: 'ls3', label: '', def: 'LS3' }] : []),
      ...(type === 'water_tank' ? [{ key: 'motor3', label: '', def: 'MO3' }] : []),
    ];
    for (const f of extra) next[f.key] = prev[f.key] !== undefined ? prev[f.key] : f.def;
    return next;
  }

  private fallbackSnapshot(): ScenarioSnapshot {
    return {
      type: this.scenarioType, enabled: this.open, pressEnabled: this.pressEnabled, useDrainPump: this.useDrainPump,
      bindings: { ...this.bindings }, position: this.scenarioType === 'conveyor' ? 0.5 : this.scenarioType === 'elevator' ? 0.05 : 0.02,
      pressPos: 0, level: this.scenarioType === 'water_tank' ? 0.35 : 0, velocity: 0,
      motor1Dir: 0, motor1Speed: 0, motor2Dir: 0, motor2Speed: 0, motor3Dir: 0, motor3Speed: 0,
      obstacleActive: false, drainRate: 0.25, lampOn: false, buzzerOn: false,
      faultActive: false, faultKind: '', faultMessage: '', activeSensors: {}, triggeredLabels: {},
    };
  }

  private render(): void {
    this.slotEl.innerHTML = renderVirtualPlantPanelHtml(this.scenarioType, this.pressEnabled, this.useDrainPump, this.bindings, this.latestSnap);
    this.canvasEl = this.slotEl.querySelector('#vp-canvas');
    this.refreshComponentList();
    this.bindEvents();
    this.updateLiveControls();
  }

  private bindEvents(): void {
    this.slotEl.querySelector('#vp-close-btn')?.addEventListener('click', () => this.setOpen(false));
    this.slotEl.querySelector('#vp-scenario-sel')?.addEventListener('change', (e) => {
      this.scenarioType = (e.target as HTMLSelectElement).value as ScenarioType;
      this.bindings = this.buildBindings(this.scenarioType, {});
      this.latestSnap = this.fallbackSnapshot();
      this.lastFaultActive = false;
      this.render();
      this.emitConfig();
    });
    this.slotEl.querySelector('#vp-press-chk')?.addEventListener('change', (e) => {
      this.pressEnabled = (e.target as HTMLInputElement).checked;
      this.render();
      this.emitConfig();
    });
    this.slotEl.querySelector('#vp-drain-pump-chk')?.addEventListener('change', (e) => {
      this.useDrainPump = (e.target as HTMLInputElement).checked;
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
    this.slotEl.querySelector('#vp-resizer')?.addEventListener('mousedown', (e: Event) => {
      const me = e as MouseEvent;
      me.preventDefault();
      const startX = me.clientX, startW = this.widthPx;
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
    const faultEl = this.slotEl.querySelector('#vp-fault-banner') as HTMLElement | null;
    if (faultEl) {
      faultEl.hidden = !s.faultActive;
      faultEl.textContent = s.faultMessage ? `⚠ ${s.faultMessage}` : '';
    }
    this.slotEl.querySelectorAll<HTMLElement>('[data-led]').forEach((led) => {
      const k = led.dataset.led || '';
      const active = Boolean(s.activeSensors?.[k]) || (k === 'motor' && s.motor1Speed > 0.01) || (k === 'motor1' && s.motor1Speed > 0.01) || (k === 'motor2' && s.motor2Speed > 0.01) || (k === 'motor3' && s.motor3Speed > 0.01) || (k === 'lamp' && s.lampOn) || (k === 'buzzer' && s.buzzerOn);
      led.classList.toggle('on', active);
    });
    const obsBtn = this.slotEl.querySelector('#vp-obstacle-btn') as HTMLButtonElement | null;
    if (obsBtn) {
      obsBtn.disabled = s.position <= 0.02;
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
      const dt = this.lastFrameMs > 0 ? Math.min(0.05, (now - this.lastFrameMs) / 1000) : 0;
      this.lastFrameMs = now;
      if (this.simRunning && dt > 0) {
        const sdt = dt * this.simSpeed;
        const s = this.latestSnap;
        this.anim.animTime += sdt;
        this.anim.m1Angle += (s.motor1Dir || 1) * s.motor1Speed * 8 * sdt;
        this.anim.m2Angle += (s.motor2Dir || 1) * s.motor2Speed * 8 * sdt;
        this.anim.m3Angle += (s.motor3Dir || 1) * s.motor3Speed * 8 * sdt;
        this.anim.beltPhase += s.motor1Dir * s.motor1Speed * 60 * sdt;
      }
      if (this.open && this.canvasEl) {
        const rect = this.canvasEl.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          const dpr = window.devicePixelRatio || 1;
          const pw = Math.floor(rect.width * dpr), ph = Math.floor(rect.height * dpr);
          if (this.canvasEl.width !== pw || this.canvasEl.height !== ph) { this.canvasEl.width = pw; this.canvasEl.height = ph; }
          const ctx = this.canvasEl.getContext('2d');
          if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawVirtualPlantScene(ctx, rect.width, rect.height, this.latestSnap, this.cb.isLight(), this.anim); }
        }
      }
      this.rafId = requestAnimationFrame(draw);
    };
    this.rafId = requestAnimationFrame(draw);
  }
}
