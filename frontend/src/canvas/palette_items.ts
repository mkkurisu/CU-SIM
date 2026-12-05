import type { ModuleId, PaletteItem } from '../types/circuit';
import { ELECTRONICS_PALETTE_ITEMS } from './palette_electronics';

const EM_ALL: ModuleId[] = ['electromechanical', 'hybrid', 'tutorial'];
const ELEC_ALL: ModuleId[] = ['electronics', 'hybrid', 'tutorial'];
const ALL_MODS: ModuleId[] = ['electromechanical', 'electronics', 'hybrid', 'tutorial'];

const THREE_POLE_PINS = [
  { id: 'p1', name: '1', relX: -40, relY: -40 },
  { id: 'p2', name: '2', relX: 40, relY: -40 },
  { id: 'p3', name: '3', relX: -40, relY: 0 },
  { id: 'p4', name: '4', relX: 40, relY: 0 },
  { id: 'p5', name: '5', relX: -40, relY: 40 },
  { id: 'p6', name: '6', relX: 40, relY: 40 },
];

export const PALETTE_ITEMS: PaletteItem[] = [
  {
    type: 'src_l1', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: 'Faz Kaynağı L1', subtitle: '220V / 50Hz / 0°', defaultLabel: 'L1', fixedLabel: true,
    defaultProps: { voltageRms: 220, frequency: 50, phaseAngle: 0 },
    pins: [{ id: 'p1', name: 'L1', relX: 20, relY: 0 }],
  },
  {
    type: 'src_l2', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: 'Faz Kaynağı L2', subtitle: '220V / 50Hz / -120°', defaultLabel: 'L2', fixedLabel: true,
    defaultProps: { voltageRms: 220, frequency: 50, phaseAngle: -120 },
    pins: [{ id: 'p1', name: 'L2', relX: 20, relY: 0 }],
  },
  {
    type: 'src_l3', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: 'Faz Kaynağı L3', subtitle: '220V / 50Hz / +120°', defaultLabel: 'L3', fixedLabel: true,
    defaultProps: { voltageRms: 220, frequency: 50, phaseAngle: 120 },
    pins: [{ id: 'p1', name: 'L3', relX: 20, relY: 0 }],
  },
  {
    type: 'src_n', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: 'Nötr Kaynağı (N)', subtitle: '0V Referans (Mavi)', defaultLabel: 'N', fixedLabel: true,
    pins: [{ id: 'p1', name: 'N', relX: 20, relY: 0 }],
  },
  {
    type: 'src_3ph', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: '3 Faz Kaynak Bloğu', subtitle: 'L1 - L2 - L3 (220V / 50Hz)', defaultLabel: 'Q1',
    defaultProps: { voltageRms: 220, frequency: 50, phaseAngleL1: 0, phaseAngleL2: -120, phaseAngleL3: 120 },
    pins: [
      { id: 'p1', name: 'L1', relX: -40, relY: 40 },
      { id: 'p2', name: 'L2', relX: 0, relY: 40 },
      { id: 'p3', name: 'L3', relX: 40, relY: 40 },
    ],
  },
  {
    type: 'ground_pe', domain: 'electromechanical', category: 'sources', modules: EM_ALL,
    title: 'Toprak (Ground / PE)', subtitle: 'Ortak Toprak Düğümü', defaultLabel: 'PE', fixedLabel: true,
    pins: [{ id: 'p1', name: 'PE', relX: 0, relY: -20 }],
  },
  {
    type: 'fuse', domain: 'electromechanical', category: 'protection', modules: EM_ALL,
    title: 'Sigorta (1 Faz)', subtitle: 'IEC/EN 60898-1 (B/C - L/G)', defaultLabel: 'F1',
    defaultProps: { ratedCurrent: 10, curve: 'B', icnKa: 6 },
    pins: [{ id: 'p1', name: '1', relX: -40, relY: 0 }, { id: 'p2', name: '2', relX: 40, relY: 0 }],
  },
  {
    type: 'fuse_3ph', domain: 'electromechanical', category: 'protection', modules: EM_ALL,
    title: 'Üçlü Sigorta Grubu (3x)', subtitle: '3 Faz Otomatik Sigorta', defaultLabel: 'F1',
    defaultProps: { ratedCurrent: 16, curve: 'C', icnKa: 6 },
    pins: THREE_POLE_PINS,
  },
  {
    type: 'thermal_relay', domain: 'electromechanical', category: 'protection', modules: EM_ALL,
    title: 'Termik Röle (3 Faz)', subtitle: 'IEC 60947-4-1 Sanal Isı Koruması', defaultLabel: 'FR1',
    defaultProps: { nominalCurrent: 4.8, tripClass: '10A' },
    pins: THREE_POLE_PINS,
  },
  {
    type: 'push_button', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'Start Butonu (NO)', subtitle: 'Normalde Açık Buton', defaultLabel: 'S1',
    pins: [{ id: 'p1', name: '3', relX: -40, relY: 0 }, { id: 'p2', name: '4', relX: 40, relY: 0 }],
  },
  {
    type: 'push_button_nc', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'Stop Butonu (NC)', subtitle: 'Normalde Kapalı Buton', defaultLabel: 'S1',
    pins: [{ id: 'p1', name: '1', relX: -40, relY: 0 }, { id: 'p2', name: '2', relX: 40, relY: 0 }],
  },
  {
    type: 'emergency_stop', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'Acil Stop Butonu (NC)', subtitle: 'Mantar Kafa Kilitli (Latching)', defaultLabel: 'ES1',
    pins: [{ id: 'p1', name: '1', relX: -40, relY: 0 }, { id: 'p2', name: '2', relX: 40, relY: 0 }],
  },
  {
    type: 'cam_switch', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'Pako Şalter (3 Faz)', subtitle: '0-1 veya 1-0-2 Enversör', defaultLabel: 'QS1',
    defaultProps: { mode: '0-1' },
    pins: THREE_POLE_PINS,
  },
  {
    type: 'jog_4pin', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'JOG Butonu (4 Pin)', subtitle: 'Çift Kontak (1-2 NC / 3-4 NO)', defaultLabel: 'J1',
    pins: [
      { id: 'p1', name: '1', relX: -40, relY: -20 }, { id: 'p2', name: '2', relX: 40, relY: -20 },
      { id: 'p3', name: '3', relX: -40, relY: 20 }, { id: 'p4', name: '4', relX: 40, relY: 20 },
    ],
  },
  {
    type: 'jog_3pin', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'JOG Butonu (3 Pin)', subtitle: 'Ortak Uçlu (COM / NC / NO)', defaultLabel: 'J1',
    pins: [
      { id: 'p1', name: 'COM', relX: -40, relY: -20 },
      { id: 'p2', name: 'NC', relX: 40, relY: -20 },
      { id: 'p3', name: 'NO', relX: 40, relY: 20 },
    ],
  },
  {
    type: 'limit_switch', domain: 'electromechanical', category: 'buttons', modules: EM_ALL,
    title: 'Sınır Anahtarı (Limit Switch)', subtitle: 'Makaralı 3 Pin (COM / NC / NO)', defaultLabel: 'LS1',
    defaultProps: { actuationMode: 'momentary' },
    pins: [
      { id: 'p1', name: 'COM', relX: -40, relY: -20 },
      { id: 'p2', name: 'NC', relX: 40, relY: -20 },
      { id: 'p3', name: 'NO', relX: 40, relY: 20 },
    ],
  },
  {
    type: 'contactor_coil', domain: 'electromechanical', category: 'coils', modules: EM_ALL,
    title: 'Kontaktör Bobini', subtitle: 'A1 / A2 (220V AC)', defaultLabel: 'K1',
    defaultProps: { coilVoltage: 220 },
    pins: [{ id: 'p1', name: 'A1', relX: -40, relY: 0 }, { id: 'p2', name: 'A2', relX: 40, relY: 0 }],
  },
  {
    type: 'timer_coil', domain: 'electromechanical', category: 'coils', modules: EM_ALL,
    title: 'Düz Zaman Rölesi', subtitle: 'Enerjilenince Gecikmeli', defaultLabel: 'T1',
    defaultProps: { delaySec: 3, coilVoltage: 220 },
    pins: [{ id: 'p1', name: 'A1', relX: -40, relY: 0 }, { id: 'p2', name: 'A2', relX: 40, relY: 0 }],
  },
  {
    type: 'timer_tof_coil', domain: 'electromechanical', category: 'coils', modules: EM_ALL,
    title: 'Ters Zaman Rölesi', subtitle: 'Enerji Kesilince Gecikmeli', defaultLabel: 'TF1',
    defaultProps: { delaySec: 3, coilVoltage: 220 },
    pins: [{ id: 'p1', name: 'A1', relX: -40, relY: 0 }, { id: 'p2', name: 'A2', relX: 40, relY: 0 }],
  },
  {
    type: 'contact_no', domain: 'electromechanical', category: 'contacts', modules: EM_ALL,
    title: 'NO Kontak', subtitle: 'Normalde Açık (Bobin/ZR/Termik)', defaultLabel: 'K1',
    pins: [{ id: 'p1', name: '13', relX: -40, relY: 0 }, { id: 'p2', name: '14', relX: 40, relY: 0 }],
  },
  {
    type: 'contact_nc', domain: 'electromechanical', category: 'contacts', modules: EM_ALL,
    title: 'NC Kontak', subtitle: 'Normalde Kapalı (Bobin/ZR/Termik)', defaultLabel: 'K1',
    pins: [{ id: 'p1', name: '21', relX: -40, relY: 0 }, { id: 'p2', name: '22', relX: 40, relY: 0 }],
  },
  {
    type: 'contact_3no', domain: 'electromechanical', category: 'contacts', modules: EM_ALL,
    title: 'Üçlü NO Kontak (3x NO)', subtitle: '3 Faz Güç Kontağı (Açık)', defaultLabel: 'K1',
    pins: THREE_POLE_PINS,
  },
  {
    type: 'contact_3nc', domain: 'electromechanical', category: 'contacts', modules: EM_ALL,
    title: 'Üçlü NC Kontak (3x NC)', subtitle: '3 Faz Güç Kontağı (Kapalı)', defaultLabel: 'K1',
    pins: THREE_POLE_PINS,
  },
  {
    type: 'signal_lamp', domain: 'electromechanical', category: 'active', modules: EM_ALL,
    title: 'Sinyal Lambası (220V)', subtitle: 'Yeşil / Kırmızı / Sarı', defaultLabel: 'H1',
    defaultProps: { color: 'green' },
    pins: [{ id: 'p1', name: 'X1', relX: -40, relY: 0 }, { id: 'p2', name: 'X2', relX: 40, relY: 0 }],
  },
  {
    type: 'buzzer', domain: 'electromechanical', category: 'active', modules: EM_ALL,
    title: 'Sesli İkaz / Buzzer (220V)', subtitle: 'X1 / X2 Sesli Uyarı', defaultLabel: 'BZ1',
    defaultProps: { voltage: 220 },
    pins: [{ id: 'p1', name: 'X1', relX: -40, relY: 0 }, { id: 'p2', name: 'X2', relX: 40, relY: 0 }],
  },
  {
    type: 'motor_3ph', domain: 'electromechanical', category: 'active', modules: EM_ALL,
    title: '3~ Asenkron Motor', subtitle: 'U1 / V1 / W1 (2.2 kW)', defaultLabel: 'MO1',
    defaultProps: { nominalCurrent: 4.8, powerKw: 2.2, cosPhi: 0.83, loadRatio: 1.0, presetId: 'light_medium', hasBrake: true },
    pins: [
      { id: 'p1', name: 'U1', relX: -40, relY: -40 },
      { id: 'p2', name: 'V1', relX: -40, relY: 0 },
      { id: 'p3', name: 'W1', relX: -40, relY: 40 },
    ],
  },
  {
    type: 'motor_3ph_6pin', domain: 'electromechanical', category: 'active', modules: EM_ALL,
    title: '3~ Asenkron Motor (6 Uçlu / Y-Δ)', subtitle: 'U1-V1-W1 / W2-U2-V2 (2.2 kW)', defaultLabel: 'MO1',
    defaultProps: { nominalCurrent: 4.8, powerKw: 2.2, cosPhi: 0.83, loadRatio: 1.0, presetId: 'light_medium', hasBrake: true },
    pins: [
      { id: 'p1', name: 'U1', relX: -40, relY: -60 },
      { id: 'p2', name: 'V1', relX: 0, relY: -60 },
      { id: 'p3', name: 'W1', relX: 40, relY: -60 },
      { id: 'p4', name: 'W2', relX: 60, relY: -40 },
      { id: 'p5', name: 'U2', relX: 60, relY: 0 },
      { id: 'p6', name: 'V2', relX: 60, relY: 40 },
    ],
  },
  {
    type: 'resistor', domain: 'electronics', category: 'passive', modules: [...EM_ALL, ...ELEC_ALL],
    title: 'Direnç', subtitle: 'Yol Verme / Yük Direnci', defaultLabel: 'R1',
    defaultProps: { ohms: 1000, powerW: 500 },
    pins: [{ id: 'p1', name: '1', relX: -40, relY: 0 }, { id: 'p2', name: '2', relX: 40, relY: 0 }],
  },
  {
    type: 'ammeter', domain: 'measurement', category: 'measurement', modules: ALL_MODS,
    title: 'Panel Tipi Ampermetre (A)', subtitle: 'Seri Bağlantı (RMS Akım)', defaultLabel: 'A1',
    pins: [{ id: 'p1', name: '1', relX: -40, relY: 0 }, { id: 'p2', name: '2', relX: 40, relY: 0 }],
  },
  {
    type: 'voltmeter', domain: 'measurement', category: 'measurement', modules: ALL_MODS,
    title: 'Panel Tipi Voltmetre (V)', subtitle: 'Paralel Bağlantı (Gerilim Farkı)', defaultLabel: 'V1',
    pins: [{ id: 'p1', name: '+', relX: -40, relY: 0 }, { id: 'p2', name: '-', relX: 40, relY: 0 }],
  },
  ...ELECTRONICS_PALETTE_ITEMS,
];
