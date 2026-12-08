export interface PowerPreset {
  id: string;
  label: string;
  props: Record<string, unknown>;
}

const SCR_PRESETS: PowerPreset[] = [
  {
    id: 'BT151',
    label: 'BT151 (500V / 12A Güç SCR)',
    props: { triggerI: 0.015, holdingI: 0.02, rOn: 0.05, rOff: 1e6, gResistance: 50, vf: 0.7 },
  },
  {
    id: '2N5060',
    label: '2N5060 (Hassas Kapılı 200µA)',
    props: { triggerI: 0.0002, holdingI: 0.005, rOn: 0.2, rOff: 1e6, gResistance: 100, vf: 0.7 },
  },
];

const GTO_PRESETS: PowerPreset[] = [
  {
    id: 'gto_std',
    label: 'Standart GTO (Kazanç 4.0)',
    props: { triggerI: 0.01, holdingI: 0.01, rOn: 0.05, rOff: 1e6, gResistance: 50, vf: 0.7, turnOffGain: 4.0 },
  },
  {
    id: 'gto_fast',
    label: 'Hızlı Güç GTO (Kazanç 5.0)',
    props: { triggerI: 0.02, holdingI: 0.02, rOn: 0.03, rOff: 1e6, gResistance: 33, vf: 0.75, turnOffGain: 5.0 },
  },
];

const DIAC_PRESETS: PowerPreset[] = [
  {
    id: 'DB3',
    label: 'DB3 (32V Çift Yönlü DIAC)',
    props: { vbo: 32.0, holdingI: 0.005, rOn: 10.0, rOff: 1e7 },
  },
  {
    id: 'DB4',
    label: 'DB4 (40V Yüksek Kırılma)',
    props: { vbo: 40.0, holdingI: 0.005, rOn: 10.0, rOff: 1e7 },
  },
];

const TRIAC_PRESETS: PowerPreset[] = [
  {
    id: 'BT136',
    label: 'BT136 (600V / 4A TRIAC)',
    props: { triggerI: 0.01, holdingI: 0.01, gResistance: 50, rOn: 0.05, rOff: 1e6, vf: 0.7 },
  },
  {
    id: 'BTA16',
    label: 'BTA16 (600V / 16A Güç TRIAC)',
    props: { triggerI: 0.035, holdingI: 0.035, gResistance: 33, rOn: 0.025, rOff: 1e6, vf: 0.7 },
  },
];

const IGBT_PRESETS: PowerPreset[] = [
  {
    id: 'IRG4BC20U',
    label: 'IRG4BC20U (600V / 13A UltraFast)',
    props: { vt: 4.0, k: 1.0, vceSat: 1.5, rOn: 0.1, bodyDiode: true },
  },
  {
    id: 'FGH40N60',
    label: 'FGH40N60 (600V / 40A Solar/Inverter)',
    props: { vt: 5.0, k: 2.5, vceSat: 1.8, rOn: 0.04, bodyDiode: true },
  },
];

const TRAFO_1PH_PRESETS: PowerPreset[] = [
  {
    id: 'tr_10_1',
    label: '10:1 Standart (220V→22V)',
    props: { turnsRatio: 10, lPrimary: 4.0, coupling: 0.9999, rPrimary: 10, rSecondary: 0.5 },
  },
  {
    id: 'tr_220_12',
    label: '220V → 12V (18.33:1)',
    props: { turnsRatio: 18.333, lPrimary: 4.0, coupling: 0.9999, rPrimary: 12, rSecondary: 0.25 },
  },
  {
    id: 'tr_220_24',
    label: '220V → 24V (9.17:1)',
    props: { turnsRatio: 9.167, lPrimary: 4.0, coupling: 0.9999, rPrimary: 10, rSecondary: 0.4 },
  },
];

const TRAFO_CT_PRESETS: PowerPreset[] = [
  {
    id: 'tr_ct_220_12',
    label: '220V → 12-0-12V (CT)',
    props: { turnsRatio: 9.167, lPrimary: 4.0, coupling: 0.9999, rPrimary: 10, rSecondary: 0.5 },
  },
  {
    id: 'tr_ct_10_1',
    label: '10:1 Orta Uçlu Standart',
    props: { turnsRatio: 10, lPrimary: 4.0, coupling: 0.9999, rPrimary: 10, rSecondary: 0.5 },
  },
];

const OPAMP_PRESETS: PowerPreset[] = [
  {
    id: 'LM741',
    label: 'LM741 (Genel Amaçlı ±15V)',
    props: { gain: 2e5, vPos: 15.0, vNeg: -15.0, rIn: 2e6 },
  },
  {
    id: 'TL071',
    label: 'TL071 (JFET Giriş 10¹² Ω)',
    props: { gain: 2e5, vPos: 15.0, vNeg: -15.0, rIn: 1e9 },
  },
  {
    id: 'LM358',
    label: 'LM358 (Tek Besleme 0–15V)',
    props: { gain: 1e5, vPos: 15.0, vNeg: 0.0, rIn: 1e7 },
  },
];

const OPTO_PRESETS: PowerPreset[] = [
  {
    id: 'PC817',
    label: 'PC817 (CTR %100 / Genel)',
    props: { ctr: 1.0, vf: 1.2, vceSat: 0.2 },
  },
  {
    id: '4N35',
    label: '4N35 (CTR %100 / 1.15V)',
    props: { ctr: 1.0, vf: 1.15, vceSat: 0.3 },
  },
];

const REG_78XX_PRESETS: PowerPreset[] = [
  { id: 'LM7805', label: 'LM7805 (5V / 1A)', props: { vOut: 5.0, vDropout: 2.0, iMax: 1.0 } },
  { id: 'LM7809', label: 'LM7809 (9V / 1A)', props: { vOut: 9.0, vDropout: 2.0, iMax: 1.0 } },
  { id: 'LM7812', label: 'LM7812 (12V / 1A)', props: { vOut: 12.0, vDropout: 2.0, iMax: 1.0 } },
  { id: 'LM7815', label: 'LM7815 (15V / 1A)', props: { vOut: 15.0, vDropout: 2.0, iMax: 1.0 } },
];

const REG_LM317_PRESETS: PowerPreset[] = [
  { id: 'LM317T', label: 'LM317T (Standart 1.25V / 1.5A)', props: { vRef: 1.25, iAdj: 50e-6, vDropout: 2.0, iMax: 1.5 } },
];

export function getPowerPresets(compType: string): PowerPreset[] {
  switch (compType) {
    case 'scr': return SCR_PRESETS;
    case 'gto': return GTO_PRESETS;
    case 'diac': return DIAC_PRESETS;
    case 'triac': return TRIAC_PRESETS;
    case 'igbt': return IGBT_PRESETS;
    case 'transformer_1ph': return TRAFO_1PH_PRESETS;
    case 'transformer_ct': return TRAFO_CT_PRESETS;
    case 'opamp': return OPAMP_PRESETS;
    case 'optocoupler': return OPTO_PRESETS;
    case 'reg_78xx': return REG_78XX_PRESETS;
    case 'reg_lm317': return REG_LM317_PRESETS;
    default: return [];
  }
}
