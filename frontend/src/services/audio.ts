class AudioEngine {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private muted = false;
  private buzzerActive = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopImmediate();
    } else if (this.buzzerActive) {
      this.startTone();
    }
  }

  setBuzzerActive(active: boolean): void {
    this.buzzerActive = active;
    if (!active || this.muted) {
      this.stopImmediate();
      return;
    }
    this.startTone();
  }

  stopImmediate(): void {
    const osc = this.osc;
    const gain = this.gain;
    const ctx = this.ctx;
    this.osc = null;
    this.gain = null;
    if (!osc || !gain || !ctx) return;
    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.01);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore already disconnected nodes.
        }
      };
      osc.stop(now + 0.012);
    } catch {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }

  destroy(): void {
    this.buzzerActive = false;
    this.stopImmediate();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // Ignore close errors.
      }
    }
  }

  private ensureContext(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    }
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      return true;
    } catch {
      return false;
    }
  }

  private startTone(): void {
    if (this.osc) return;
    if (!this.ensureContext() || !this.ctx) return;

    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.015);
    gain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.connect(gain);
    osc.start(now);

    this.gain = gain;
    this.osc = osc;
  }
}

export const audioEngine = new AudioEngine();
