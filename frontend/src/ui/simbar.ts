import { t } from '../i18n';
import type { Language, ModuleId, TickSnapshot, ToolMode } from '../types/circuit';

const MODULE_LABELS: Record<ModuleId, string> = {
  electromechanical: 'Elektromekanik',
  electronics: 'Elektrik-Elektronik',
  plc: 'Sanal PLC',
  hybrid: 'Hibrit Proje',
  tutorial: 'Eğitim',
};

export interface SimBarActions {
  onBackToLauncher: () => void;
  onToolSelect: (tool: ToolMode) => void;
  onStart: () => void;
  onPause: () => void;
  onStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
  onRotate: () => void;
  onDelete: () => void;
  onSave: () => void;
  onLoad: () => void;
}

export class SimBar {
  private telemetryEl: HTMLElement;
  private speedSelect: HTMLSelectElement;
  private btnStart: HTMLButtonElement;
  private btnPause: HTMLButtonElement;
  private btnSelect: HTMLButtonElement;
  private btnWire: HTMLButtonElement;
  private lang: Language = 'tr';

  constructor(
    container: HTMLElement,
    moduleId: ModuleId,
    actions: SimBarActions
  ) {
    container.innerHTML = `
      <div class="simbar-group">
        <span class="simbar-module">${MODULE_LABELS[moduleId] || moduleId}</span>
        <button class="btn" id="btn-launcher">← Launcher</button>
        <button class="btn btn-active" id="btn-tool-select" title="ESC">↖ Seçim</button>
        <button class="btn" id="btn-tool-wire" title="W">╱ Kablo (W)</button>
      </div>

      <div class="simbar-group">
        <button class="btn btn-primary" id="btn-start">▶ Başlat</button>
        <button class="btn" id="btn-pause">⏸ Duraklat</button>
        <button class="btn" id="btn-step">⏭ Adım</button>
        <button class="btn" id="btn-reset">↺ Sıfırla</button>
        <select class="sim-select" id="sel-speed" title="Simülasyon Hızı">
          <option value="0.1">0.1x</option>
          <option value="1" selected>1x</option>
          <option value="2">2x</option>
          <option value="5">5x</option>
        </select>
      </div>

      <div class="simbar-group">
        <button class="btn" id="btn-rotate" title="R">↻</button>
        <button class="btn btn-danger" id="btn-delete" title="Del">✕</button>
        <button class="btn" id="btn-save">💾 Kaydet</button>
        <button class="btn" id="btn-load">📂 Yükle</button>
        <span class="sim-telemetry" id="sim-telemetry">HAZIR | T:0</span>
      </div>
    `;

    this.telemetryEl = container.querySelector('#sim-telemetry') as HTMLElement;
    this.speedSelect = container.querySelector('#sel-speed') as HTMLSelectElement;
    this.btnStart = container.querySelector('#btn-start') as HTMLButtonElement;
    this.btnPause = container.querySelector('#btn-pause') as HTMLButtonElement;
    this.btnSelect = container.querySelector('#btn-tool-select') as HTMLButtonElement;
    this.btnWire = container.querySelector('#btn-tool-wire') as HTMLButtonElement;

    container.querySelector('#btn-launcher')?.addEventListener('click', actions.onBackToLauncher);
    this.btnSelect.addEventListener('click', () => actions.onToolSelect('select'));
    this.btnWire.addEventListener('click', () => actions.onToolSelect('wire'));
    container.querySelector('#btn-start')?.addEventListener('click', actions.onStart);
    container.querySelector('#btn-pause')?.addEventListener('click', actions.onPause);
    container.querySelector('#btn-step')?.addEventListener('click', actions.onStep);
    container.querySelector('#btn-reset')?.addEventListener('click', actions.onReset);
    container.querySelector('#btn-rotate')?.addEventListener('click', actions.onRotate);
    container.querySelector('#btn-delete')?.addEventListener('click', actions.onDelete);
    container.querySelector('#btn-save')?.addEventListener('click', actions.onSave);
    container.querySelector('#btn-load')?.addEventListener('click', actions.onLoad);
    this.speedSelect.addEventListener('change', () => {
      actions.onSpeedChange(parseFloat(this.speedSelect.value));
    });
  }

  setLanguage(lang: Language): void {
    this.lang = lang;
  }

  setTool(tool: ToolMode): void {
    this.btnSelect.classList.toggle('btn-active', tool === 'select');
    this.btnWire.classList.toggle('btn-active', tool === 'wire');
  }

  updateSnapshot(snap: TickSnapshot): void {
    const l = t(this.lang);
    const statusLabel =
      snap.status === 'running'
        ? l.statusRunning
        : snap.status === 'paused'
        ? l.statusPaused
        : snap.status === 'error'
        ? l.statusError
        : l.statusIdle;
    const dec = snap.speed < 1 ? 3 : 2;
    this.telemetryEl.textContent = `${statusLabel} | T:${snap.tick} | ${snap.simTime.toFixed(dec)}s`;
    this.telemetryEl.classList.toggle('running', snap.status === 'running');
    this.telemetryEl.classList.toggle('error', snap.status === 'error');
    this.btnStart.classList.toggle('btn-primary', snap.status !== 'running');
    this.btnPause.classList.toggle('btn-pause-active', snap.status === 'running');
  }
}
