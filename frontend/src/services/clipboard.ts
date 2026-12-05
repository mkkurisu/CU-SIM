import type { Component, Wire } from '../types/circuit';

export interface GlobalClipboardPayload {
  sourceModule: string;
  components: Component[];
  wires: Wire[];
}

let globalClipboard: GlobalClipboardPayload | null = null;

export function setGlobalClipboard(sourceModule: string, components: Component[], wires: Wire[]): void {
  if (components.length === 0 && wires.length === 0) return;
  globalClipboard = {
    sourceModule,
    components: structuredClone(components),
    wires: structuredClone(wires),
  };
}

export function getGlobalClipboard(): GlobalClipboardPayload | null {
  return globalClipboard ? structuredClone(globalClipboard) : null;
}

export function hasGlobalClipboard(): boolean {
  return globalClipboard !== null && (globalClipboard.components.length > 0 || globalClipboard.wires.length > 0);
}
