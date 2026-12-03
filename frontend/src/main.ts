import './styles/main.css';
import { CanvasInteraction } from './canvas/interaction';
import { CanvasRenderer } from './canvas/renderer';
import { CanvasState } from './canvas/state';
import { Viewport } from './canvas/viewport';
import { api } from './services/api';
import type { ModuleId, Project, TickSnapshot } from './types/circuit';
import { renderLauncher } from './ui/launcher';
import { renderPalette } from './ui/palette';
import { openPropertiesPopup } from './ui/properties';
import { SimBar } from './ui/simbar';

const appRoot = document.getElementById('app') as HTMLElement;

let activeCleanup: (() => void) | null = null;

function showLauncher(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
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
        <aside class="palette" id="palette"></aside>
        <section class="canvas-host" id="canvas-host">
          <div class="short-circuit-banner" id="short-banner" hidden></div>
          <canvas id="circuit-canvas"></canvas>
        </section>
      </div>
    </div>
  `;

  const simbarEl = document.getElementById('simbar') as HTMLElement;
  const paletteEl = document.getElementById('palette') as HTMLElement;
  const shortBannerEl = document.getElementById('short-banner') as HTMLElement;
  const canvasEl = document.getElementById('circuit-canvas') as HTMLCanvasElement;

  const viewport = new Viewport();
  viewport.loadState(initialProject.viewport);
  const state = new CanvasState(initialProject);
  const renderer = new CanvasRenderer(canvasEl, viewport, state);

  const size = renderer.getSize();
  if (viewport.offsetX === 0 && viewport.offsetY === 0) {
    viewport.reset(size.width, size.height);
    state.project.viewport = viewport.toState();
  }

  let simbar: SimBar;
  const applySnapshot = (snap: TickSnapshot) => {
    state.latestTick = snap;
    simbar.updateSnapshot(snap);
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
    onEditComponent: (comp, cx, cy) => {
      openPropertiesPopup(comp, cx, cy, (updated) => {
        comp.label = updated.label;
        comp.props = updated.props;
        syncToBackend();
      });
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
    onStandardChange: (std) => {
      state.symbolStandard = std;
      state.project.meta.symbolStandard = std;
      syncToBackend();
    },
    onStart: async () => applySnapshot(await api.simStart()),
    onPause: async () => applySnapshot(await api.simPause()),
    onStep: async () => applySnapshot(await api.simStep()),
    onReset: async () => applySnapshot(await api.simReset()),
    onSpeedChange: async (s) => applySnapshot(await api.simSetSpeed(s)),
    onRotate: () => {
      if (state.rotateSelected()) syncToBackend();
    },
    onDelete: () => {
      if (state.deleteSelected()) syncToBackend();
    },
    onSave: async () => {
      await api.saveProject(state.project);
    },
    onLoad: async () => {
      const loaded = await api.loadProject();
      if (!loaded) return;
      state.setProject(loaded);
      viewport.loadState(loaded.viewport);
      simbar.setStandard(state.symbolStandard);
      applySnapshot(await api.simGetSnapshot());
    },
  });

  simbar.setStandard(state.symbolStandard);

  renderPalette(paletteEl, (item) => {
    const hostSize = renderer.getSize();
    const center = viewport.screenToWorld(hostSize.width / 2, hostSize.height / 2);
    const snapped = viewport.snapPoint(center.x, center.y);
    state.addComponent(item, snapped.x, snapped.y);
    syncToBackend();
  });

  const unsubTick = api.onSimTick(applySnapshot);
  renderer.start();
  void api.simGetSnapshot().then(applySnapshot);

  activeCleanup = () => {
    unsubTick();
    interaction.destroy();
    renderer.destroy();
  };
}

showLauncher();
