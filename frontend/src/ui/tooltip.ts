export { HoverTooltip } from './canvas_tooltip';

const DWELL_MS = 130;

class TooltipManager {
  private el: HTMLDivElement | null = null;
  private initialized = false;
  private timer: number | null = null;
  private currentTarget: HTMLElement | null = null;
  private manualActive = false;

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    const box = document.createElement('div');
    box.className = 'app-tooltip';
    box.setAttribute('role', 'tooltip');
    box.hidden = true;
    document.body.appendChild(box);
    this.el = box;

    document.addEventListener('mouseover', (e) => this.onMouseOver(e));
    document.addEventListener('mouseout', (e) => this.onMouseOut(e));
    document.addEventListener('mousedown', () => this.hideAll(), true);
    document.addEventListener('wheel', () => this.hideAll(), { capture: true, passive: true });
    document.addEventListener('keydown', () => this.hideAll(), true);
    document.addEventListener('dragstart', () => this.hideAll(), true);
    document.addEventListener('scroll', () => this.hideAll(), { capture: true, passive: true });
  }

  showManual(anchorX: number, anchorY: number, text: string, prefer: 'above' | 'below' = 'above'): void {
    if (!this.el) this.init();
    if (!this.el || !text.trim()) return;
    this.clearTimer();
    this.currentTarget = null;
    this.manualActive = true;
    this.el.textContent = text;
    this.el.hidden = false;
    const w = this.el.offsetWidth || 160;
    const h = this.el.offsetHeight || 28;
    const x = Math.min(window.innerWidth - w - 8, Math.max(8, anchorX - w / 2));
    let y = prefer === 'above' ? anchorY - h - 8 : anchorY + 10;
    if (y < 8) y = anchorY + 10;
    if (y + h > window.innerHeight - 8) y = Math.max(8, anchorY - h - 8);
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }

  hideManual(): void {
    if (!this.manualActive) return;
    this.manualActive = false;
    if (this.el && !this.currentTarget) this.el.hidden = true;
  }

  hideAll(): void {
    this.clearTimer();
    this.currentTarget = null;
    this.manualActive = false;
    if (this.el) this.el.hidden = true;
  }

  private onMouseOver(e: MouseEvent): void {
    const raw = e.target as HTMLElement | null;
    const target = raw?.closest?.('[data-tooltip], [title]') as HTMLElement | null;
    if (!target) {
      if (this.currentTarget) this.hideDomTooltip();
      return;
    }
    const titleAttr = target.getAttribute('title');
    if (titleAttr !== null) {
      if (titleAttr.trim() && !target.getAttribute('data-tooltip')) {
        target.setAttribute('data-tooltip', titleAttr.trim());
      }
      target.removeAttribute('title');
    }
    const text = target.getAttribute('data-tooltip')?.trim();
    if (!text) {
      if (this.currentTarget) this.hideDomTooltip();
      return;
    }
    if (target === this.currentTarget && this.el && !this.el.hidden) {
      if (this.el.textContent !== text) {
        this.el.textContent = text;
        this.positionForElement(target);
      }
      return;
    }
    const immediate = Boolean(this.el && !this.el.hidden);
    this.clearTimer();
    this.currentTarget = target;
    if (immediate) {
      this.showForElement(target, text);
    } else {
      this.timer = window.setTimeout(() => {
        this.timer = null;
        if (this.currentTarget === target && target.isConnected) {
          const latest = target.getAttribute('data-tooltip')?.trim() || text;
          this.showForElement(target, latest);
        }
      }, DWELL_MS);
    }
  }

  private onMouseOut(e: MouseEvent): void {
    if (!this.currentTarget) return;
    const next = e.relatedTarget as Node | null;
    if (next && this.currentTarget.contains(next)) return;
    const nextTipped = (next as HTMLElement | null)?.closest?.('[data-tooltip], [title]');
    if (nextTipped && nextTipped === this.currentTarget) return;
    this.hideDomTooltip();
  }

  private hideDomTooltip(): void {
    this.clearTimer();
    this.currentTarget = null;
    if (this.el && !this.manualActive) this.el.hidden = true;
  }

  private showForElement(target: HTMLElement, text: string): void {
    if (!this.el) return;
    this.manualActive = false;
    this.el.textContent = text;
    this.el.hidden = false;
    this.positionForElement(target);
  }

  private positionForElement(target: HTMLElement): void {
    if (!this.el) return;
    const rect = target.getBoundingClientRect();
    const w = this.el.offsetWidth || 160;
    const h = this.el.offsetHeight || 28;
    const cx = rect.left + rect.width / 2;
    const x = Math.min(window.innerWidth - w - 8, Math.max(8, cx - w / 2));
    let y = rect.bottom + 8;
    if (y + h > window.innerHeight - 8 || rect.top > window.innerHeight - 110) {
      const above = rect.top - h - 8;
      if (above >= 8) y = above;
    }
    y = Math.min(window.innerHeight - h - 8, Math.max(8, y));
    this.el.style.left = `${x}px`;
    this.el.style.top = `${y}px`;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

export const tooltipManager = new TooltipManager();

export function initGlobalTooltips(): void {
  tooltipManager.init();
}
