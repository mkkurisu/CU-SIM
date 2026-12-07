import type { ModuleId } from '../types/circuit';

const LEGACY_STORAGE_KEY = 'cu-ecad:favorites:v1';
const STORAGE_KEY = 'cu-ecad:favorites:v2';

type FavoritesByMode = Partial<Record<ModuleId, string[]>>;

let legacyCleared = false;

function clearLegacyFavoritesOnce(): void {
  if (legacyCleared) return;
  legacyCleared = true;
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage quota / security errors.
  }
}

function readStore(): FavoritesByMode {
  clearLegacyFavoritesOnce();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: FavoritesByMode = {};
    for (const [mode, val] of Object.entries(parsed)) {
      if (!Array.isArray(val)) continue;
      const clean = Array.from(new Set(val.filter((x): x is string => typeof x === 'string' && x.length > 0)));
      out[mode as ModuleId] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

function writeStore(store: FavoritesByMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadFavorites(mode: ModuleId): string[] {
  const store = readStore();
  return [...(store[mode] ?? [])];
}

export function saveFavorites(mode: ModuleId, list: string[]): void {
  const store = readStore();
  store[mode] = Array.from(new Set(list.filter((x) => typeof x === 'string' && x.length > 0)));
  writeStore(store);
}

export function toggleFavorite(mode: ModuleId, list: string[], type: string): string[] {
  const idx = list.indexOf(type);
  const next = idx >= 0 ? list.filter((item) => item !== type) : [...list, type];
  saveFavorites(mode, next);
  return next;
}

export function reorderFavorite(mode: ModuleId, list: string[], fromType: string, toType: string): string[] {
  if (fromType === toType) return list;
  const fromIdx = list.indexOf(fromType);
  const toIdx = list.indexOf(toType);
  if (fromIdx < 0 || toIdx < 0) return list;
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  saveFavorites(mode, next);
  return next;
}
