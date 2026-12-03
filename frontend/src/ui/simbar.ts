import type { ModuleId, SymbolStandard, TickSnapshot, ToolMode } from '../types/circuit';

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
  onStandardChange: (std: SymbolStandard) => void;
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
  private standardSelect: HTMLSelectElement;
  private btnSelect: HTMLButtonElement;
  private btnWire: HTMLButtonElement;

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
        <select class="sim-select" id="sel-standard" title="Sembol Standardı">
          <option value="ANSI" selected>Amerikan (ANSI/NEMA)</option>
          <option value="DIN">Alman (DIN)</option>
          <option value="IEC">Uluslararası (IEC)</option>
        </select>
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
    this.standardSelect = container.querySelector('#sel-standard') as HTMLSelectElement;
    this.btnSelect = container.querySelector('#btn-tool-select') as HTMLButtonElement;
    this.btnWire = container.querySelector('#btn-tool-wire') as HTMLButtonElement;

    container.querySelector('#btn-launcher')?.addEventListener('click', actions.onBackToLauncher);
    this.btnSelect.addEventListener('click', () => actions.onToolSelect('select'));
    this.btnWire.addEventListener('click', () => actions.onToolSelect('wire'));
    this.standardSelect.addEventListener('change', () => {
      actions.onStandardChange(this.standardSelect.value as SymbolStandard);
    });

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

  setTool(tool: ToolMode): void {
    this.btnSelect.classList.toggle('btn-active', tool === 'select');
    this.btnWire.classList.toggle('btn-active', tool === 'wire');
  }

  setStandard(std: SymbolStandard): void {
    this.standardSelect.value = std;
  }

  updateSnapshot(snap: TickSnapshot): void {
    const statusLabel =
      snap.status === 'running'
        ? 'ÇALIŞIYOR'
        : snap.status === 'paused'
        ? 'DURAKLATILDI'
        : snap.status === 'error'
        ? 'KISA DEVRE!'
        : 'HAZIR';
    this.telemetryEl.textContent = `${statusLabel} | T:${snap.tick} | ${snap.simTime.toFixed(2)}s`;
    this.telemetryEl.classList.toggle('running', snap.status === 'running');
    this.telemetryEl.classList.toggle('error', snap.status === 'error');
  }
}
