import './styles/main.css';
import { CanvasInteraction } from './canvas/interaction';
import { CanvasRenderer } from './canvas/renderer';
import { CanvasState } from './canvas/state';
import { Viewport } from './canvas/viewport';
import { api } from './services/api';
import type { AppSettings, ModuleId, Project, TickSnapshot } from './types/circuit';
import { renderLauncher } from './ui/launcher';
import { OscilloscopePanel } from './ui/oscilloscope';
import { openPropertiesPopup } from './ui/properties';
import { Sidebar } from './ui/sidebar';
import { SimBar } from './ui/simbar';

const appRoot = document.getElementById('app') as HTMLElement;

let activeCleanup: (() => void) | null = null;
let savedSettings: AppSettings = {
  standard: 'ANSI',
  language: 'tr',
  theme: 'dark',
  accent: '#38bdf8',
  showCurrentFlow: false,
};

function applyThemeAndAccent(s: AppSettings): void {
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--accent', s.accent);
  document.documentElement.style.setProperty('--accent-strong', s.accent);
}

function showLauncher(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  applyThemeAndAccent(savedSettings);
  renderLauncher(appRoot, async (moduleId) => {
    const project = await api.openModule(moduleId);
    showWorkspace(moduleId, project);
  });
}

function showWorkspace(moduleId: ModuleId, initialProject: Project): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  appRoot.innerHTML = `
    <div class="workspace-root">
      <header class="simbar" id="simbar"></header>
      <div class="workspace-body">
        <aside class="sidebar" id="sidebar"></aside>
        <div class="canvas-column">
          <section class="canvas-host" id="canvas-host">
            <button class="sidebar-expand-btn" id="btn-expand" title="Paneli Göster" hidden>»</button>
            <div class="short-circuit-banner" id="short-banner" hidden></div>
            <canvas id="circuit-canvas"></canvas>
          </section>
          <section class="scope-drawer" id="scope-drawer"></section>
        </div>
      </div>
    </div>
  `;

  const simbarEl = document.getElementById('simbar') as HTMLElement;
  const sidebarEl = document.getElementById('sidebar') as HTMLElement;
  const expandBtn = document.getElementById('btn-expand') as HTMLButtonElement;
  const shortBannerEl = document.getElementById('short-banner') as HTMLElement;
  const canvasEl = document.getElementById('circuit-canvas') as HTMLCanvasElement;
  const scopeEl = document.getElementById('scope-drawer') as HTMLElement;

  const viewport = new Viewport();
  viewport.loadState(initialProject.viewport);
  const state = new CanvasState(initialProject);
  savedSettings.standard = state.symbolStandard;
  state.settings = { ...savedSettings };
  applyThemeAndAccent(state.settings);

  const renderer = new CanvasRenderer(canvasEl, viewport, state);
  const scopePanel = new OscilloscopePanel(scopeEl, () => renderer.resizeNow());

  const size = renderer.getSize();
  if (viewport.offsetX === 0 && viewport.offsetY === 0) {
    viewport.reset(size.width, size.height);
    state.project.viewport = viewport.toState();
  }

  let simbar: SimBar;
  const applySnapshot = (snap: TickSnapshot) => {
    state.latestTick = snap;
    simbar.updateSnapshot(snap);
    scopePanel.update(state.project.components, snap);
    if (snap.shortCircuit && snap.shortCircuit.active) {
      shortBannerEl.textContent = `⚠ ${snap.shortCircuit.message}`;
      shortBannerEl.hidden = false;
    } else {
      shortBannerEl.hidden = true;
    }
  };

  const syncToBackend = () => {
    void api.syncProject(state.project).then(applySnapshot);
  };

  const interaction = new CanvasInteraction(canvasEl, viewport, state, {
    onChange: syncToBackend,
    onToolChange: () => simbar.setTool(state.tool),
    onComponentInput: (id, active) => {
      void api.setComponentInput(id, active).then(applySnapshot);
    },
    onResetDevice: (id) => {
      void api.resetDevice(id).then(applySnapshot);
    },
    onEditComponent: (comp, cx, cy) => {
      openPropertiesPopup(comp, cx, cy, state.symbolStandard, (updated) => {
        comp.label = updated.label;
        comp.props = updated.props;
        syncToBackend();
      });
    },
  });

  const sidebar = new Sidebar(sidebarEl, expandBtn, moduleId, state.settings, {
    onQuickAdd: (item) => {
      if (state.latestTick.status === 'running') return;
      const hostSize = renderer.getSize();
      const center = viewport.screenToWorld(hostSize.width / 2, hostSize.height / 2);
      const snapped = viewport.snapPoint(center.x, center.y);
      state.addComponent(item, snapped.x, snapped.y);
      syncToBackend();
    },
    onSettingsChange: (next) => {
      savedSettings = { ...next };
      state.settings = { ...next };
      state.symbolStandard = next.standard;
      state.project.meta.symbolStandard = next.standard;
      applyThemeAndAccent(next);
      simbar.setLanguage(next.language);
      simbar.updateSnapshot(state.latestTick);
      syncToBackend();
    },
    onCollapseChange: () => {
      requestAnimationFrame(() => renderer.resizeNow());
    },
  });

  simbar = new SimBar(simbarEl, moduleId, {
    onBackToLauncher: async () => {
      await api.setLauncherMode();
      showLauncher();
    },
    onToolSelect: (tool) => {
      state.tool = tool;
      state.wireStart = null;
      simbar.setTool(tool);
    },
    onStart: async () => applySnapshot(await api.simStart()),
    onPause: async () => applySnapshot(await api.simPause()),
    onStep: async () => applySnapshot(await api.simStep()),
    onReset: async () => applySnapshot(await api.simReset()),
    onSpeedChange: async (s) => applySnapshot(await api.simSetSpeed(s)),
    onRotate: () => {
      if (state.latestTick.status !== 'running' && state.rotateSelected()) syncToBackend();
    },
    onDelete: () => {
      if (state.latestTick.status !== 'running' && state.deleteSelected()) syncToBackend();
    },
    onSave: async () => {
      await api.saveProject(state.project);
    },
    onLoad: async () => {
      const loaded = await api.loadProject();
      if (!loaded) return;
      state.setProject(loaded);
      viewport.loadState(loaded.viewport);
      savedSettings.standard = state.symbolStandard;
      state.settings.standard = state.symbolStandard;
      sidebar.setSettings(state.settings);
      applySnapshot(await api.simGetSnapshot());
    },
  });

  simbar.setLanguage(state.settings.language);

  const unsubTick = api.onSimTick(applySnapshot);
  renderer.start();
  requestAnimationFrame(() => renderer.resizeNow());
  void api.simGetSnapshot().then(applySnapshot);

  activeCleanup = () => {
    unsubTick();
    interaction.destroy();
    renderer.destroy();
  };
}

showLauncher();
