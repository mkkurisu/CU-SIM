export function showConfirmDialog(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    document.querySelector('.confirm-backdrop')?.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'props-backdrop confirm-backdrop';

    const modal = document.createElement('div');
    modal.className = 'props-modal confirm-modal';
    modal.innerHTML = `
      <div class="props-header">${escapeHtml(title)}</div>
      <p class="confirm-message">${escapeHtml(message)}</p>
      <div class="props-actions">
        <button type="button" class="btn" id="confirm-no">İptal</button>
        <button type="button" class="btn btn-danger" id="confirm-yes">Çık</button>
      </div>
    `;

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const finish = (accepted: boolean) => {
      window.removeEventListener('keydown', onKey);
      backdrop.remove();
      resolve(accepted);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKey);
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) finish(false);
    });
    modal.querySelector('#confirm-no')?.addEventListener('click', () => finish(false));
    modal.querySelector('#confirm-yes')?.addEventListener('click', () => finish(true));
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
