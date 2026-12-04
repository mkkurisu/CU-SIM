export class AudioEngine {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private muted = false;
  private buzzerActive = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncOutput();
  }

  setBuzzerActive(active: boolean): void {
    if (this.buzzerActive === active) return;
    this.buzzerActive = active;
    this.syncOutput();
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

  private syncOutput(): void {
    const shouldPlay = this.buzzerActive && !this.muted;
    if (!shouldPlay) {
      if (this.gain && this.ctx) {
        this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
      return;
    }
    if (!this.ensureContext() || !this.ctx) return;

    if (!this.osc || !this.gain) {
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(this.ctx.destination);

      this.osc = this.ctx.createOscillator();
      this.osc.type = 'triangle';
      this.osc.frequency.value = 880;
      this.osc.connect(this.gain);
      this.osc.start();

      // Gentle 4 Hz pulse modulation so the warning tone is noticeable without being harsh.
      this.lfo = this.ctx.createOscillator();
      this.lfoGain = this.ctx.createGain();
      this.lfo.frequency.value = 4;
      this.lfoGain.gain.value = 0.015;
      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.gain.gain);
      this.lfo.start();
    }
    this.gain.gain.setTargetAtTime(0.045, this.ctx.currentTime, 0.02);
  }

  destroy(): void {
    this.buzzerActive = false;
    try {
      this.osc?.stop();
      this.lfo?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors on closed contexts.
    }
    this.osc = null;
    this.lfo = null;
    this.lfoGain = null;
    this.gain = null;
    this.ctx = null;
  }
}
