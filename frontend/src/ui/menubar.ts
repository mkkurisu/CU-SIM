import { APP_NAME } from '../config/app_info';
import { t } from '../i18n';
import type { AppSettings, ModuleId, TickSnapshot, ToolMode } from '../types/circuit';

const ELEC_SPEED_OPTS: Array<{ v: number; lbl: string }> = [
  { v: 0.0005, lbl: '0.5 ms/s' },
  { v: 0.001, lbl: '1 ms/s' },
  { v: 0.005, lbl: '5 ms/s' },
  { v: 0.01, lbl: '10 ms/s' },
  { v: 0.02, lbl: '20 ms/s' },
  { v: 0.05, lbl: '50 ms/s' },
  { v: 0.1, lbl: '100 ms/s' },
  { v: 1, lbl: '1x' },
];

export interface MenuBarActions {
  onOpenFile: () => void;
  onSaveFile: () => void;
  onSaveAsFile: () => void;
  onExport: (format: 'png' | 'jpg' | 'pdf' | 'svg') => void;
  onToolSelect: (tool: ToolMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onStart: () => void;
  onPause: () => void;
  onStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleCurrentFlow: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
}

export class MenuBar {
  private container: HTMLElement;
  private actions: MenuBarActions;
  private settings: AppSettings;
  private hasCircuit = false;
  private moduleId: ModuleId = 'electromechanical';
  private activeSpeed = 1;
  private activeTool: ToolMode = 'select';
  private canUndo = false;
  private canRedo = false;
  private lastSnap: TickSnapshot | null = null;
  private openMenu: 'file' | 'sim' | null = null;
  private ac = new AbortController();

  constructor(container: HTMLElement, settings: AppSettings, actions: MenuBarActions) {
    this.container = container;
    this.settings = { ...settings };
    this.actions = actions;
    window.addEventListener('click', () => {
      if (this.openMenu) {
        this.openMenu = null;
        this.syncDropdowns();
      }
    }, { signal: this.ac.signal });
    this.render();
  }

  destroy(): void {
    this.ac.abort();
  }

  setSettings(next: AppSettings): void {
    this.settings = { ...next };
    this.render();
  }

  setCircuitActive(
    hasCircuit: boolean,
    speed = 1,
    tool: ToolMode = 'select',
    moduleId: ModuleId = 'electromechanical'
  ): void {
    this.hasCircuit = hasCircuit;
    this.activeSpeed = speed;
    this.activeTool = tool;
    this.moduleId = moduleId;
    this.render();
  }

  setTool(tool: ToolMode): void {
    this.activeTool = tool;
    this.container.querySelector('#mb-tool-select')?.classList.toggle('btn-active', tool === 'select');
    this.container.querySelector('#mb-tool-wire')?.classList.toggle('btn-active', tool === 'wire');
  }

  setHistoryState(canUndo: boolean, canRedo: boolean): void {
    this.canUndo = canUndo;
    this.canRedo = canRedo;
    const u = this.container.querySelector('#mb-undo') as HTMLButtonElement | null;
    const r = this.container.querySelector('#mb-redo') as HTMLButtonElement | null;
    if (u) u.disabled = !canUndo;
    if (r) r.disabled = !canRedo;
  }

  updateSnapshot(snap: TickSnapshot): void {
    this.lastSnap = snap;
    this.activeSpeed = snap.speed || this.activeSpeed;
    const tel = this.container.querySelector('#sim-telemetry') as HTMLElement | null;
    const btnStart = this.container.querySelector('#mb-start') as HTMLButtonElement | null;
    const btnPause = this.container.querySelector('#mb-pause') as HTMLButtonElement | null;
    if (!tel || !btnStart || !btnPause) return;

    const l = t(this.settings.language);
    const statusLabel =
      snap.status === 'running'
        ? l.statusRunning
        : snap.status === 'paused'
        ? l.statusPaused
        : snap.status === 'error'
        ? snap.scenario?.faultActive && !snap.shortCircuit?.active
          ? 'TESİS HATASI!'
          : l.statusError
        : l.statusIdle;
    const timeStr =
      this.moduleId === 'electronics' && snap.simTime > 0 && snap.simTime < 1
        ? `${(snap.simTime * 1000).toFixed(2)}ms`
        : `${snap.simTime.toFixed(snap.speed < 1 ? 3 : 2)}s`;
    tel.textContent = `${statusLabel} | T:${snap.tick} | ${timeStr}`;
    tel.classList.toggle('running', snap.status === 'running');
    tel.classList.toggle('error', snap.status === 'error');
    btnStart.classList.toggle('btn-primary', snap.status !== 'running');
    btnPause.classList.toggle('btn-pause-active', snap.status === 'running');

    this.container.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => {
      const spd = parseFloat(b.dataset.speed || '1');
      b.classList.toggle('active', Math.abs(spd - this.activeSpeed) <= Math.max(1e-6, spd * 0.05));
    });
  }

  private syncDropdowns(): void {
    const fileMenu = this.container.querySelector('#menu-file-drop') as HTMLElement | null;
    const simMenu = this.container.querySelector('#menu-sim-drop') as HTMLElement | null;
    if (fileMenu) fileMenu.hidden = this.openMenu !== 'file';
    if (simMenu) simMenu.hidden = this.openMenu !== 'sim';
  }

  private render(): void {
    const l = t(this.settings.language);
    const dis = this.hasCircuit ? '' : 'disabled';
    this.container.innerHTML = `
      <div class="menubar-left">
        <span class="menubar-brand">${APP_NAME}</span>
        <div class="menu-wrap">
          <button type="button" class="btn menu-trigger" id="menu-file-btn" data-tooltip="Dosya aç, kaydet ve devre görselini dışa aktar">${l.fileMenu} ▾</button>
          <div class="menu-dropdown" id="menu-file-drop" hidden>
            <button type="button" class="menu-item" id="mi-open">📂 ${l.openFile}</button>
            <button type="button" class="menu-item" id="mi-save" ${dis}>💾 ${l.saveFile}</button>
            <button type="button" class="menu-item" id="mi-save-as" ${dis}>📝 ${l.saveAsFile}</button>
            <div class="menu-sep"></div>
            <div class="menu-subhead">${l.exportFile}</div>
            <button type="button" class="menu-item" data-export="png" ${dis}>🖼 PNG Görseli (.png)</button>
            <button type="button" class="menu-item" data-export="jpg" ${dis}>🖼 JPEG Görseli (.jpg)</button>
            <button type="button" class="menu-item" data-export="pdf" ${dis}>📄 PDF Belgesi (.pdf)</button>
            <button type="button" class="menu-item" data-export="svg" ${dis}>📐 SVG Vektörel (.svg)</button>
          </div>
        </div>
        <div class="menu-wrap">
          <button type="button" class="btn menu-trigger" id="menu-sim-btn" data-tooltip="Simülasyon hızı, akım noktaları ve ses ayarları">${l.simMenu} ▾</button>
          <div class="menu-dropdown" id="menu-sim-drop" hidden>
            <div class="menu-subhead">${this.moduleId === 'electronics' ? 'Elektronik Zaman Ölçeği' : l.simSpeed}</div>
            ${
              this.moduleId === 'electronics'
                ? `<div class="menu-speed-grid">${ELEC_SPEED_OPTS.map(
                    (o) =>
                      `<button type="button" class="menu-speed-btn ${Math.abs(o.v - this.activeSpeed) <= Math.max(1e-6, o.v * 0.05) ? 'active' : ''}" data-speed="${o.v}" ${dis}>${o.lbl}</button>`
                  ).join('')}</div>`
                : `<div class="menu-speed-row">${[0.1, 1, 2, 5]
                    .map(
                      (s) =>
                        `<button type="button" class="menu-speed-btn ${Math.abs(s - this.activeSpeed) < 0.01 ? 'active' : ''}" data-speed="${s}" ${dis}>${s}x</button>`
                    )
                    .join('')}</div>`
            }
            <div class="menu-sep"></div>
            <button type="button" class="menu-item menu-check" id="mi-flow">
              <span>${this.settings.showCurrentFlow ? '☑' : '☐'}</span> ${l.currentFlow}
            </button>
            <button type="button" class="menu-item menu-check" id="mi-mute">
              <span>${this.settings.muted ? '☑' : '☐'}</span> ${l.muteSounds}
            </button>
          </div>
        </div>
        ${
          this.hasCircuit
            ? `<div class="menubar-divider"></div>
               <button type="button" class="btn ${this.activeTool === 'select' ? 'btn-active' : ''}" id="mb-tool-select" data-tooltip="Seçim Aracı (ESC) — Eleman seç, taşı veya pin uzat">↖ ${l.selectTool}</button>
               <button type="button" class="btn ${this.activeTool === 'wire' ? 'btn-active' : ''}" id="mb-tool-wire" data-tooltip="Kablo Çizim Aracı (W) — İki pin arası iletken çek">╱ ${l.wireTool}</button>`
            : ''
        }
      </div>

      ${
        this.hasCircuit
          ? `<div class="menubar-history">
              <button type="button" class="btn menubar-history-btn" id="mb-undo" data-tooltip="Geri Al (Ctrl+Z)" ${this.canUndo ? '' : 'disabled'}>↶ ${l.undoBtn}</button>
              <button type="button" class="btn menubar-history-btn" id="mb-redo" data-tooltip="İleri Al (Ctrl+Y)" ${this.canRedo ? '' : 'disabled'}>↷ ${l.redoBtn}</button>
            </div>
            <div class="menubar-center">
              <button type="button" class="btn btn-primary" id="mb-start" data-tooltip="Simülasyonu Başlat / Sürdür">▶ ${l.startSim}</button>
              <button type="button" class="btn" id="mb-pause" data-tooltip="Simülasyonu Duraklat">⏸ ${l.pauseSim}</button>
              <button type="button" class="btn" id="mb-step" data-tooltip="Tek Adım İlerle">⏭ ${l.stepSim}</button>
              <button type="button" class="btn" id="mb-reset" data-tooltip="Simülasyonu Sıfırla (t = 0)">↺ ${l.resetSim}</button>
            </div>
            <div class="menubar-spacer-right"></div>`
          : '<div></div>'
      }

      <div class="menubar-right">
        ${this.hasCircuit ? `<span class="sim-telemetry" id="sim-telemetry" data-tooltip="Simülasyon durumu, adım sayısı ve sanal süre">${l.statusIdle} | T:0 | 0.00s</span>` : ''}
        <button type="button" class="btn" id="mb-settings" data-tooltip="${l.settingsBtn} — Görünüm, simülasyon ve kısayollar">⚙ ${l.settingsBtn}</button>
      </div>
    `;

    this.bindEvents();
    this.syncDropdowns();
    if (this.hasCircuit && this.lastSnap) {
      this.updateSnapshot(this.lastSnap);
    }
  }

  private bindEvents(): void {
    const fileBtn = this.container.querySelector('#menu-file-btn');
    const simBtn = this.container.querySelector('#menu-sim-btn');
    fileBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openMenu = this.openMenu === 'file' ? null : 'file';
      this.syncDropdowns();
    });
    simBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openMenu = this.openMenu === 'sim' ? null : 'sim';
      this.syncDropdowns();
    });

    this.container.querySelector('#mi-open')?.addEventListener('click', () => {
      this.openMenu = null;
      this.syncDropdowns();
      this.actions.onOpenFile();
    });
    this.container.querySelector('#mi-save')?.addEventListener('click', () => {
      this.openMenu = null;
      this.syncDropdowns();
      this.actions.onSaveFile();
    });
    this.container.querySelector('#mi-save-as')?.addEventListener('click', () => {
      this.openMenu = null;
      this.syncDropdowns();
      this.actions.onSaveAsFile();
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openMenu = null;
        this.syncDropdowns();
        const fmt = btn.dataset.export as 'png' | 'jpg' | 'pdf' | 'svg' | undefined;
        if (fmt) this.actions.onExport(fmt);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const spd = parseFloat(btn.dataset.speed || '1');
        this.activeSpeed = spd;
        this.openMenu = null;
        this.syncDropdowns();
        this.actions.onSpeedChange(spd);
      });
    });
    this.container.querySelector('#mi-flow')?.addEventListener('click', () => {
      this.openMenu = null;
      this.syncDropdowns();
      this.actions.onToggleCurrentFlow();
    });
    this.container.querySelector('#mi-mute')?.addEventListener('click', () => {
      this.openMenu = null;
      this.syncDropdowns();
      this.actions.onToggleMute();
    });

    this.container.querySelector('#mb-tool-select')?.addEventListener('click', () => this.actions.onToolSelect('select'));
    this.container.querySelector('#mb-tool-wire')?.addEventListener('click', () => this.actions.onToolSelect('wire'));
    this.container.querySelector('#mb-undo')?.addEventListener('click', this.actions.onUndo);
    this.container.querySelector('#mb-redo')?.addEventListener('click', this.actions.onRedo);
    this.container.querySelector('#mb-start')?.addEventListener('click', this.actions.onStart);
    this.container.querySelector('#mb-pause')?.addEventListener('click', this.actions.onPause);
    this.container.querySelector('#mb-step')?.addEventListener('click', this.actions.onStep);
    this.container.querySelector('#mb-reset')?.addEventListener('click', this.actions.onReset);
    this.container.querySelector('#mb-settings')?.addEventListener('click', this.actions.onOpenSettings);
  }
}
