import type { Language } from './types/circuit';

export interface Labels {
  startTab: string;
  paletteTab: string;
  slidersTab: string;
  fileMenu: string;
  simMenu: string;
  settingsBtn: string;
  openFile: string;
  saveFile: string;
  saveAsFile: string;
  exportFile: string;
  simSpeed: string;
  normTitle: string;
  langTitle: string;
  themeTitle: string;
  darkTheme: string;
  lightTheme: string;
  accentTitle: string;
  currentFlow: string;
  voltageColoring: string;
  electronicAssumption: string;
  sourceCurrentDir: string;
  muteSounds: string;
  lowSysOpt: string;
  catGeneral: string;
  catAppearance: string;
  catSimPerf: string;
  catShortcuts: string;
  searchSettings: string;
  versionLabel: string;
  selectTool: string;
  wireTool: string;
  undoBtn: string;
  redoBtn: string;
  startSim: string;
  pauseSim: string;
  stepSim: string;
  resetSim: string;
  favoritesCat: string;
  tc: string;
  to: string;
  statusIdle: string;
  statusRunning: string;
  statusPaused: string;
  statusError: string;
}

const DICT: Record<Language, Labels> = {
  tr: {
    startTab: 'Başlangıç',
    paletteTab: 'Eleman Paleti',
    slidersTab: 'Sürgüler',
    fileMenu: 'Dosya',
    simMenu: 'Simülasyon',
    settingsBtn: 'Ayarlar',
    openFile: 'Aç (.cuecad)',
    saveFile: 'Kaydet',
    saveAsFile: 'Farklı Kaydet',
    exportFile: 'Dışa Aktar',
    simSpeed: 'Simülasyon Hızı',
    normTitle: 'Sembol Standardı',
    langTitle: 'Arayüz Dili',
    themeTitle: 'Tema',
    darkTheme: 'Koyu',
    lightTheme: 'Açık',
    accentTitle: 'Vurgu Rengi',
    currentFlow: 'Akım Gösterimi',
    voltageColoring: 'Gerilim Renklendirme (Elektronik)',
    electronicAssumption: 'Elektronik Simülasyonu Varsayımı',
    sourceCurrentDir: 'Kaynak Akım Yönü (Üreteç + / SPICE Pasif -)',
    muteSounds: 'Sesleri Kapat (Mute)',
    lowSysOpt: 'Düşük Sistem Optimizasyonu',
    catGeneral: 'Genel',
    catAppearance: 'Görünüm',
    catSimPerf: 'Simülasyon & Performans',
    catShortcuts: 'Kısayollar',
    searchSettings: 'Ayarlarda ara...',
    versionLabel: 'Versiyon',
    selectTool: 'Seçim',
    wireTool: 'Kablo (W)',
    undoBtn: 'Geri Al',
    redoBtn: 'İleri Al',
    startSim: 'Başlat',
    pauseSim: 'Duraklat',
    stepSim: 'Adım',
    resetSim: 'Sıfırla',
    favoritesCat: '★ Favoriler',
    tc: 'ZK',
    to: 'ZA',
    statusIdle: 'HAZIR',
    statusRunning: 'ÇALIŞIYOR',
    statusPaused: 'DURAKLATILDI',
    statusError: 'KISA DEVRE!',
  },
  en: {
    startTab: 'Start',
    paletteTab: 'Palette',
    slidersTab: 'Sliders',
    fileMenu: 'File',
    simMenu: 'Simulation',
    settingsBtn: 'Settings',
    openFile: 'Open (.cuecad)',
    saveFile: 'Save',
    saveAsFile: 'Save As',
    exportFile: 'Export',
    simSpeed: 'Simulation Speed',
    normTitle: 'Symbol Standard',
    langTitle: 'Language',
    themeTitle: 'Theme',
    darkTheme: 'Dark',
    lightTheme: 'Light',
    accentTitle: 'Accent Color',
    currentFlow: 'Current Flow',
    voltageColoring: 'Voltage Coloring (Electronics)',
    electronicAssumption: 'Electronics Simulation Assumption',
    sourceCurrentDir: 'Source Current Direction (Generator + / SPICE Passive -)',
    muteSounds: 'Mute Sounds',
    lowSysOpt: 'Low System Optimization',
    catGeneral: 'General',
    catAppearance: 'Appearance',
    catSimPerf: 'Simulation & Performance',
    catShortcuts: 'Shortcuts',
    searchSettings: 'Search settings...',
    versionLabel: 'Version',
    selectTool: 'Select',
    wireTool: 'Wire (W)',
    undoBtn: 'Undo',
    redoBtn: 'Redo',
    startSim: 'Start',
    pauseSim: 'Pause',
    stepSim: 'Step',
    resetSim: 'Reset',
    favoritesCat: '★ Favorites',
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
