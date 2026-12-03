import './styles/main.css';
import { CanvasInteraction } from './canvas/interaction';
import { CanvasRenderer } from './canvas/renderer';
import { CanvasState } from './canvas/state';
import { Viewport } from './canvas/viewport';
import { api } from './services/api';
import type { ModuleId, Project } from './types/circuit';
import { renderLauncher } from './ui/launcher';
import { renderPalette } from './ui/palette';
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
          <canvas id="circuit-canvas"></canvas>
        </section>
      </div>
    </div>
  `;

  const simbarEl = document.getElementById('simbar') as HTMLElement;
  const paletteEl = document.getElementById('palette') as HTMLElement;
  const canvasEl = document.getElementById('circuit-canvas') as HTMLCanvasElement;

  const viewport = new Viewport();
  viewport.loadState(initialProject.viewport);
  const state = new CanvasState(initialProject);
  const renderer = new CanvasRenderer(canvasEl, viewport, state);

  // Center origin on initial workspace open if offset is 0,0
  const size = renderer.getSize();
  if (viewport.offsetX === 0 && viewport.offsetY === 0) {
    viewport.reset(size.width, size.height);
    state.project.viewport = viewport.toState();
  }

  const syncToBackend = () => {
    void api.syncProject(state.project);
  };

  const interaction = new CanvasInteraction(
    canvasEl,
    viewport,
    state,
    syncToBackend
  );

  const simbar = new SimBar(simbarEl, moduleId, {
    onBackToLauncher: async () => {
      await api.setLauncherMode();
      showLauncher();
    },
    onStart: async () => simbar.updateSnapshot(await api.simStart()),
    onPause: async () => simbar.updateSnapshot(await api.simPause()),
    onStep: async () => simbar.updateSnapshot(await api.simStep()),
    onReset: async () => simbar.updateSnapshot(await api.simReset()),
    onSpeedChange: async (s) => simbar.updateSnapshot(await api.simSetSpeed(s)),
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
      simbar.updateSnapshot(await api.simGetSnapshot());
    },
  });

  renderPalette(paletteEl, (item) => {
    const hostSize = renderer.getSize();
    const center = viewport.screenToWorld(hostSize.width / 2, hostSize.height / 2);
    const snapped = viewport.snapPoint(center.x, center.y);
    state.addComponent(item, snapped.x, snapped.y);
    syncToBackend();
  });

  const unsubTick = api.onSimTick((snap) => {
    state.latestTick = snap;
    simbar.updateSnapshot(snap);
  });

  renderer.start();
  void api.simGetSnapshot().then((s) => simbar.updateSnapshot(s));

  activeCleanup = () => {
    unsubTick();
    interaction.destroy();
    renderer.destroy();
  };
}

showLauncher();
