export type SliderPropSendFn = (compId: string, key: string, value: number) => Promise<void>;

interface PendingPropUpdate {
  compId: string;
  key: string;
  value: number;
}

/**
 * Coalesces rapid live-slider IPC updates to a fixed trailing window while
 * serializing in-flight requests so fast wheel/drag gestures cannot pile up.
 */
export class SliderPropDispatcher {
  private pending = new Map<string, PendingPropUpdate>();
  private timer: number | null = null;
  private inFlight = false;
  private destroyed = false;

  constructor(private readonly send: SliderPropSendFn, private readonly intervalMs = 40) {}

  schedule(compId: string, key: string, value: number): void {
    if (this.destroyed || !Number.isFinite(value)) return;
    this.pending.set(`${compId}:${key}`, { compId, key, value });
    if (!this.inFlight && this.timer === null) {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, this.intervalMs);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending.clear();
  }

  private async flush(): Promise<void> {
    if (this.destroyed || this.inFlight || this.pending.size === 0) return;
    const batch = Array.from(this.pending.values());
    this.pending.clear();
    this.inFlight = true;
    try {
      for (const item of batch) {
        if (this.destroyed) break;
        await this.send(item.compId, item.key, item.value);
      }
    } catch {
      // Errors during shutdown/tab close are ignored safely.
    } finally {
      this.inFlight = false;
      if (!this.destroyed && this.pending.size > 0 && this.timer === null) {
        this.timer = window.setTimeout(() => {
          this.timer = null;
          void this.flush();
        }, this.intervalMs);
      }
    }
  }
}
