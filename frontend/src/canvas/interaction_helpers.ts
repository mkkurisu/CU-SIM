import type { Component, Point } from '../types/circuit';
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

export interface KeyHandlerDeps {
  state: CanvasState;
  resetViewport: () => void;
  onChange: () => void;
  onToolChange: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  snapMouse: () => { x: number; y: number };
}

export function handleCanvasKeyDown(e: KeyboardEvent, d: KeyHandlerDeps): boolean {
  if (e.key === '0') {
    d.resetViewport();
    return true;
  }
  const lower = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && lower === 'z' && !e.shiftKey) { e.preventDefault(); d.onUndo?.(); return true; }
  if (ctrl && (lower === 'y' || (lower === 'z' && e.shiftKey))) { e.preventDefault(); d.onRedo?.(); return true; }
  if (ctrl && lower === 'c') { d.state.copySelected(); return true; }
  if (ctrl && lower === 'v') {
    if (d.state.pasteClipboard(d.snapMouse())) d.onChange();
    return true;
  }
  if (lower === 'w' || lower === 't' || e.key === 'Escape') {
    const next = lower === 'w' ? 'wire' : lower === 't' ? 'text' : 'select';
    d.state.tool = next !== 'select' && d.state.tool === next ? 'select' : next;
    d.state.wireStart = null;
    d.onToolChange();
    return true;
  }
  if (lower === 'r') {
    if (d.state.rotateSelected()) d.onChange();
    return true;
  }
  if (lower === 'x' || lower === 'y') {
    if (d.state.flipSelected(lower)) d.onChange();
    return true;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (d.state.deleteSelected()) d.onChange();
    return true;
  }
  return false;
}

export function captureBulkOrigins(
  state: CanvasState,
  compOut: Map<string, Point>,
  wireOut: Map<string, { x1: number; y1: number; x2: number; y2: number }>
): void {
  compOut.clear();
  wireOut.clear();
  for (const c of state.project.components) {
    if (state.selectedComponentIds.has(c.id)) compOut.set(c.id, { x: c.x, y: c.y });
  }
  for (const w of state.project.wires) {
    if (state.selectedWireIds.has(w.id)) wireOut.set(w.id, { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
  }
}

export function applyBulkOrigins(
  state: CanvasState,
  compOut: Map<string, Point>,
  wireOut: Map<string, { x1: number; y1: number; x2: number; y2: number }>,
  dx: number,
  dy: number
): void {
  for (const c of state.project.components) {
    const o = compOut.get(c.id);
    if (o) { c.x = o.x + dx; c.y = o.y + dy; }
  }
  for (const w of state.project.wires) {
    const o = wireOut.get(w.id);
    if (o) { w.x1 = o.x1 + dx; w.y1 = o.y1 + dy; w.x2 = o.x2 + dx; w.y2 = o.y2 + dy; }
  }
}
