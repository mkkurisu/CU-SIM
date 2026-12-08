import { getPowerPresets } from './power_presets';

export interface SemiconductorPreset {
  id: string;
  label: string;
  props: Record<string, unknown>;
}

const DIODE_PRESETS: SemiconductorPreset[] = [
  {
    id: 'si_textbook',
    label: 'Ders Notu Si (Shockley ~0.7V)',
    props: { diodeModel: 'shockley', forwardVoltage: 0.7, saturationCurrent: 3.5e-15, emissionCoeff: 1.0, rd: 10 },
  },
  {
    id: 'si_practical',
    label: 'Pratik Si (0.7V)',
    props: { diodeModel: 'practical', forwardVoltage: 0.7, rd: 0.05 },
  },
  {
    id: 'ge_03',
    label: 'Germanyum (Ge 0.3V)',
    props: { diodeModel: 'shockley', forwardVoltage: 0.3, saturationCurrent: 1.84e-8, emissionCoeff: 1.0, rd: 10 },
  },
  {
    id: 'ideal_0',
    label: 'İdeal (0V)',
    props: { diodeModel: 'ideal', forwardVoltage: 0.0 },
  },
  {
    id: '1N4007',
    label: '1N4007 (Güç Doğrultucu 1A / 1kV)',
    props: { diodeModel: 'shockley', forwardVoltage: 0.72, saturationCurrent: 7.0e-15, emissionCoeff: 1.05, rd: 0.25 },
  },
  {
    id: '1N4148',
    label: '1N4148 (Hızlı Anahtarlama)',
    props: { diodeModel: 'shockley', forwardVoltage: 0.7, saturationCurrent: 2.5e-15, emissionCoeff: 1.0, rd: 2.5 },
  },
];

const ZENER_PRESETS: SemiconductorPreset[] = [
  {
    id: '1N4733A',
    label: '1N4733A (5.1V / 1W)',
    props: { zenerVoltage: 5.1, zenerImpedance: 7.0, forwardVoltage: 0.7, maxPower: 1.0 },
  },
  {
    id: '1N4740A',
    label: '1N4740A (10V / 1W)',
    props: { zenerVoltage: 10.0, zenerImpedance: 7.0, forwardVoltage: 0.7, maxPower: 1.0 },
  },
  {
    id: 'BZV85C12',
    label: 'BZV85C12 (12V / 1.3W)',
    props: { zenerVoltage: 12.0, zenerImpedance: 9.0, forwardVoltage: 0.7, maxPower: 1.3 },
  },
  {
    id: 'zener_textbook_5v1',
    label: 'Ders Notu (5.1V / 5Ω / 0.5W)',
    props: { zenerVoltage: 5.1, zenerImpedance: 5.0, forwardVoltage: 0.7, maxPower: 0.5 },
  },
];

const BJT_NPN_PRESETS: SemiconductorPreset[] = [
  {
    id: 'bjt_textbook',
    label: 'Ders Notu (β=100)',
    props: { beta: 100, vbeOn: 0.7, vceSat: 0.3, pcMax: 0.5 },
  },
  {
    id: 'BC547B',
    label: 'BC547B (NPN • β=290)',
    props: { beta: 290, vbeOn: 0.7, vceSat: 0.25, pcMax: 0.5 },
  },
  {
    id: '2N2222A',
    label: '2N2222A (NPN • β=150)',
    props: { beta: 150, vbeOn: 0.7, vceSat: 0.3, pcMax: 0.5 },
  },
];

const BJT_PNP_PRESETS: SemiconductorPreset[] = [
  {
    id: 'bjt_textbook',
    label: 'Ders Notu (β=100)',
    props: { beta: 100, vbeOn: 0.7, vceSat: 0.3, pcMax: 0.5 },
  },
  {
    id: 'BC557B',
    label: 'BC557B (PNP • β=290)',
    props: { beta: 290, vbeOn: 0.7, vceSat: 0.25, pcMax: 0.5 },
  },
];

const JFET_N_PRESETS: SemiconductorPreset[] = [
  {
    id: 'jfet_textbook_n',
    label: 'Ders Notu (8mA / -4V)',
    props: { idss: 0.008, vp: -4.0 },
  },
  {
    id: '2N5457',
    label: '2N5457 (N-JFET • 3mA / -1.5V)',
    props: { idss: 0.003, vp: -1.5 },
  },
];

const JFET_P_PRESETS: SemiconductorPreset[] = [
  {
    id: 'jfet_textbook_p',
    label: 'Ders Notu (8mA / +4V)',
    props: { idss: 0.008, vp: 4.0 },
  },
  {
    id: '2N5460',
    label: '2N5460 (P-JFET • 2mA / +2V)',
    props: { idss: 0.002, vp: 2.0 },
  },
];

const MOSFET_N_PRESETS: SemiconductorPreset[] = [
  {
    id: 'mos_textbook_n',
    label: 'Ders Notu E-MOSFET (Vt=2V, k=0.5mA/V²)',
    props: { mosfetMode: 'enhancement', vt: 2.0, k: 0.0005, idss: 0.008, vp: -4.0, bodyDiode: false },
  },
  {
    id: 'IRFZ44N',
    label: 'IRFZ44N (N-Güç • Vt=3V, k=2.0A/V²)',
    props: { mosfetMode: 'enhancement', vt: 3.0, k: 2.0, idss: 0.01, vp: -4.0, bodyDiode: true },
  },
  {
    id: 'IRF640',
    label: 'IRF640 (N-Güç • Vt=3V, k=0.8A/V²)',
    props: { mosfetMode: 'enhancement', vt: 3.0, k: 0.8, idss: 0.01, vp: -4.0, bodyDiode: true },
  },
];

const MOSFET_P_PRESETS: SemiconductorPreset[] = [
  {
    id: 'mos_textbook_p',
    label: 'Ders Notu E-MOSFET (Vt=-2V, k=0.5mA/V²)',
    props: { mosfetMode: 'enhancement', vt: -2.0, k: 0.0005, idss: 0.008, vp: 4.0, bodyDiode: false },
  },
  {
    id: 'IRF9Z24N',
    label: 'IRF9Z24N (P-Güç • Vt=-3V, k=0.8A/V²)',
    props: { mosfetMode: 'enhancement', vt: -3.0, k: 0.8, idss: 0.01, vp: 4.0, bodyDiode: true },
  },
];

export function getSemiconductorPresets(compType: string): SemiconductorPreset[] {
  switch (compType) {
    case 'diode': return DIODE_PRESETS;
    case 'zener_diode': return ZENER_PRESETS;
    case 'bjt_npn': return BJT_NPN_PRESETS;
    case 'bjt_pnp': return BJT_PNP_PRESETS;
    case 'jfet_n': return JFET_N_PRESETS;
    case 'jfet_p': return JFET_P_PRESETS;
    case 'mosfet_n': return MOSFET_N_PRESETS;
    case 'mosfet_p': return MOSFET_P_PRESETS;
    default: return getPowerPresets(compType);
  }
}

export function findSemiconductorPreset(compType: string, id: unknown): SemiconductorPreset | undefined {
  if (typeof id !== 'string' || !id) return undefined;
  return getSemiconductorPresets(compType).find((p) => p.id === id);
}
