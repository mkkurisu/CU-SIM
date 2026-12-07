import type { ContextTarget } from '../canvas/interaction';
import { buildComponentId } from '../canvas/id_utils';
import type { CanvasState } from '../canvas/state';
import type { Viewport } from '../canvas/viewport';
import type { Component, Point } from '../types/circuit';
import { openContextMenu } from '../ui/context_menu';
import type { OscilloscopePanel } from '../ui/oscilloscope';
import { openPropertiesPopup } from '../ui/properties';
import { openSliderAddPopup } from '../ui/slider_add_popup';
import { showToast } from '../ui/toast';

export interface WorkspaceMenuDeps {
  state: CanvasState;
  viewport: Viewport;
  scopePanel: OscilloscopePanel;
  commitAndSync: () => void;
  setComponentInput: (compId: string, active: boolean) => void;
}

export function openEditPopup(
  comp: Component,
  cx: number,
  cy: number,
  state: CanvasState,
  commitAndSync: () => void,
  removeOnCancel = false
): void {
  openPropertiesPopup(
    comp,
    cx,
    cy,
    state.symbolStandard,
    state.project.components,
    (updated) => {
      const labelChanged = updated.label !== comp.label;
      comp.label = updated.label;
      comp.props = updated.props;
      if (labelChanged && comp.type !== 'text_note') {
        const otherIds = new Set(state.project.components.filter((c) => c.id !== comp.id).map((c) => c.id));
        comp.id = buildComponentId(comp.type, comp.label, otherIds);
        comp.pins = comp.pins.map((p, idx) => ({ ...p, nodeId: `n_${comp.id}_${idx}` }));
        state.selectSingleComponent(comp.id);
      }
      commitAndSync();
    },
    removeOnCancel
      ? () => {
          state.project.components = state.project.components.filter((c) => c.id !== comp.id);
          state.clearSelection();
        }
      : undefined
  );
}

export function showWorkspaceContextMenu(
  deps: WorkspaceMenuDeps,
  target: ContextTarget,
  cx: number,
  cy: number,
  worldPos: Point
): void {
  const { state, viewport, scopePanel, commitAndSync, setComponentInput } = deps;
  openContextMenu(target, cx, cy, {
    hasClipboard: () => state.hasClipboard(),
    onEdit: () => {
      if (target.kind === 'component') openEditPopup(target.comp, cx, cy, state, commitAndSync);
    },
    onCopy: () => state.copySelected(),
    onRotate: () => {
      if (state.rotateSelected()) commitAndSync();
    },
    onFlipX: () => {
      if (state.flipSelected('x')) commitAndSync();
    },
    onFlipY: () => {
      if (state.flipSelected('y')) commitAndSync();
    },
    onDelete: () => {
      if (state.deleteSelected()) commitAndSync();
    },
    onAddSlider: () => {
      if (target.kind !== 'component') return;
      openSliderAddPopup(target.comp, cx, cy, commitAndSync);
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
        setComponentInput(target.comp.id, false);
      }
      commitAndSync();
    },
    onInfo: () => showToast('Çok Yakında (Faz 6)'),
    onPaste: () => {
      const pt = viewport.snapPoint(worldPos.x, worldPos.y);
      if (state.pasteClipboard(pt)) commitAndSync();
    },
    onAddText: () => {
      const pt = viewport.snapPoint(worldPos.x, worldPos.y);
      const comp = state.addTextNote(pt.x, pt.y);
      openEditPopup(comp, cx, cy, state, commitAndSync, true);
    },
  });
}
