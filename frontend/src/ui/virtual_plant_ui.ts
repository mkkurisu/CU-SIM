import type { ScenarioSnapshot, ScenarioType } from '../types/circuit';

export interface BindingField { key: string; label: string; def: string; }

export const BASE_SCENARIO_FIELDS: Record<ScenarioType, BindingField[]> = {
  elevator: [
    { key: 'motor', label: 'Motor', def: 'MO1' },
    { key: 'ls1', label: 'Zemin Kat', def: 'LS1' },
    { key: 'ls2', label: 'Orta Kat', def: 'LS2' },
    { key: 'ls3', label: 'Üst Kat', def: 'LS3' },
  ],
  conveyor: [
    { key: 'motor', label: 'Bant Motoru', def: 'MO1' },
    { key: 'ls1', label: 'Sol Uç', def: 'LS1' },
    { key: 'ls2', label: 'Sağ Uç', def: 'LS2' },
  ],
  gate: [
    { key: 'motor', label: 'Kapı Motoru', def: 'MO1' },
    { key: 'ls1', label: 'Tam Kapalı', def: 'LS1' },
    { key: 'ls2', label: 'Tam Açık', def: 'LS2' },
    { key: 'ph1', label: 'Fotosel', def: 'PH1' },
    { key: 'lamp', label: 'İkaz Lamba', def: 'H1' },
    { key: 'buzzer', label: 'Buzzer', def: 'BZ1' },
  ],
  water_tank: [
    { key: 'motor1', label: 'Pompa 1', def: 'MO1' },
    { key: 'motor2', label: 'Pompa 2 (Yedek)', def: 'MO2' },
    { key: 'ls1', label: 'Alt Şamandıra', def: 'LS1' },
    { key: 'ls2', label: 'Üst Şamandıra', def: 'LS2' },
  ],
};

export function getScenarioFields(type: ScenarioType, pressEnabled: boolean, useDrainPump: boolean): BindingField[] {
  const fields = [...BASE_SCENARIO_FIELDS[type]];
  if (type === 'conveyor' && pressEnabled) {
    fields.push({ key: 'motor2', label: 'Pres Motoru', def: 'MO2' }, { key: 'ls3', label: 'Pres Limit', def: 'LS3' });
  }
  if (type === 'water_tank' && useDrainPump) {
    fields.push({ key: 'motor3', label: 'Tahliye Pompası', def: 'MO3' });
  }
  return fields;
}

export function renderVirtualPlantPanelHtml(
  scenarioType: ScenarioType,
  pressEnabled: boolean,
  useDrainPump: boolean,
  bindings: Record<string, string>,
  latestSnap: ScenarioSnapshot
): string {
  const fields = getScenarioFields(scenarioType, pressEnabled, useDrainPump);
  return `
    <div class="vp-resizer" id="vp-resizer" data-tooltip="Sanal Tesis Panel Genişliğini Ayarla"></div>
    <div class="vp-inner">
      <div class="vp-header">
        <span class="vp-title">🏭 Sanal Tesis</span>
        <button type="button" class="sidebar-collapse-btn" id="vp-close-btn" data-tooltip="Sanal Tesis Panelini Gizle">»</button>
      </div>
      <div class="vp-controls-bar">
        <select class="props-select" id="vp-scenario-sel">
          <option value="elevator" ${scenarioType === 'elevator' ? 'selected' : ''}>1. Asansör Sistemi</option>
          <option value="conveyor" ${scenarioType === 'conveyor' ? 'selected' : ''}>2. Konveyör Bant</option>
          <option value="gate" ${scenarioType === 'gate' ? 'selected' : ''}>3. Otomatik Garaj Kapısı</option>
          <option value="water_tank" ${scenarioType === 'water_tank' ? 'selected' : ''}>4. Su Deposu / Hidrofor</option>
        </select>
        ${scenarioType === 'conveyor' ? `<label class="vp-opt-check"><input type="checkbox" id="vp-press-chk" ${pressEnabled ? 'checked' : ''} /><span>Pres İstasyonu Aktif</span></label>` : ''}
        ${scenarioType === 'water_tank' ? `<label class="vp-opt-check"><input type="checkbox" id="vp-drain-pump-chk" ${useDrainPump ? 'checked' : ''} /><span>Tahliye Pompası Kullan</span></label>` : ''}
      </div>
      <div class="vp-fault-banner" id="vp-fault-banner" hidden></div>
      <div class="vp-bindings">
        <datalist id="vp-tag-list"></datalist>
        ${fields.map((f) => `
          <label class="vp-bind-item">
            <span><i class="vp-led" data-led="${f.key}"></i>${f.label}</span>
            <input class="vp-bind-input" list="vp-tag-list" data-bind="${f.key}" value="${escAttr(bindings[f.key] ?? f.def)}" />
          </label>`).join('')}
      </div>
      <div class="vp-canvas-wrap"><canvas class="vp-canvas" id="vp-canvas"></canvas></div>
      <div class="vp-footer" id="vp-footer">${renderFooterHtml(scenarioType, useDrainPump, bindings, latestSnap)}</div>
    </div>`;
}

function renderFooterHtml(
  scenarioType: ScenarioType,
  useDrainPump: boolean,
  bindings: Record<string, string>,
  latestSnap: ScenarioSnapshot
): string {
  if (scenarioType === 'conveyor') {
    return `<button type="button" class="btn btn-primary vp-action-btn" id="vp-reset-box">↺ Kutuyu Ortala / Sıfırla</button>`;
  }
  if (scenarioType === 'gate') {
    return `
      <button type="button" class="btn vp-action-btn" id="vp-obstacle-btn">🚧 Engel / Fotosel Koy (PH1)</button>
      <div class="vp-badges"><span class="vp-badge" id="vp-lamp-badge">💡 H1</span><span class="vp-badge" id="vp-buzz-badge">🔊 BZ1</span></div>`;
  }
  if (scenarioType === 'water_tank') {
    if (useDrainPump) return `<div class="vp-telemetry">Tahliye Modu: Pompa (${escAttr(bindings.motor3 || 'MO3')})</div>`;
    const pct = Math.round((latestSnap.drainRate ?? 0.25) * 100);
    return `<div class="vp-slider-row" data-tooltip="Tahliye vanası açıklığı — Fare tekerleği ile ayarla"><span>Tahliye Vanası: <b id="vp-drain-val">%${pct}</b></span><input type="range" id="vp-drain-slider" min="0" max="100" step="5" data-wheel-step="10" data-wheel-fine="5" value="${pct}" /></div>`;
  }
  return `<div class="vp-telemetry" id="vp-elev-tel">Konum: %5 • Zemin Kat</div>`;
}

export function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
