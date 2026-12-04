import './styles/main.css';
import { CanvasInteraction } from './canvas/interaction';
import { CanvasRenderer } from './canvas/renderer';
import { CanvasState } from './canvas/state';
import { Viewport } from './canvas/viewport';
import { api } from './services/api';
import { audioEngine } from './services/audio';
import type { AppSettings, ModuleId, Project, TickSnapshot } from './types/circuit';
import { renderLauncher } from './ui/launcher';
import { OscilloscopePanel } from './ui/oscilloscope';
import { renderPlcPlaceholder } from './ui/plc_placeholder';
import { showConfirmDialog } from './ui/dialogs';
import { openPropertiesPopup } from './ui/properties';
import { Sidebar } from './ui/sidebar';
import { SimBar } from './ui/simbar';
import { togglePinnedSlider } from './ui/sliders';
import { HoverTooltip } from './ui/tooltip';

const appRoot = document.getElementById('app') as HTMLElement;

let activeCleanup: (() => void) | null = null;
let savedSettings: AppSettings = {
  standard: 'ANSI',
  language: 'tr',
  theme: 'dark',
  accent: '#38bdf8',
  showCurrentFlow: false,
  muted: false,
};

function applyThemeAndAccent(s: AppSettings): void {
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--accent', s.accent);
  document.documentElement.style.setProperty('--accent-strong', s.accent);
}

function showLauncher(): void {
  audioEngine.stopImmediate();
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

  if (moduleId === 'plc') {
    applyThemeAndAccent(savedSettings);
    renderPlcPlaceholder(appRoot, async () => {
      await api.setLauncherMode();
      showLauncher();
    });
    return;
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
  const canvasHostEl = document.getElementById('canvas-host') as HTMLElement;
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
  audioEngine.setMuted(state.settings.muted);
  audioEngine.setBuzzerActive(false);
  const tooltip = new HoverTooltip(canvasHostEl, state);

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
    const buzzOn =
      snap.status === 'running' &&
      state.project.components.some((c) => c.type === 'buzzer' && Boolean(snap.componentStates?.[c.id]));
    audioEngine.setBuzzerActive(buzzOn);
    tooltip.updateLive();
    if (snap.shortCircuit && snap.shortCircuit.active) {
      shortBannerEl.textContent = `⚠ ${snap.shortCircuit.message}`;
      shortBannerEl.hidden = false;
    } else {
      shortBannerEl.hidden = true;
    }
  };

  const markDirty = () => {
    if (!state.isDirty) { state.isDirty = true; void api.setDirty(true); }
  };

  let sidebar: Sidebar;
  const syncToBackend = (dirty = true) => {
    if (dirty) markDirty();
    sidebar?.refreshSliders();
    void api.syncProject(state.project).then(applySnapshot);
  };

  const interaction = new CanvasInteraction(canvasEl, viewport, state, {
    onChange: () => syncToBackend(true),
    onViewportChange: () => syncToBackend(false),
    onToolChange: () => simbar.setTool(state.tool),
    onComponentInput: (id, active) => { void api.setComponentInput(id, active).then(applySnapshot); },
    onSwitchPosition: (id, pos) => { void api.setSwitchPosition(id, pos).then(applySnapshot); },
    onResetDevice: (id) => { void api.resetDevice(id).then(applySnapshot); },
    onHoverMove: (cx, cy, wx, wy) => tooltip.handlePointerMove(cx, cy, wx, wy),
    onHoverClear: () => tooltip.hide(),
    onEditComponent: (comp, cx, cy) => {
      openPropertiesPopup(comp, cx, cy, state.symbolStandard, state.project.components, (updated) => {
        comp.label = updated.label;
        comp.props = updated.props;
        syncToBackend(true);
      }, undefined, () => { markDirty(); sidebar.refreshSliders(); });
    },
    onPlaceText: (comp, cx, cy) => {
      openPropertiesPopup(
        comp,
        cx,
        cy,
        state.symbolStandard,
        state.project.components,
        (updated) => {
          comp.label = updated.label;
          comp.props = updated.props;
          syncToBackend(true);
        },
        () => {
          state.project.components = state.project.components.filter((c) => c.id !== comp.id);
          state.clearSelection();
        }
      );
    },
  });

  sidebar = new Sidebar(sidebarEl, expandBtn, moduleId, state.settings, {
    onQuickAdd: (item) => {
      if (state.latestTick.status === 'running') return;
      const hostSize = renderer.getSize();
      const center = viewport.screenToWorld(hostSize.width / 2, hostSize.height / 2);
      const snapped = viewport.snapPoint(center.x, center.y);
      state.addComponent(item, snapped.x, snapped.y);
      syncToBackend(true);
    },
    onSettingsChange: (next) => {
      savedSettings = { ...next };
      state.settings = { ...next };
      state.symbolStandard = next.standard;
      state.project.meta.symbolStandard = next.standard;
      applyThemeAndAccent(next);
      audioEngine.setMuted(next.muted);
      simbar.setLanguage(next.language);
      simbar.updateSnapshot(state.latestTick);
      syncToBackend(false);
    },
    onCollapseChange: () => { requestAnimationFrame(() => renderer.resizeNow()); },
    getComponents: () => state.project.components,
    onSliderChange: (compId, key, val) => {
      const comp = state.project.components.find((c) => c.id === compId);
      if (comp) { if (!comp.props) comp.props = {}; comp.props[key] = val; }
      markDirty();
      void api.updateComponentProp(compId, key, val).then(applySnapshot);
    },
    onSliderRemove: (compId, key) => {
      const comp = state.project.components.find((c) => c.id === compId);
      if (comp) { togglePinnedSlider(comp, key); syncToBackend(true); }
    },
  });

  simbar = new SimBar(simbarEl, moduleId, {
    onBackToLauncher: async () => {
      if (state.isDirty) {
        const confirmed = await showConfirmDialog(
          'Kaydedilmemiş Değişiklikler',
          'Kaydedilmemiş değişiklikleriniz var, çıkmak istediğinize emin misiniz?'
        );
        if (!confirmed) return;
      }
      audioEngine.stopImmediate();
      state.isDirty = false;
      await api.setDirty(false);
      await api.setLauncherMode();
      showLauncher();
    },
    onToolSelect: (tool) => {
      state.tool = tool;
      state.wireStart = null;
      simbar.setTool(tool);
    },
    onStart: async () => {
      state.clearSelection();
      state.wireStart = null;
      state.marqueeRect = null;
      applySnapshot(await api.simStart());
    },
    onPause: async () => { audioEngine.stopImmediate(); applySnapshot(await api.simPause()); },
    onStep: async () => applySnapshot(await api.simStep()),
    onReset: async () => { audioEngine.stopImmediate(); applySnapshot(await api.simReset()); },
    onSpeedChange: async (s) => applySnapshot(await api.simSetSpeed(s)),
    onRotate: () => {
      if (state.latestTick.status !== 'running' && state.rotateSelected()) syncToBackend(true);
    },
    onDelete: () => {
      if (state.latestTick.status !== 'running' && state.deleteSelected()) syncToBackend(true);
    },
    onSave: async () => {
      const savedPath = await api.saveProject(state.project);
      if (savedPath) {
        state.isDirty = false;
        await api.setDirty(false);
      }
    },
    onLoad: async () => {
      const loaded = await api.loadProject();
      if (!loaded) return;
      state.setProject(loaded);
      await api.setDirty(false);
      viewport.loadState(loaded.viewport);
      savedSettings.standard = state.symbolStandard;
      state.settings.standard = state.symbolStandard;
      sidebar.setSettings(state.settings);
      sidebar.refreshSliders();
      applySnapshot(await api.simGetSnapshot());
    },
    onExport: async (format) => {
      const captureFmt = format === 'png' ? 'png' : 'jpg';
      const shot = renderer.captureExportImage(captureFmt);
      await api.exportCanvas(format, shot.dataUrl, shot.width, shot.height);
    },
  });

  simbar.setLanguage(state.settings.language);

  const unsubTick = api.onSimTick(applySnapshot);
  renderer.start();
  requestAnimationFrame(() => renderer.resizeNow());
  void api.simGetSnapshot().then(applySnapshot);

  activeCleanup = () => {
    unsubTick();
    audioEngine.stopImmediate();
    tooltip.destroy();
    simbar.destroy();
    interaction.destroy();
    renderer.destroy();
  };
}

showLauncher();
