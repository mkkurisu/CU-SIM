const STORAGE_KEY = 'cu-ecad:favorites:v1';

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
  } catch {
    return [];
  }
}

export function saveFavorites(list: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors.
  }
}

export function toggleFavorite(list: string[], type: string): string[] {
  const idx = list.indexOf(type);
  const next = idx >= 0 ? list.filter((item) => item !== type) : [...list, type];
  saveFavorites(next);
  return next;
}

export function reorderFavorite(list: string[], fromType: string, toType: string): string[] {
  if (fromType === toType) return list;
  const fromIdx = list.indexOf(fromType);
  const toIdx = list.indexOf(toType);
  if (fromIdx < 0 || toIdx < 0) return list;
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  saveFavorites(next);
  return next;
}
