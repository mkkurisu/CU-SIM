import type { CanvasRenderer } from '../canvas/renderer';
import { api } from '../services/api';
import type { TickSnapshot } from '../types/circuit';
import { ElecControlPanel } from '../ui/elec_control_panel';
import { ElecLiveHud } from '../ui/elec_hud';
import { VirtualPlantPanel } from '../ui/virtual_plant';
import type { TabSession } from './tab_session';

export interface RightPanelsHandle {
  updateSnapshot: (snap: TickSnapshot) => void;
  refreshComponents: () => void;
  onHoverMove: (wx: number, wy: number) => void;
  onHoverClear: () => void;
  destroy: () => void;
}

export function mountRightPanels(
  session: TabSession,
  canvasHostEl: HTMLElement,
  vpSlotEl: HTMLElement,
  vpOpenBtn: HTMLButtonElement,
  renderer: CanvasRenderer,
  applySnapshot: (snap: TickSnapshot) => void
): RightPanelsHandle {
  const { state } = session;
  const supportsVirtualPlant =
    session.moduleId === 'electromechanical' || session.moduleId === 'plc' || session.moduleId === 'hybrid';
  const isElectronics = session.moduleId === 'electronics';

  let virtualPlant: VirtualPlantPanel | null = null;
  let elecCtrl: ElecControlPanel | null = null;
  let elecHud: ElecLiveHud | null = null;

  if (supportsVirtualPlant) {
    virtualPlant = new VirtualPlantPanel(
      vpSlotEl,
      vpOpenBtn,
      {
        open: session.plantOpen,
        widthPx: session.plantWidthPx,
        scenario: session.plantScenario,
        pressEnabled: session.plantPressEnabled,
        useDrainPump: session.plantUseDrainPump,
        bindings: session.plantBindings,
      },
      {
        getComponents: () => state.project.components,
        isLight: () => state.settings.theme === 'light',
        onConfigure: (cfg) => { void api.configureScenario(session.id, cfg).then(applySnapshot); },
        onAction: (act, val) => { void api.scenarioAction(session.id, act, val).then(applySnapshot); },
        onLayoutChange: () => renderer.resizeNow(),
      }
    );
  } else if (isElectronics) {
    state.currentFlowScale = session.currentFlowScale || 1.0;
    elecHud = new ElecLiveHud(canvasHostEl, state);
    elecCtrl = new ElecControlPanel(
      vpSlotEl,
      vpOpenBtn,
      {
        open: session.elecCtrlOpen,
        speed: session.lastSnapshot.speed || 0.01,
        flowScale: session.currentFlowScale || 1.0,
      },
      {
        onSpeedChange: (spd) => { void api.simSetSpeed(session.id, spd).then(applySnapshot); },
        onFlowScaleChange: (scale) => {
          state.currentFlowScale = scale;
          session.currentFlowScale = scale;
        },
        onLayoutChange: () => renderer.resizeNow(),
      }
    );
  } else {
    vpOpenBtn.hidden = true;
    vpSlotEl.hidden = true;
  }

  return {
    updateSnapshot: (snap) => {
      virtualPlant?.updateTick(snap);
      elecHud?.updateLive();
      elecCtrl?.updateSpeed(snap.speed);
    },
    refreshComponents: () => {
      virtualPlant?.refreshComponentList();
    },
    onHoverMove: (wx, wy) => elecHud?.handlePointerMove(wx, wy),
    onHoverClear: () => elecHud?.hide(),
    destroy: () => {
      if (virtualPlant) {
        const vp = virtualPlant.getState();
        session.plantOpen = vp.open;
        session.plantWidthPx = vp.widthPx;
        session.plantScenario = vp.scenario;
        session.plantPressEnabled = vp.pressEnabled;
        session.plantUseDrainPump = vp.useDrainPump;
        session.plantBindings = vp.bindings;
        virtualPlant.destroy();
      }
      if (elecCtrl) {
        const ec = elecCtrl.getState();
        session.elecCtrlOpen = ec.open;
        session.currentFlowScale = ec.flowScale;
        elecCtrl.destroy();
      }
      elecHud?.destroy();
    },
  };
}
