import type { Component } from '../types/circuit';
import type { CanvasState } from './state';

const MOMENTARY_BUTTONS = new Set(['push_button', 'push_button_nc', 'jog_4pin', 'jog_3pin']);
const RESETTABLE_DEVICES = new Set(['fuse', 'fuse_3ph', 'thermal_relay']);

export interface RunningClickCallbacks {
  onComponentInput: (id: string, active: boolean) => void;
  onSwitchPosition: (id: string, pos: number) => void;
  onResetDevice: (id: string) => void;
}

export function beginRunningInteraction(
  comp: Component,
  state: CanvasState,
  cb: RunningClickCallbacks
): Component | null {
  if (MOMENTARY_BUTTONS.has(comp.type) || (comp.type === 'limit_switch' && comp.props?.actuationMode !== 'latching')) {
    state.pressedComponentId = comp.id;
    cb.onComponentInput(comp.id, true);
    return null;
  }
  if (comp.type === 'emergency_stop' || comp.type === 'limit_switch' || comp.type === 'cam_switch' || comp.type === 'switch_spst' || RESETTABLE_DEVICES.has(comp.type)) {
    return comp;
  }
  return null;
}

export function finishRunningClick(
  comp: Component,
  state: CanvasState,
  cb: RunningClickCallbacks
): void {
  if (comp.type === 'limit_switch' || comp.type === 'emergency_stop') {
    cb.onComponentInput(comp.id, !state.latestTick.componentStates?.[comp.id]);
  } else if (comp.type === 'switch_spst') {
    const base = Boolean(comp.props?.closed);
    const cur = state.latestTick.componentStates?.[comp.id] ?? base;
    cb.onComponentInput(comp.id, cur === base);
  } else if (comp.type === 'cam_switch') {
    const mode = String(comp.props?.mode || '0-1');
    const pos = state.latestTick.switchPositions?.[comp.id] ?? 0;
    cb.onSwitchPosition(comp.id, mode === '1-0-2' ? (pos + 1) % 3 : pos === 1 ? 0 : 1);
  } else if (RESETTABLE_DEVICES.has(comp.type)) {
    cb.onResetDevice(comp.id);
  }
}
