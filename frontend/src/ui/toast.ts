let toastTimer: number | null = null;

export function showToast(message: string): void {
  document.querySelector('.toast-notice')?.remove();
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }

  const el = document.createElement('div');
  el.className = 'toast-notice';
  el.textContent = message;
  document.body.appendChild(el);

  toastTimer = window.setTimeout(() => {
    el.remove();
    toastTimer = null;
  }, 2400);
}
