export function renderPlcPlaceholder(
  container: HTMLElement,
  onBackToLauncher: () => void
): void {
  container.innerHTML = `
    <div class="workspace-root">
      <header class="simbar">
        <div class="simbar-group">
          <span class="simbar-module">Sanal PLC</span>
          <button class="btn" id="plc-back-launcher">← Launcher</button>
        </div>
        <span class="sim-telemetry">FAZ 4 HAZIRLIK</span>
      </header>
      <main class="plc-placeholder">
        <div class="plc-placeholder-card">
          <span class="launcher-badge">FAZ 4 • S7-200 &amp; Step7-Micro/WIN</span>
          <h2>Sanal PLC Editörü Faz 4'te Eklenecek</h2>
          <p>
            Bu modülde Step7-Micro/WIN tarzı Merdiven Diyagramı (Ladder) editörü,
            S7-200 CPU I/O durum paneli ve gerçek zamanlı PLC tarama döngüsü (Scan Cycle)
            yer alacaktır. Elektromekanik eleman paleti bu modülden ayrıştırılmıştır.
          </p>
          <button class="btn btn-primary" id="plc-return-btn">← Modül Seçimine Dön</button>
        </div>
      </main>
    </div>
  `;

  container.querySelector('#plc-back-launcher')?.addEventListener('click', onBackToLauncher);
  container.querySelector('#plc-return-btn')?.addEventListener('click', onBackToLauncher);
}
