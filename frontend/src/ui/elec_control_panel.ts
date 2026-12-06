import '../styles/electronics_ux.css';

const MIN_LOG = Math.log10(0.0005);
const MAX_LOG = Math.log10(0.1);

export interface ElecControlCallbacks {
  onSpeedChange: (speed: number) => void;
  onFlowScaleChange: (scale: number) => void;
  onLayoutChange: () => void;
}

export class ElecControlPanel {
  private open: boolean;
  private speed: number;
  private flowScale: number;
  private ac = new AbortController();

  constructor(
    private slotEl: HTMLElement,
    private reopenBtn: HTMLButtonElement,
    initial: { open: boolean; speed: number; flowScale: number },
    private cb: ElecControlCallbacks
  ) {
    this.open = initial.open;
    this.speed = initial.speed || 0.01;
    this.flowScale = initial.flowScale || 1.0;

    this.slotEl.className = 'elec-ctrl-slot';
    this.reopenBtn.textContent = '⚡ Kontrol';
    this.reopenBtn.setAttribute('data-tooltip', 'Simülasyon Kontrol Panelini Aç');
    this.render();
    this.bindReopen();
    this.setOpen(this.open, false);
  }

  destroy(): void {
    this.ac.abort();
    this.slotEl.innerHTML = '';
  }

  getState(): { open: boolean; flowScale: number } {
    return { open: this.open, flowScale: this.flowScale };
  }

  updateSpeed(speed: number): void {
    if (!Number.isFinite(speed) || speed <= 0) return;
    this.speed = speed;
    this.syncSpeedUi();
  }

  private setOpen(next: boolean, notify = true): void {
    this.open = next;
    this.slotEl.hidden = !next;
    this.reopenBtn.hidden = next;
    if (notify) requestAnimationFrame(() => this.cb.onLayoutChange());
  }

  private bindReopen(): void {
    this.reopenBtn.addEventListener('click', () => this.setOpen(true), { signal: this.ac.signal });
  }

  private render(): void {
    this.slotEl.innerHTML = `
      <div class="elec-ctrl-head">
        <span class="elec-ctrl-title">⚡ Simülasyon Kontrol</span>
        <button type="button" class="btn" id="ec-close" data-tooltip="Kontrol Panelini Gizle" style="padding:2px 7px">»</button>
      </div>
      <div class="elec-ctrl-group" data-tooltip="Elektronik zaman ölçeği — Fare tekerleği ile ayarla (Shift: İnce adım)">
        <div class="elec-ctrl-label">
          <span>Simülasyon Hızı</span>
          <span class="elec-ctrl-val" id="ec-spd-val">${formatElecSpeed(this.speed)}</span>
        </div>
        <input type="range" class="elec-ctrl-range" id="ec-spd-range" min="0" max="100" step="1" data-wheel-step="5" data-wheel-fine="1" value="${speedToSlider(this.speed)}" />
        <div class="elec-ctrl-presets">
          <button type="button" class="elec-preset-btn" data-ec-spd="0.0005" data-tooltip="Çok yavaş inceleme (0.5 ms/s)">0.5 ms/s</button>
          <button type="button" class="elec-preset-btn" data-ec-spd="0.01" data-tooltip="Varsayılan elektronik hız (10 ms/s)">10 ms/s</button>
          <button type="button" class="elec-preset-btn" data-ec-spd="0.05" data-tooltip="Hızlı zaman akışı (50 ms/s)">50 ms/s</button>
          <button type="button" class="elec-preset-btn" data-ec-spd="1" data-tooltip="Gerçek zamanlı (1x)">1x Gerçek</button>
        </div>
      </div>
      <div class="elec-ctrl-group" data-tooltip="Akım noktalarının görsel hızı — Fare tekerleği ile ayarla (Shift: İnce)">
        <div class="elec-ctrl-label">
          <span>Akım Noktası Hızı</span>
          <span class="elec-ctrl-val" id="ec-flow-val">${this.flowScale.toFixed(2)}×</span>
        </div>
        <input type="range" class="elec-ctrl-range" id="ec-flow-range" min="0.1" max="4.0" step="0.05" data-wheel-step="0.2" data-wheel-fine="0.05" value="${this.flowScale}" />
        <div class="elec-ctrl-presets">
          <button type="button" class="elec-preset-btn" data-ec-flow="0.5" data-tooltip="Akım noktalarını yarı hızda göster">0.5× Yavaş</button>
          <button type="button" class="elec-preset-btn" data-ec-flow="1" data-tooltip="Normal akım animasyon hızı">1× Normal</button>
        </div>
        <div class="elec-ctrl-note">Yalnızca görsel akım noktalarının hızını ölçekler; simülasyon fiziğini değiştirmez.</div>
      </div>
    `;

    const sig = { signal: this.ac.signal };
    this.slotEl.querySelector('#ec-close')?.addEventListener('click', () => this.setOpen(false), sig);

    const spdRange = this.slotEl.querySelector('#ec-spd-range') as HTMLInputElement | null;
    spdRange?.addEventListener('input', () => {
      this.speed = sliderToSpeed(parseFloat(spdRange.value));
      this.syncSpeedUi();
      this.cb.onSpeedChange(this.speed);
    }, sig);

    this.slotEl.querySelectorAll<HTMLButtonElement>('[data-ec-spd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.speed = parseFloat(btn.dataset.ecSpd || '0.01');
        this.syncSpeedUi();
        this.cb.onSpeedChange(this.speed);
      }, sig);
    });

    const flowRange = this.slotEl.querySelector('#ec-flow-range') as HTMLInputElement | null;
    flowRange?.addEventListener('input', () => {
      this.flowScale = parseFloat(flowRange.value);
      this.syncFlowUi();
      this.cb.onFlowScaleChange(this.flowScale);
    }, sig);

    this.slotEl.querySelectorAll<HTMLButtonElement>('[data-ec-flow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.flowScale = parseFloat(btn.dataset.ecFlow || '1');
        this.syncFlowUi();
        this.cb.onFlowScaleChange(this.flowScale);
      }, sig);
    });

    this.syncSpeedUi();
    this.syncFlowUi();
  }

  private syncSpeedUi(): void {
    const valEl = this.slotEl.querySelector('#ec-spd-val');
    const rangeEl = this.slotEl.querySelector('#ec-spd-range') as HTMLInputElement | null;
    if (valEl) valEl.textContent = formatElecSpeed(this.speed);
    if (rangeEl) rangeEl.value = String(speedToSlider(this.speed));
    this.slotEl.querySelectorAll<HTMLButtonElement>('[data-ec-spd]').forEach((btn) => {
      const target = parseFloat(btn.dataset.ecSpd || '0');
      btn.classList.toggle('active', Math.abs(target - this.speed) <= Math.max(1e-5, target * 0.05));
    });
  }

  private syncFlowUi(): void {
    const valEl = this.slotEl.querySelector('#ec-flow-val');
    const rangeEl = this.slotEl.querySelector('#ec-flow-range') as HTMLInputElement | null;
    if (valEl) valEl.textContent = `${this.flowScale.toFixed(2)}×`;
    if (rangeEl) rangeEl.value = String(this.flowScale);
    this.slotEl.querySelectorAll<HTMLButtonElement>('[data-ec-flow]').forEach((btn) => {
      const target = parseFloat(btn.dataset.ecFlow || '1');
      btn.classList.toggle('active', Math.abs(target - this.flowScale) < 0.03);
    });
  }
}

function speedToSlider(speed: number): number {
  const clamped = Math.min(0.1, Math.max(0.0005, speed));
  return Math.round(((Math.log10(clamped) - MIN_LOG) / (MAX_LOG - MIN_LOG)) * 100);
}

function sliderToSpeed(pos: number): number {
  const t = Math.min(1, Math.max(0, pos / 100));
  const raw = Math.pow(10, MIN_LOG + t * (MAX_LOG - MIN_LOG));
  return +raw.toPrecision(3);
}

function formatElecSpeed(speed: number): string {
  if (speed >= 0.99) return '1x Gerçek';
  const ms = speed * 1000;
  return ms < 10 ? `${ms.toFixed(1)} ms/s` : `${Math.round(ms)} ms/s`;
}
