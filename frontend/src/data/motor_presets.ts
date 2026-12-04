export interface MotorPreset {
  id: string;
  label: string;
  application: string;
  powerKw: number;
  nominalCurrent: number;
  cosPhi: number;
  protectionNote: string;
}

export const MOTOR_PRESETS: MotorPreset[] = [
  {
    id: 'very_light',
    label: 'Çok Hafif — Küçük Atölye Zımpara / Sütunlu Matkap (0.75 kW)',
    application: 'Küçük Atölye Zımpara / Sütunlu Matkap',
    powerKw: 0.75,
    nominalCurrent: 1.8,
    cosPhi: 0.78,
    protectionNote: '6A B veya C Tipi Sigorta',
  },
  {
    id: 'light',
    label: 'Hafif — Apartman Hidrofor / Sirkülasyon Pompası (1.5 kW)',
    application: 'Apartman Hidrofor / Sirkülasyon Pompası',
    powerKw: 1.5,
    nominalCurrent: 3.4,
    cosPhi: 0.81,
    protectionNote: '10A B veya C Tipi Sigorta',
  },
  {
    id: 'light_medium',
    label: 'Hafif-Orta — Konveyör Bant / Havalandırma Fanı (2.2 kW)',
    application: 'Konveyör Bant / Havalandırma Fanı',
    powerKw: 2.2,
    nominalCurrent: 4.8,
    cosPhi: 0.83,
    protectionNote: '10A C Tipi Sigorta',
  },
  {
    id: 'medium',
    label: 'Orta — Sanayi Tipi Pistonlu Kompresör / Torna (4.0 kW)',
    application: 'Sanayi Tipi Pistonlu Kompresör / Torna',
    powerKw: 4.0,
    nominalCurrent: 8.4,
    cosPhi: 0.84,
    protectionNote: '16A C Tipi + Class 10A Termik',
  },
  {
    id: 'medium_heavy',
    label: 'Orta-Ağır — Marangozhane Şerit Testere / Mikser (7.5 kW)',
    application: 'Marangozhane Şerit Testere / Mikser',
    powerKw: 7.5,
    nominalCurrent: 15.2,
    cosPhi: 0.85,
    protectionNote: '25A C Tipi (veya Y-Δ Yol Verme)',
  },
  {
    id: 'heavy',
    label: 'Ağır — Endüstriyel Santrifüj Pompa / Büyük Fan (11.0 kW)',
    application: 'Endüstriyel Santrifüj Pompa / Büyük Fan',
    powerKw: 11.0,
    nominalCurrent: 21.5,
    cosPhi: 0.86,
    protectionNote: 'Yıldız-Üçgen + 32A C Tipi + Class 20',
  },
  {
    id: 'very_heavy',
    label: 'Çok Ağır — Taş Kırma (Konkasör) / Ağır Pres Makinesi (18.5 kW)',
    application: 'Taş Kırma (Konkasör) / Ağır Pres Makinesi',
    powerKw: 18.5,
    nominalCurrent: 35.0,
    cosPhi: 0.87,
    protectionNote: 'Yıldız-Üçgen + 50A C/D Tipi + Class 20/30',
  },
];

export function findMotorPreset(id: unknown): MotorPreset | undefined {
  if (typeof id !== 'string' || !id) return undefined;
  return MOTOR_PRESETS.find((p) => p.id === id);
}
