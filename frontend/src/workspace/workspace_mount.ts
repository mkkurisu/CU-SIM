import { CanvasInteraction, type ContextTarget } from '../canvas/interaction';
import { CanvasRenderer } from '../canvas/renderer';
import { api } from '../services/api';
import { audioEngine } from '../services/audio';
import type { AppSettings, Component, Point, TickSnapshot, ToolMode } from '../types/circuit';
import { closeContextMenu, openContextMenu } from '../ui/context_menu';
import { OscilloscopePanel } from '../ui/oscilloscope';
import { openPropertiesPopup } from '../ui/properties';
import { Sidebar } from '../ui/sidebar';
import { openSliderAddPopup } from '../ui/slider_add_popup';
import { removePinnedSlider } from '../ui/sliders';
import { showToast } from '../ui/toast';
import { HoverTooltip } from '../ui/tooltip';
import { VirtualPlantPanel } from '../ui/virtual_plant';
import type { TabSession } from './tab_session';

export interface WorkspaceMountHandle {
  applySnapshot: (snap: TickSnapshot) => void;
  applySettings: (next: AppSettings) => void;
  setTool: (tool: ToolMode) => void;
  captureExport: (format: 'png' | 'jpg' | 'svg') => { dataUrl: string; width: number; height: number };
  destroy: () => void;
}

export interface WorkspaceMountCallbacks {
  onDirtyChange: () => void;
  onToolChange: (tool: ToolMode) => void;
  onSnapshot: (snap: TickSnapshot, prevStatus: TickSnapshot['status']) => void;
}

export function mountCircuitWorkspace(
  stageEl: HTMLElement,
  session: TabSession,
  cb: WorkspaceMountCallbacks
): WorkspaceMountHandle {
  stageEl.innerHTML = `
    <div class="workspace-root">
      <div class="workspace-body">
        <aside class="sidebar" id="sidebar"></aside>
        <div class="canvas-column">
          <section class="canvas-host" id="canvas-host">
            <button class="sidebar-expand-btn" id="btn-expand" title="Paneli Göster" hidden>»</button>
            <button class="vp-open-btn" id="btn-vp-open" title="Sanal Tesis / Senaryo Paneli">🏭 Sanal Tesis</button>
            <div class="short-circuit-banner" id="short-banner" hidden></div>
            <canvas id="circuit-canvas"></canvas>
          </section>
          <section class="scope-drawer" id="scope-drawer"></section>
        </div>
        <aside class="virtual-plant-slot" id="virtual-plant-slot" hidden></aside>
      </div>
    </div>
  `;

  const sidebarEl = stageEl.querySelector('#sidebar') as HTMLElement;
  const expandBtn = stageEl.querySelector('#btn-expand') as HTMLButtonElement;
  const shortBannerEl = stageEl.querySelector('#short-banner') as HTMLElement;
  const canvasHostEl = stageEl.querySelector('#canvas-host') as HTMLElement;
  const canvasEl = stageEl.querySelector('#circuit-canvas') as HTMLCanvasElement;
  const scopeEl = stageEl.querySelector('#scope-drawer') as HTMLElement;
  const vpSlotEl = stageEl.querySelector('#virtual-plant-slot') as HTMLElement;
  const vpOpenBtn = stageEl.querySelector('#btn-vp-open') as HTMLButtonElement;

  const { state, viewport } = session;
  const renderer = new CanvasRenderer(canvasEl, viewport, state);
  const scopePanel = new OscilloscopePanel(scopeEl, () => renderer.resizeNow(), session.scopeSegments, session.scopeOpen, session.scopeHeightPx);
  const tooltip = new HoverTooltip(canvasHostEl, state);

  const size = renderer.getSize();
  if (viewport.offsetX === 0 && viewport.offsetY === 0) {
    viewport.reset(size.width, size.height);
    state.project.viewport = viewport.toState();
  }

  let sidebar: Sidebar;
  let virtualPlant: VirtualPlantPanel;

  const applySnapshot = (snap: TickSnapshot) => {
    const prevStatus = session.lastSnapshot.status;
    state.latestTick = snap;
    session.lastSnapshot = snap;
    cb.onSnapshot(snap, prevStatus);
    scopePanel.update(state.project.components, state.project.wires, snap);
    virtualPlant?.updateTick(snap);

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
    if (!state.isDirty) {
      state.isDirty = true;
      void api.setTabDirty(session.id, true);
      cb.onDirtyChange();
    }
  };

  const syncToBackend = (dirty = true) => {
    if (dirty) markDirty();
    sidebar?.refreshSliders();
    virtualPlant?.refreshComponentList();
    void api.syncProject(session.id, state.project).then(applySnapshot);
  };

  const openEditForComponent = (comp: Component, cx: number, cy: number) => {
    openPropertiesPopup(comp, cx, cy, state.symbolStandard, state.project.components, (updated) => {
      comp.label = updated.label;
      comp.props = updated.props;
      syncToBackend(true);
    });
  };

  const openTextEditor = (comp: Component, cx: number, cy: number) => {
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
  };

  const handleContextMenu = (target: ContextTarget, cx: number, cy: number, worldPos: Point) => {
    openContextMenu(target, cx, cy, {
      hasClipboard: () => Boolean(state.clipboard),
      isRunning: () => state.latestTick.status === 'running',
      onEdit: () => {
        if (target.kind === 'component') openEditForComponent(target.comp, cx, cy);
      },
      onCopy: () => state.copySelected(),
      onRotate: () => {
        if (state.rotateSelected()) syncToBackend(true);
      },
      onDelete: () => {
        if (state.deleteSelected()) syncToBackend(true);
      },
      onAddSlider: () => {
        if (target.kind !== 'component') return;
        openSliderAddPopup(target.comp, cx, cy, () => {
          syncToBackend(true);
        });
      },
      onWatchOscilloscope: () => {
        if (target.kind === 'component') {
          scopePanel.addWatchComponent(target.comp);
        } else if (target.kind === 'wire') {
          const idx = state.project.wires.findIndex((w) => w.id === target.wire.id) + 1;
          scopePanel.addWatchWire(target.wire, `Kablo #${idx}`);
        }
      },
      onSetLimitMode: (mode) => {
        if (target.kind !== 'component' || target.comp.type !== 'limit_switch') return;
        target.comp.props = { ...(target.comp.props || {}), actuationMode: mode };
        if (mode === 'momentary' && state.latestTick.componentStates?.[target.comp.id]) {
          void api.setComponentInput(session.id, target.comp.id, false).then(applySnapshot);
        }
        syncToBackend(true);
      },
      onInfo: () => showToast('Çok Yakında (Faz 6)'),
      onPaste: () => {
        const pt = viewport.snapPoint(worldPos.x, worldPos.y);
        if (state.pasteClipboard(pt)) syncToBackend(true);
      },
      onAddText: () => {
        const pt = viewport.snapPoint(worldPos.x, worldPos.y);
        const comp = state.addTextNote(pt.x, pt.y);
        openTextEditor(comp, cx, cy);
      },
    });
  };

  const interaction = new CanvasInteraction(canvasEl, viewport, state, {
    onChange: () => syncToBackend(true),
    onViewportChange: () => syncToBackend(false),
    onToolChange: () => cb.onToolChange(state.tool),
    onComponentInput: (id, active) => {
      void api.setComponentInput(session.id, id, active).then(applySnapshot);
    },
    onSwitchPosition: (id, pos) => {
      void api.setSwitchPosition(session.id, id, pos).then(applySnapshot);
    },
    onResetDevice: (id) => {
      void api.resetDevice(session.id, id).then(applySnapshot);
    },
    onContextMenu: handleContextMenu,
    onPlaceText: openTextEditor,
    onHoverMove: (cx, cy, wx, wy) => tooltip.handlePointerMove(cx, cy, wx, wy),
    onHoverClear: () => tooltip.hide(),
  });

  sidebar = new Sidebar(sidebarEl, expandBtn, session.moduleId, state.settings, {
    onQuickAdd: (item) => {
      if (state.latestTick.status === 'running') return;
      const hostSize = renderer.getSize();
      const center = viewport.screenToWorld(hostSize.width / 2, hostSize.height / 2);
      const snapped = viewport.snapPoint(center.x, center.y);
      state.addComponent(item, snapped.x, snapped.y);
      syncToBackend(true);
    },
    onCollapseChange: () => {
      requestAnimationFrame(() => renderer.resizeNow());
    },
    getComponents: () => state.project.components,
    onSliderChange: (compId, key, val) => {
      const comp = state.project.components.find((c) => c.id === compId);
      if (comp) {
        if (!comp.props) comp.props = {};
        comp.props[key] = val;
      }
      markDirty();
      void api.updateComponentProp(session.id, compId, key, val).then(applySnapshot);
    },
    onSliderRemove: (compId, key) => {
      const comp = state.project.components.find((c) => c.id === compId);
      if (comp) {
        removePinnedSlider(comp, key);
        syncToBackend(true);
      }
    },
  });

  virtualPlant = new VirtualPlantPanel(vpSlotEl, vpOpenBtn, {
    open: session.plantOpen, widthPx: session.plantWidthPx, scenario: session.plantScenario,
    pressEnabled: session.plantPressEnabled, useDrainPump: session.plantUseDrainPump, bindings: session.plantBindings,
  }, {
    getComponents: () => state.project.components,
    isLight: () => state.settings.theme === 'light',
    onConfigure: (cfg) => { void api.configureScenario(session.id, cfg).then(applySnapshot); },
    onAction: (act, val) => { void api.scenarioAction(session.id, act, val).then(applySnapshot); },
    onLayoutChange: () => renderer.resizeNow(),
  });

  renderer.start();
  requestAnimationFrame(() => renderer.resizeNow());

  return {
    applySnapshot,
    applySettings: (next) => {
      state.settings = { ...next };
      state.symbolStandard = next.standard;
      state.project.meta.symbolStandard = next.standard;
      sidebar.setSettings(next);
      void api.syncProject(session.id, state.project).then(applySnapshot);
    },
    setTool: (tool) => {
      state.tool = tool;
      state.wireStart = null;
    },
    captureExport: (fmt) => renderer.captureExportImage(fmt),
    destroy: () => {
      const st = scopePanel.getState();
      session.scopeOpen = st.open;
      session.scopeHeightPx = st.heightPx;
      session.scopeSegments = st.segments;
      const vp = virtualPlant.getState();
      session.plantOpen = vp.open;
      session.plantWidthPx = vp.widthPx;
      session.plantScenario = vp.scenario;
      session.plantPressEnabled = vp.pressEnabled;
      session.plantUseDrainPump = vp.useDrainPump;
      session.plantBindings = vp.bindings;
      closeContextMenu();
      audioEngine.stopImmediate();
      virtualPlant.destroy();
      scopePanel.destroy();
      tooltip.destroy();
      interaction.destroy();
      renderer.destroy();
    },
  };
}
