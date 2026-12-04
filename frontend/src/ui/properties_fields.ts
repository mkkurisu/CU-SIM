import { MOTOR_PRESETS, findMotorPreset } from '../data/motor_presets';
import type { Component, SymbolStandard } from '../types/circuit';

const FUSE_CURRENTS = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63];
const TEXT_COLORS = ['#f1f5f9', '#0f172a', '#38bdf8', '#22c55e', '#f59e0b', '#ef4444'];

export function renderSpecificFields(comp: Component, standard: SymbolStandard): string {
  const p = comp.props || {};
  switch (comp.type) {
    case 'text_note': {
      const txt = escapeAttr(String(p.text ?? comp.label ?? 'Metin'));
      const size = Math.min(48, Math.max(10, Math.round(numVal(p.fontSize, 18))));
      const col = escapeAttr(String(p.color || '#f1f5f9'));
      return `
        <div class="props-row">
          <label>Metin İçeriği</label>
          <input class="props-input" id="prop-text" type="text" value="${txt}" placeholder="Örn: Güç Devresi" />
        </div>
        <div class="props-row">
          <label>Yazı Boyutu (10px – 48px)</label>
          <div class="props-inline">
            <input id="prop-font-range" type="range" min="10" max="48" step="1" value="${size}" style="flex:1" />
            <input class="props-input" id="prop-font-size" type="number" min="10" max="48" step="1" value="${size}" style="width:72px" />
          </div>
        </div>
        <div class="props-row">
          <label>Yazı Rengi</label>
          <div class="props-inline" style="align-items:center">
            <input id="prop-text-color" type="color" value="${col}" style="width:44px;height:30px;border:1px solid var(--border);background:var(--bg-dark);border-radius:6px;cursor:pointer" />
            <div class="color-swatches">
              ${TEXT_COLORS.map((c) => `<button type="button" class="color-swatch" data-color="${c}" style="background:${c}"></button>`).join('')}
            </div>
          </div>
        </div>`;
    }
    case 'src_l1':
    case 'src_l2':
    case 'src_l3': {
      const defAngle = comp.type === 'src_l2' ? -120 : comp.type === 'src_l3' ? 120 : 0;
      return `
        <div class="props-row">
          <label>Gerilim Etkin Değeri (V RMS)</label>
          <input class="props-input" id="prop-vrms" type="number" step="1" min="1" value="${numVal(p.voltageRms, 220)}" />
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Frekans (Hz)</label>
            <input class="props-input" id="prop-freq" type="number" step="1" min="1" value="${numVal(p.frequency, 50)}" /></div>
          <div class="props-row" style="flex:1"><label>Faz Açısı (°)</label>
            <input class="props-input" id="prop-angle" type="number" step="1" value="${numVal(p.phaseAngle, defAngle)}" /></div>
        </div>`;
    }
    case 'src_3ph':
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Gerilim (V RMS)</label>
            <input class="props-input" id="prop-vrms" type="number" step="1" min="1" value="${numVal(p.voltageRms, 220)}" /></div>
          <div class="props-row" style="flex:1"><label>Frekans (Hz)</label>
            <input class="props-input" id="prop-freq" type="number" step="1" min="1" value="${numVal(p.frequency, 50)}" /></div>
        </div>
        <div class="props-row">
          <label>Faz Açıları L1 / L2 / L3 (°)</label>
          <div class="props-inline">
            <input class="props-input" id="prop-ang1" type="number" step="1" value="${numVal(p.phaseAngleL1, 0)}" />
            <input class="props-input" id="prop-ang2" type="number" step="1" value="${numVal(p.phaseAngleL2, -120)}" />
            <input class="props-input" id="prop-ang3" type="number" step="1" value="${numVal(p.phaseAngleL3, 120)}" />
          </div>
        </div>`;
    case 'signal_lamp': {
      const col = String(p.color || 'green');
      return `
        <div class="props-row"><label>Lamba Rengi</label>
          <select class="props-select" id="prop-lamp-color">
            <option value="green" ${col === 'green' ? 'selected' : ''}>Yeşil</option>
            <option value="red" ${col === 'red' ? 'selected' : ''}>Kırmızı</option>
            <option value="yellow" ${col === 'yellow' ? 'selected' : ''}>Sarı</option>
          </select>
        </div>`;
    }
    case 'fuse':
    case 'fuse_3ph': {
      const rated = numVal(p.ratedCurrent, comp.type === 'fuse_3ph' ? 16 : 10);
      const rawCurve = String(p.curve || (comp.type === 'fuse_3ph' ? 'C' : 'B'));
      const isDel = rawCurve === 'C' || rawCurve === 'G';
      const icn = numVal(p.icnKa, 6);
      const c1 = standard === 'DIN' ? 'L' : 'B';
      const c2 = standard === 'DIN' ? 'G' : 'C';
      return `
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Anma Akımı In</label>
            <select class="props-select" id="prop-rated">
              ${FUSE_CURRENTS.map((a) => `<option value="${a}" ${rated === a ? 'selected' : ''}>${a} A</option>`).join('')}
            </select></div>
          <div class="props-row" style="flex:1"><label>Açma Eğrisi</label>
            <select class="props-select" id="prop-curve">
              <option value="${c1}" ${!isDel ? 'selected' : ''}>${c1} (Hızlı)</option>
              <option value="${c2}" ${isDel ? 'selected' : ''}>${c2} (Gecikmeli)</option>
            </select></div>
        </div>
        <div class="props-row"><label>Kesme Kapasitesi (Icn)</label>
          <select class="props-select" id="prop-icn">
            <option value="4.5" ${icn === 4.5 ? 'selected' : ''}>4.5 kA</option>
            <option value="6" ${icn === 6 ? 'selected' : ''}>6 kA</option>
            <option value="10" ${icn === 10 ? 'selected' : ''}>10 kA</option>
          </select>
        </div>`;
    }
    case 'thermal_relay': {
      const tc = String(p.tripClass || '10A');
      return `
        <div class="props-row"><label>Ayarlanan Nominal Akım In (A)</label>
          <input class="props-input" id="prop-in" type="number" step="0.1" min="0.1" value="${numVal(p.nominalCurrent, 4.8)}" /></div>
        <div class="props-row"><label>Açma Sınıfı (IEC 60947-4-1)</label>
          <select class="props-select" id="prop-trip-class">
            <option value="10A" ${tc === '10A' ? 'selected' : ''}>Class 10A (~6s @ 7.2×In)</option>
            <option value="10" ${tc === '10' ? 'selected' : ''}>Class 10 (~8s @ 7.2×In)</option>
            <option value="20" ${tc === '20' ? 'selected' : ''}>Class 20 (~15s @ 7.2×In)</option>
            <option value="30" ${tc === '30' ? 'selected' : ''}>Class 30 (~24s @ 7.2×In)</option>
          </select></div>`;
    }
    case 'resistor': {
      const { val, unit } = pickResistorUnit(numVal(p.ohms, 1000));
      return `
        <div class="props-row"><label>Direnç Değeri</label>
          <div class="props-inline">
            <input class="props-input" id="prop-res-val" type="number" step="any" min="0.001" value="${val}" />
            <select class="props-select" id="prop-res-unit" style="width: 90px">
              <option value="0.001" ${unit === 'm' ? 'selected' : ''}>mΩ</option>
              <option value="1" ${unit === '1' ? 'selected' : ''}>Ω</option>
              <option value="1000" ${unit === 'k' ? 'selected' : ''}>kΩ</option>
              <option value="1000000" ${unit === 'M' ? 'selected' : ''}>MΩ</option>
            </select>
          </div>
        </div>
        <div class="props-row"><label>Güç Kapasitesi (W)</label>
          <input class="props-input" id="prop-pw" type="number" step="any" min="0.05" value="${numVal(p.powerW, 500)}" />
        </div>`;
    }
    case 'contactor_coil':
      return `<div class="props-row"><label>Bobin Çalışma Gerilimi (V AC)</label>
        <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${numVal(p.coilVoltage, 220)}" /></div>`;
    case 'timer_coil':
    case 'timer_tof_coil':
      return `
        <div class="props-row"><label>Gecikme Süresi (sn)</label>
          <input class="props-input" id="prop-delay" type="number" step="0.1" min="0.1" value="${numVal(p.delaySec, 3)}" /></div>
        <div class="props-row"><label>Bobin Çalışma Gerilimi (V AC)</label>
          <input class="props-input" id="prop-coil-v" type="number" step="1" min="1" value="${numVal(p.coilVoltage, 220)}" /></div>`;
    case 'motor_3ph':
    case 'motor_3ph_6pin': {
      const loadPct = Math.round(Math.min(1, Math.max(0, numVal(p.loadRatio, 1.0))) * 100);
      const presetId = String(p.presetId || '');
      const preset = findMotorPreset(presetId);
      const noteText = preset?.protectionNote || String(p.protectionNote || '');
      return `
        <div class="props-row"><label>Hazır Motor Şablonu (380V 3~)</label>
          <select class="props-select" id="prop-motor-preset">
            <option value="">— Özel / Manuel Değer —</option>
            ${MOTOR_PRESETS.map(
              (m) => `<option value="${m.id}" ${presetId === m.id ? 'selected' : ''}>${escapeAttr(m.label)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="props-note props-protection-note" id="prop-motor-note" ${noteText ? '' : 'hidden'}>
          ${noteText ? `<strong>Tavsiye Edilen Koruma:</strong> ${escapeAttr(noteText)}` : ''}
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Nominal Akım (A)</label>
            <input class="props-input" id="prop-amp" type="number" step="0.1" min="0.1" value="${numVal(p.nominalCurrent, 4.8)}" /></div>
          <div class="props-row" style="flex:1"><label>Güç (kW)</label>
            <input class="props-input" id="prop-kw" type="number" step="0.1" min="0.1" value="${numVal(p.powerKw, 2.2)}" /></div>
        </div>
        <div class="props-inline">
          <div class="props-row" style="flex:1"><label>Güç Katsayısı (cos φ)</label>
            <input class="props-input" id="prop-cosphi" type="number" step="0.01" min="0.1" max="1" value="${numVal(p.cosPhi, 0.83)}" /></div>
          <div class="props-row" style="flex:1"><label>Mekanik Yük (%)</label>
            <input class="props-input" id="prop-load" type="number" step="5" min="0" max="100" value="${loadPct}" /></div>
        </div>`;
    }
    case 'cam_switch': {
      const mode = String(p.mode || '0-1');
      return `
        <div class="props-row"><label>Pako Şalter Tipi</label>
          <select class="props-select" id="prop-cam-mode">
            <option value="0-1" ${mode === '0-1' ? 'selected' : ''}>0-1 (3 Faz Açma / Kapama)</option>
            <option value="1-0-2" ${mode === '1-0-2' ? 'selected' : ''}>1-0-2 (3 Faz Enversör / İleri-Geri)</option>
          </select>
        </div>`;
    }
    case 'limit_switch': {
      const mode = p.actuationMode === 'latching' ? 'latching' : 'momentary';
      return `
        <div class="props-row"><label>Çalışma Tipi (Manuel Test)</label>
          <select class="props-select" id="prop-limit-mode">
            <option value="momentary" ${mode === 'momentary' ? 'selected' : ''}>Yaylı (Momentary)</option>
            <option value="latching" ${mode === 'latching' ? 'selected' : ''}>Kalıcı (Latching)</option>
          </select>
        </div>`;
    }
    default:
      return '';
  }
}

export function collectSpecificProps(comp: Component, modal: HTMLElement): Record<string, unknown> {
  const next = { ...(comp.props || {}) };
  const readNum = (sel: string, fallback: number, positiveOnly = true): number => {
    const el = modal.querySelector(sel) as HTMLInputElement | HTMLSelectElement | null;
    const v = el ? parseFloat(el.value) : NaN;
    if (!Number.isFinite(v)) return fallback;
    return positiveOnly && v <= 0 ? fallback : v;
  };

  if (comp.type === 'text_note') {
    const txtEl = modal.querySelector('#prop-text') as HTMLInputElement | null;
    const colEl = modal.querySelector('#prop-text-color') as HTMLInputElement | null;
    next.text = txtEl?.value.trim() || String(comp.props?.text || 'Metin');
    next.fontSize = Math.min(48, Math.max(10, Math.round(readNum('#prop-font-size', 18))));
    if (colEl?.value) next.color = colEl.value;
  } else if (comp.type === 'src_l1' || comp.type === 'src_l2' || comp.type === 'src_l3') {
    const defAng = comp.type === 'src_l2' ? -120 : comp.type === 'src_l3' ? 120 : 0;
    next.voltageRms = readNum('#prop-vrms', 220);
    next.frequency = readNum('#prop-freq', 50);
    next.phaseAngle = readNum('#prop-angle', defAng, false);
  } else if (comp.type === 'src_3ph') {
    next.voltageRms = readNum('#prop-vrms', 220);
    next.frequency = readNum('#prop-freq', 50);
    next.phaseAngleL1 = readNum('#prop-ang1', 0, false);
    next.phaseAngleL2 = readNum('#prop-ang2', -120, false);
    next.phaseAngleL3 = readNum('#prop-ang3', 120, false);
  } else if (comp.type === 'signal_lamp') {
    const el = modal.querySelector('#prop-lamp-color') as HTMLSelectElement | null;
    if (el) next.color = el.value;
  } else if (comp.type === 'fuse' || comp.type === 'fuse_3ph') {
    next.ratedCurrent = readNum('#prop-rated', 10);
    const curveEl = modal.querySelector('#prop-curve') as HTMLSelectElement | null;
    if (curveEl) next.curve = curveEl.value;
    next.icnKa = readNum('#prop-icn', 6);
  } else if (comp.type === 'thermal_relay') {
    next.nominalCurrent = readNum('#prop-in', 4.8);
    const tcEl = modal.querySelector('#prop-trip-class') as HTMLSelectElement | null;
    if (tcEl) next.tripClass = tcEl.value;
  } else if (comp.type === 'resistor') {
    const val = readNum('#prop-res-val', 1000);
    next.ohms = val * readNum('#prop-res-unit', 1);
    next.powerW = readNum('#prop-pw', 500);
  } else if (comp.type === 'contactor_coil') {
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'timer_coil' || comp.type === 'timer_tof_coil') {
    next.delaySec = readNum('#prop-delay', 3);
    next.coilVoltage = readNum('#prop-coil-v', 220);
  } else if (comp.type === 'motor_3ph' || comp.type === 'motor_3ph_6pin') {
    const presetEl = modal.querySelector('#prop-motor-preset') as HTMLSelectElement | null;
    const preset = findMotorPreset(presetEl?.value);
    if (preset) {
      next.presetId = preset.id;
      next.presetApplication = preset.application;
      next.protectionNote = preset.protectionNote;
    } else {
      delete next.presetId;
      delete next.presetApplication;
      delete next.protectionNote;
    }
    next.nominalCurrent = readNum('#prop-amp', 4.8);
    next.powerKw = readNum('#prop-kw', 2.2);
    next.cosPhi = Math.min(1, Math.max(0.1, readNum('#prop-cosphi', 0.83)));
    next.loadRatio = Math.min(100, Math.max(0, readNum('#prop-load', 100, false))) / 100;
  } else if (comp.type === 'cam_switch') {
    const modeEl = modal.querySelector('#prop-cam-mode') as HTMLSelectElement | null;
    if (modeEl) next.mode = modeEl.value;
  } else if (comp.type === 'limit_switch') {
    const modeEl = modal.querySelector('#prop-limit-mode') as HTMLSelectElement | null;
    if (modeEl) next.actuationMode = modeEl.value;
  }
  return next;
}

function pickResistorUnit(ohms: number): { val: number; unit: 'm' | '1' | 'k' | 'M' } {
  if (ohms >= 1_000_000) return { val: +(ohms / 1_000_000).toFixed(4), unit: 'M' };
  if (ohms >= 1_000) return { val: +(ohms / 1_000).toFixed(4), unit: 'k' };
  if (ohms < 1) return { val: +(ohms * 1000).toFixed(4), unit: 'm' };
  return { val: ohms, unit: '1' };
}

function numVal(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
