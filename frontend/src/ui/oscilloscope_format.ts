export function cleanZero(v: number, eps = 1e-12): number {
  return !Number.isFinite(v) || Math.abs(v) < eps ? 0 : v;
}

export function formatFixedClean(v: number, decimals: number): string {
  const s = cleanZero(v).toFixed(decimals);
  return /^-[0.]+$/.test(s) ? s.slice(1) : s;
}

export function formatScopeVolt(v: number): string {
  const n = cleanZero(v, 1e-9);
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${formatFixedClean(n / 1e6, 2)}MV`;
  if (abs >= 1e3) return `${formatFixedClean(n / 1e3, 2)}kV`;
  if (abs > 0 && abs < 0.1) return `${formatFixedClean(n * 1000, 1)}mV`;
  return `${formatFixedClean(n, 2)}V`;
}

export function formatScopeAmp(a: number): string {
  const n = cleanZero(a, 1e-12);
  const abs = Math.abs(n);
  if (abs >= 1e3) return `${formatFixedClean(n / 1e3, 2)}kA`;
  if (abs > 0 && abs < 1e-3) return `${formatFixedClean(n * 1e6, 1)}µA`;
  if (abs > 0 && abs < 1) return `${formatFixedClean(n * 1000, 2)}mA`;
  return `${formatFixedClean(n, 3)}A`;
}

export function formatScopePower(w: number): string {
  const n = cleanZero(w, 1e-12);
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${formatFixedClean(n / 1e6, 2)}MW`;
  if (abs >= 1e3) return `${formatFixedClean(n / 1e3, 2)}kW`;
  if (abs > 0 && abs < 1e-3) return `${formatFixedClean(n * 1e6, 1)}µW`;
  if (abs > 0 && abs < 1) return `${formatFixedClean(n * 1000, 2)}mW`;
  return `${formatFixedClean(n, 2)}W`;
}

export function formatScopeFreq(hz: number | null, isDc = true): string {
  if (hz === null) return isDc ? 'DC' : '-- Hz';
  if (hz >= 1000) return `${formatFixedClean(hz / 1000, 2)}kHz`;
  return `${formatFixedClean(hz, 1)}Hz`;
}

export function formatScopeDuty(pct: number | null): string {
  if (pct === null) return '—';
  return `${formatFixedClean(pct, 1)}%`;
}

export function formatScopePhase(deg: number | null): string {
  if (deg === null) return '—';
  const c = Math.abs(deg) < 0.05 ? 0 : deg;
  const s = formatFixedClean(c, 1);
  return c > 0 ? `+${s}°` : `${s}°`;
}
