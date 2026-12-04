import type { Language } from './types/circuit';

interface Labels {
  paletteTab: string;
  slidersTab: string;
  settingsTab: string;
  normTitle: string;
  langTitle: string;
  themeTitle: string;
  darkTheme: string;
  lightTheme: string;
  accentTitle: string;
  currentFlow: string;
  muteSounds: string;
  tc: string;
  to: string;
  statusIdle: string;
  statusRunning: string;
  statusPaused: string;
  statusError: string;
}

const DICT: Record<Language, Labels> = {
  tr: {
    paletteTab: 'Palet',
    slidersTab: 'Sürgüler',
    settingsTab: 'Ayarlar',
    normTitle: 'Sembol Standardı (Norm)',
    langTitle: 'Arayüz Dili',
    themeTitle: 'Görünüm Teması',
    darkTheme: 'Koyu Mod',
    lightTheme: 'Açık Mod',
    accentTitle: 'Vurgu Rengi',
    currentFlow: 'Akım Gösterimi (Hareketli)',
    muteSounds: 'Sesleri Kapat (Mute)',
    tc: 'ZK',
    to: 'ZA',
    statusIdle: 'HAZIR',
    statusRunning: 'ÇALIŞIYOR',
    statusPaused: 'DURAKLATILDI',
    statusError: 'KISA DEVRE!',
  },
  en: {
    paletteTab: 'Palette',
    slidersTab: 'Sliders',
    settingsTab: 'Settings',
    normTitle: 'Symbol Standard',
    langTitle: 'Language',
    themeTitle: 'Theme Mode',
    darkTheme: 'Dark Mode',
    lightTheme: 'Light Mode',
    accentTitle: 'Accent Color',
    currentFlow: 'Current Flow Dots',
    muteSounds: 'Mute Sounds',
    tc: 'TC',
    to: 'TO',
    statusIdle: 'IDLE',
    statusRunning: 'RUNNING',
    statusPaused: 'PAUSED',
    statusError: 'SHORT CIRCUIT!',
  },
};

export function t(lang: Language): Labels {
  return DICT[lang] || DICT.tr;
}
