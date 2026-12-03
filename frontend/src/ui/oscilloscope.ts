import type { Component, TickSnapshot } from '../types/circuit';

export class OscilloscopePanel {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private statusEl: HTMLElement;
  private bodyEl: HTMLElement;
  private resizerEl: HTMLElement;

  private open = false;
  private frozen = false;
  private msPerDiv = 20;
  private heightPx = 180;
  private onResize: () => void;

  constructor(root: HTMLElement, onResize: () => void) {
    this.root = root;
    this.onResize = onResize;

    this.root.innerHTML = `
      <div class="scope-resizer" id="scope-resizer" hidden></div>
      <div class="scope-header">
        <div class="simbar-group">
          <button class="btn" id="scope-toggle">▲ Osiloskop</button>
          <span class="scope-status" id="scope-status">0 Prob • Faz 3 Hazır</span>
        </div>
        <div class="simbar-group" id="scope-controls" hidden>
          <button class="btn" id="scope-zoom-in">+ Yakınlaştır</button>
          <button class="btn" id="scope-zoom-out">- Uzaklaştır</button>
          <button class="btn" id="scope-freeze">⏸ Durdur</button>
        </div>
      </div>
      <div class="scope-canvas-wrap" id="scope-body" hidden>
        <canvas id="scope-canvas"></canvas>
      </div>
    `;

    this.resizerEl = this.root.querySelector('#scope-resizer') as HTMLElement;
    this.statusEl = this.root.querySelector('#scope-status') as HTMLElement;
    this.bodyEl = this.root.querySelector('#scope-body') as HTMLElement;
    this.canvas = this.root.querySelector('#scope-canvas') as HTMLCanvasElement;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Oscilloscope 2D context unavailable');
    this.ctx = ctx;

    this.bindControls();
  }

  private bindControls(): void {
    const toggleBtn = this.root.querySelector('#scope-toggle') as HTMLButtonElement;
    const controlsEl = this.root.querySelector('#scope-controls') as HTMLElement;
    const freezeBtn = this.root.querySelector('#scope-freeze') as HTMLButtonElement;
    controlsEl.hidden = true;
    controlsEl.style.display = 'none';

    toggleBtn.addEventListener('click', () => {
      this.open = !this.open;
      this.bodyEl.hidden = !this.open;
      this.resizerEl.hidden = !this.open;
      controlsEl.hidden = !this.open;
      controlsEl.style.display = this.open ? 'flex' : 'none';
      this.bodyEl.style.height = this.open ? `${this.heightPx}px` : '0px';
      toggleBtn.textContent = this.open ? '▼ Osiloskop' : '▲ Osiloskop';
      requestAnimationFrame(() => {
        this.drawPlaceholder([]);
        this.onResize();
      });
    });

    this.root.querySelector('#scope-zoom-in')?.addEventListener('click', () => {
      this.msPerDiv = Math.max(2, Math.round(this.msPerDiv / 2));
      this.drawPlaceholder([]);
    });
    this.root.querySelector('#scope-zoom-out')?.addEventListener('click', () => {
      this.msPerDiv = Math.min(500, this.msPerDiv * 2);
      this.drawPlaceholder([]);
    });
    freezeBtn.addEventListener('click', () => {
      this.frozen = !this.frozen;
      freezeBtn.textContent = this.frozen ? '▶ Devam Et' : '⏸ Durdur';
    });

    let dragging = false;
    let startY = 0;
    let startH = 0;
    this.resizerEl.addEventListener('mousedown', (e) => {
      dragging = true;
      startY = e.clientY;
      startH = this.heightPx;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      this.heightPx = Math.min(380, Math.max(110, startH + (startY - e.clientY)));
      this.bodyEl.style.height = `${this.heightPx}px`;
      this.drawPlaceholder([]);
      this.onResize();
    });
    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  update(components: Component[], snap: TickSnapshot): void {
    const probes = components.filter((c) => c.type === 'scope_probe' || c.type === 'scope_gnd');
    this.statusEl.textContent = `${probes.length} Prob • ${this.msPerDiv}ms/div • T:${snap.tick}`;
    if (this.open && !this.frozen) {
      this.drawPlaceholder(probes);
    }
  }

  private drawPlaceholder(probes: Component[]): void {
    const rect = this.bodyEl.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ctx = this.ctx;
    ctx.fillStyle = '#070c17';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += 30) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px Consolas, monospace';
    const msg =
      probes.length > 0
        ? `Aktif Problar: ${probes.map((p) => p.label).join(', ')} (${this.msPerDiv} ms/div — Canlı dalga formu Faz 3 MNA ile aktif)`
        : `Osiloskop Hazır (${this.msPerDiv} ms/div) • Ölçüm için Ölçüm Elemanları'ndan Prob ekleyin`;
    ctx.fillText(msg, 12, 20);
  }
}
