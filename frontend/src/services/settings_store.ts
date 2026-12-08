import type { AppSettings } from '../types/circuit';

const STORAGE_KEY = 'cu-ecad:settings:v1';

export const DEFAULT_SETTINGS: AppSettings = {
  standard: 'ANSI',
  language: 'tr',
  theme: 'dark',
  accent: '#38bdf8',
  showCurrentFlow: false,
  voltageColoring: true,
  electronicAssumption: 'ideal',
  sourceCurrentDirection: 'generator',
  muted: false,
  lowSystemOptimization: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      standard:
        parsed.standard === 'DIN' || parsed.standard === 'IEC' ? parsed.standard : DEFAULT_SETTINGS.standard,
      language: parsed.language === 'en' ? 'en' : 'tr',
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      accent: typeof parsed.accent === 'string' && parsed.accent ? parsed.accent : DEFAULT_SETTINGS.accent,
      showCurrentFlow: Boolean(parsed.showCurrentFlow),
      voltageColoring:
        typeof parsed.voltageColoring === 'boolean'
          ? parsed.voltageColoring
          : DEFAULT_SETTINGS.voltageColoring,
      electronicAssumption: parsed.electronicAssumption === 'realistic' ? 'realistic' : 'ideal',
      sourceCurrentDirection: parsed.sourceCurrentDirection === 'passive' ? 'passive' : 'generator',
      muted: Boolean(parsed.muted),
      lowSystemOptimization:
        typeof parsed.lowSystemOptimization === 'boolean'
          ? parsed.lowSystemOptimization
          : DEFAULT_SETTINGS.lowSystemOptimization,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors.
  }
}
