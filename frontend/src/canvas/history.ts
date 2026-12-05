import type { Component, Wire } from '../types/circuit';

export interface HistorySnapshot {
  components: Component[];
  wires: Wire[];
}

const MAX_HISTORY_STEPS = 40;

export class CanvasHistory {
  private entries: HistorySnapshot[] = [];
  private cursor = -1;
  private lastSig = '';

  init(components: Component[], wires: Wire[]): void {
    const snap = cloneSnapshot(components, wires);
    this.entries = [snap];
    this.cursor = 0;
    this.lastSig = sigOf(snap);
  }

  push(components: Component[], wires: Wire[]): void {
    const snap = cloneSnapshot(components, wires);
    const sig = sigOf(snap);
    if (sig === this.lastSig) return;
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }
    this.entries.push(snap);
    if (this.entries.length > MAX_HISTORY_STEPS + 1) {
      this.entries.shift();
    }
    this.cursor = this.entries.length - 1;
    this.lastSig = sig;
  }

  canUndo(): boolean {
    return this.cursor > 0;
  }

  canRedo(): boolean {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1;
  }

  undo(): HistorySnapshot | null {
    if (!this.canUndo()) return null;
    this.cursor--;
    const snap = this.entries[this.cursor];
    this.lastSig = sigOf(snap);
    return cloneSnapshot(snap.components, snap.wires);
  }

  redo(): HistorySnapshot | null {
    if (!this.canRedo()) return null;
    this.cursor++;
    const snap = this.entries[this.cursor];
    this.lastSig = sigOf(snap);
    return cloneSnapshot(snap.components, snap.wires);
  }
}

function cloneSnapshot(components: Component[], wires: Wire[]): HistorySnapshot {
  return {
    components: structuredClone(components),
    wires: structuredClone(wires),
  };
}

function sigOf(snap: HistorySnapshot): string {
  return JSON.stringify(snap);
}
