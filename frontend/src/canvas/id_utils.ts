import type { Component } from '../types/circuit';

const KNOWN_PREFIXES = new Set([
  'coil', 'tmr', 'cont', 'but', 'prot', 'eng', 'meas', 'src', 'act', 'pas',
  'res', 'cap', 'ind', 'dio', 'zener', 'tr', 'led', 'sw', 'gnd', 'txt', 'cmp',
  'scr', 'gto', 'diac', 'triac', 'igbt', 'op', 'opto', 'reg',
]);

const SEQUENTIAL_ID_TYPES = new Set([
  'scr', 'gto', 'diac', 'triac', 'igbt', 'transformer_1ph', 'opamp', 'optocoupler', 'reg_78xx', 'reg_lm317',
]);

export function getIdPrefix(type: string): string {
  switch (type) {
    case 'contactor_coil':
      return 'coil';
    case 'timer_coil':
    case 'timer_tof_coil':
      return 'tmr';
    case 'contact_no':
    case 'contact_nc':
    case 'contact_3no':
    case 'contact_3nc':
    case 'timer_contact_no':
    case 'timer_contact_nc':
      return 'cont';
    case 'push_button':
    case 'push_button_nc':
    case 'emergency_stop':
    case 'jog_4pin':
    case 'jog_3pin':
    case 'limit_switch':
    case 'cam_switch':
      return 'but';
    case 'fuse':
    case 'fuse_3ph':
    case 'thermal_relay':
      return 'prot';
    case 'motor_3ph':
    case 'motor_3ph_6pin':
      return 'eng';
    case 'ammeter':
    case 'voltmeter':
      return 'meas';
    case 'src_l1':
    case 'src_l2':
    case 'src_l3':
    case 'src_n':
    case 'src_3ph':
    case 'ground_pe':
    case 'dc_source':
    case 'dc_current_source':
    case 'ac_source':
    case 'pwm_source':
      return 'src';
    case 'gnd':
      return 'gnd';
    case 'signal_lamp':
    case 'buzzer':
      return 'act';
    case 'resistor':
    case 'potentiometer':
      return 'res';
    case 'capacitor':
      return 'cap';
    case 'inductor':
      return 'ind';
    case 'diode':
      return 'dio';
    case 'zener_diode':
      return 'zener';
    case 'bjt_npn':
    case 'bjt_pnp':
    case 'jfet_n':
    case 'jfet_p':
    case 'mosfet_n':
    case 'mosfet_p':
    case 'transformer_1ph':
    case 'transformer_ct':
      return 'tr';
    case 'scr':
      return 'scr';
    case 'gto':
      return 'gto';
    case 'diac':
      return 'diac';
    case 'triac':
      return 'triac';
    case 'igbt':
      return 'igbt';
    case 'opamp':
      return 'op';
    case 'optocoupler':
      return 'opto';
    case 'reg_78xx':
    case 'reg_lm317':
      return 'reg';
    case 'led':
      return 'led';
    case 'switch_spst':
      return 'sw';
    case 'text_note':
      return 'txt';
    default:
      return 'cmp';
  }
}

export function extractIdPrefix(id: string, type: string): string {
  const idx = id.indexOf('_');
  if (idx > 0) {
    const head = id.slice(0, idx).toLowerCase();
    if (KNOWN_PREFIXES.has(head)) return head;
  }
  return getIdPrefix(type);
}

export function extractTagToken(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  const idx = s.indexOf('_');
  if (idx > 0 && KNOWN_PREFIXES.has(s.slice(0, idx).toLowerCase())) {
    s = s.slice(idx + 1);
  }
  const last = s.lastIndexOf('_');
  if (last > 0 && /^\d+$/.test(s.slice(last + 1))) {
    s = s.slice(0, last);
  }
  return s.trim().toUpperCase();
}

export function extractDisplayTag(comp: Component): string {
  if (comp.type === 'text_note') return String(comp.props?.text ?? comp.label ?? 'Metin');
  const raw = comp.label?.trim() || comp.id;
  return extractTagToken(raw) || raw.toUpperCase();
}

function sanitizeSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'x';
}

export function buildComponentId(type: string, label: string, existingIds: Set<string>): string {
  const prefix = getIdPrefix(type);
  if (prefix === 'txt') {
    let n = 1;
    while (existingIds.has(`txt_${n}`)) n++;
    return `txt_${n}`;
  }
  if (prefix === 'gnd') {
    let n = 1;
    while (existingIds.has(`gnd_${n}`)) n++;
    return `gnd_${n}`;
  }
  if (type === 'transformer_ct') {
    let n = 1;
    while (existingIds.has(`tr_ct${n}`)) n++;
    return `tr_ct${n}`;
  }
  if (SEQUENTIAL_ID_TYPES.has(type)) {
    let n = 1;
    while (existingIds.has(`${prefix}_${n}`)) n++;
    return `${prefix}_${n}`;
  }
  const slug = sanitizeSlug(extractTagToken(label) || label);
  if (prefix === 'led') {
    const m = /^led_?(\d+)$/.exec(slug);
    const base = m ? `led_${m[1]}` : `led_${slug}`;
    if (!existingIds.has(base)) return base;
    let n = 2;
    while (existingIds.has(`${base}_${n}`)) n++;
    return `${base}_${n}`;
  }
  if (prefix === 'cont') {
    let n = 1;
    while (existingIds.has(`cont_${slug}_${n}`)) n++;
    return `cont_${slug}_${n}`;
  }
  const base = `${prefix}_${slug}`;
  if (!existingIds.has(base)) return base;
  let n = 2;
  while (existingIds.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

export function nextUniqueLabelForPrefix(
  baseLabel: string,
  compType: string,
  existing: Component[],
  extraUsed?: Set<string>
): string {
  const targetPrefix = getIdPrefix(compType);
  const used = new Set<string>();
  for (const c of existing) {
    if (extractIdPrefix(c.id, c.type) === targetPrefix) {
      const tag = extractDisplayTag(c);
      if (tag) used.add(tag);
    }
  }
  if (extraUsed) {
    for (const u of extraUsed) used.add(u.toUpperCase());
  }
  const upper = baseLabel.trim().toUpperCase();
  const match = /^(.*?)(\d+)$/.exec(upper);
  const stem = match ? match[1] || 'X' : upper || 'X';
  let num = match ? parseInt(match[2], 10) + 1 : 2;
  while (used.has(`${stem}${num}`)) num++;
  return `${stem}${num}`;
}
