let toastTimer: number | null = null;

export function showToast(message: string, variant: 'info' | 'error' = 'info'): void {
  document.querySelector('.toast-notice')?.remove();
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }

  const el = document.createElement('div');
  el.className = variant === 'error' ? 'toast-notice error' : 'toast-notice';
  el.textContent = message;
  document.body.appendChild(el);

  toastTimer = window.setTimeout(() => {
    el.remove();
    toastTimer = null;
  }, variant === 'error' ? 4500 : 2400);
}
