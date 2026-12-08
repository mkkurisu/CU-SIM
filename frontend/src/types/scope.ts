export type ScopeTriggerMode = 'free' | 'trigger';
export type ScopeScaleMode = 'auto' | 'max' | 'manual';
export type ScopePlotMode = 'yt' | 'xy_vi' | 'xy_traces';
export type ScopeCoupling = 'dc' | 'ac';

export interface ScopeSample {
  t: number;
  v: number;
  i: number;
}

export interface ScopeSeries {
  t: number[];
  v: number[];
  i: number[];
}

export interface ScopeWindowStats {
  vMin: number;
  vMax: number;
  vAvg: number;
  iMin: number;
  iMax: number;
  iAvg: number;
  pAvg: number;
  count: number;
}

export interface ScopeRingLike {
  readonly capacity: number;
  readonly length: number;
  tAt(idx: number): number;
  vAt(idx: number): number;
  iAt(idx: number): number;
  pAt(idx: number): number;
  firstT(): number | null;
  lastT(): number | null;
  clear(): void;
  push(t: number, v: number, i: number): boolean;
  ingestBatch(incoming: ScopeSample[]): boolean;
  ingestSeries(series: ScopeSeries): boolean;
  prependPreRoll(preRoll: ScopeSample[]): void;
  prependPreRollSeries(series: ScopeSeries): void;
  firstIndexAtOrAfter(targetT: number): number;
  lastIndexAtOrBefore(targetT: number): number;
  lowerBound(targetT: number): number;
  upperBound(targetT: number): number;
  sampleAtTime(targetT: number): { v: number; i: number } | null;
  extractSlice(i0: number, i1: number, maxPoints?: number): ScopeSample[];
  toArray(): ScopeSample[];
  computeWindowStats(i0: number, i1: number): ScopeWindowStats | null;
}

export interface ScopeInfoFlags {
  vRms: boolean;
  vPp: boolean;
  vMaxMin: boolean;
  vAvg: boolean;
  iRms: boolean;
  iMaxMin: boolean;
  iAvg: boolean;
  pAvg: boolean;
  freq: boolean;
  duty: boolean;
  phase: boolean;
  scaleTags: boolean;
}

export interface ScopeTraceItem {
  targetKind: 'component' | 'wire';
  targetId: string;
  label: string;
  vColor: string;
  iColor: string;
  pColor: string;
  showV: boolean;
  showI: boolean;
  showP: boolean;
  ring: ScopeRingLike;
}

export interface ScopeFloatingRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScopeSegment {
  id: string;
  targetKind: 'component' | 'wire';
  targetId: string;
  label: string;
  customLabel?: string;
  color: string;
  msPerDiv: number;
  frozen: boolean;
  followLive?: boolean;
  viewEnd?: number;
  showV?: boolean;
  showI?: boolean;
  showP?: boolean;
  plotMode?: ScopePlotMode;
  triggerMode?: ScopeTriggerMode;
  scaleMode?: ScopeScaleMode;
  coupling?: ScopeCoupling;
  voltPerDiv?: number;
  vOffset?: number;
  lastAutoScaleV?: number;
  manualMaxV?: number;
  manualMaxI?: number;
  manualMaxP?: number;
  peakMaxV?: number;
  peakMaxI?: number;
  peakMaxP?: number;
  info?: ScopeInfoFlags;
  undocked?: boolean;
  floatRect?: ScopeFloatingRect;
  traces: ScopeTraceItem[];
}

export interface ScopeLayoutRow {
  id: string;
  heightPx: number;
  segmentIds: string[];
}

export interface ScopeDefaults {
  msPerDiv: number;
  triggerMode: ScopeTriggerMode;
  scaleMode: ScopeScaleMode;
  coupling: ScopeCoupling;
  manualMaxV: number;
  manualMaxI: number;
  manualMaxP: number;
  showV: boolean;
  showI: boolean;
  showP: boolean;
  info: ScopeInfoFlags;
}

export interface ScopeCanvasTagHit {
  x: number;
  y: number;
  w: number;
  h: number;
  tooltip: string;
  edge: 'top' | 'bottom';
}

export const DEFAULT_SCOPE_INFO: ScopeInfoFlags = {
  vRms: true,
  vPp: true,
  vMaxMin: true,
  vAvg: false,
  iRms: true,
  iMaxMin: true,
  iAvg: false,
  pAvg: true,
  freq: true,
  duty: false,
  phase: false,
  scaleTags: true,
};

export const DEFAULT_SCOPE_DEFAULTS: ScopeDefaults = {
  msPerDiv: 10,
  triggerMode: 'free',
  scaleMode: 'auto',
  coupling: 'dc',
  manualMaxV: 12,
  manualMaxI: 0.05,
  manualMaxP: 1,
  showV: true,
  showI: true,
  showP: false,
  info: { ...DEFAULT_SCOPE_INFO },
};

const SCOPE_DEFAULTS_KEY = 'cu-ecad:scope-defaults:v1';

export function loadScopeDefaults(): ScopeDefaults {
  try {
    const raw = localStorage.getItem(SCOPE_DEFAULTS_KEY);
    if (!raw) return { ...DEFAULT_SCOPE_DEFAULTS, info: { ...DEFAULT_SCOPE_INFO } };
    const p = JSON.parse(raw) as Partial<ScopeDefaults>;
    return {
      msPerDiv: typeof p.msPerDiv === 'number' && p.msPerDiv > 0 ? p.msPerDiv : DEFAULT_SCOPE_DEFAULTS.msPerDiv,
      triggerMode: p.triggerMode === 'trigger' ? 'trigger' : 'free',
      scaleMode: p.scaleMode === 'max' || p.scaleMode === 'manual' ? p.scaleMode : 'auto',
      coupling: p.coupling === 'ac' ? 'ac' : 'dc',
      manualMaxV: typeof p.manualMaxV === 'number' && p.manualMaxV > 0 ? p.manualMaxV : 12,
      manualMaxI: typeof p.manualMaxI === 'number' && p.manualMaxI > 0 ? p.manualMaxI : 0.05,
      manualMaxP: typeof p.manualMaxP === 'number' && p.manualMaxP > 0 ? p.manualMaxP : 1,
      showV: typeof p.showV === 'boolean' ? p.showV : true,
      showI: typeof p.showI === 'boolean' ? p.showI : true,
      showP: typeof p.showP === 'boolean' ? p.showP : false,
      info: { ...DEFAULT_SCOPE_INFO, ...(p.info || {}) },
    };
  } catch {
    return { ...DEFAULT_SCOPE_DEFAULTS, info: { ...DEFAULT_SCOPE_INFO } };
  }
}

export function saveScopeDefaults(d: ScopeDefaults): void {
  try {
    localStorage.setItem(SCOPE_DEFAULTS_KEY, JSON.stringify(d));
  } catch {
    // Ignore storage quota errors.
  }
}
