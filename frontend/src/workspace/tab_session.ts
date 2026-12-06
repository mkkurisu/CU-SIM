import { CanvasState } from '../canvas/state';
import { createInitialTickSnapshot } from '../canvas/state_helpers';
import { Viewport } from '../canvas/viewport';
import type { AppSettings, ModuleId, Project, ScenarioType, ScopeLayoutRow, ScopeSegment, TickSnapshot } from '../types/circuit';

const MODULE_TAB_PREFIX: Record<ModuleId, string> = {
  electromechanical: 'Elektromekanik',
  electronics: 'Elektronik',
  plc: 'Sanal PLC',
  hybrid: 'Hibrit',
  tutorial: 'Eğitim',
};

export interface TabSession {
  id: string;
  title: string;
  moduleId: ModuleId;
  filePath: string;
  state: CanvasState;
  viewport: Viewport;
  scopeSegments: ScopeSegment[];
  scopeLayoutRows: ScopeLayoutRow[];
  scopeOpen: boolean;
  scopeHeightPx: number;
  scopeTriggerMode: 'free' | 'trigger';
  plantOpen: boolean;
  plantWidthPx: number;
  plantScenario: ScenarioType;
  plantPressEnabled: boolean;
  plantUseDrainPump: boolean;
  plantBindings: Record<string, string>;
  elecCtrlOpen: boolean;
  currentFlowScale: number;
  lastSnapshot: TickSnapshot;
}

export function createTabSession(
  id: string,
  title: string,
  moduleId: ModuleId,
  project: Project,
  settings: AppSettings,
  filePath = ''
): TabSession {
  const viewport = new Viewport();
  viewport.loadState(project.viewport);
  const state = new CanvasState(project);
  state.symbolStandard = project.meta.symbolStandard || settings.standard;
  state.settings = { ...settings, standard: state.symbolStandard };
  state.currentFlowScale = 1.0;

  return {
    id,
    title,
    moduleId,
    filePath,
    state,
    viewport,
    scopeSegments: [],
    scopeLayoutRows: [],
    scopeOpen: false,
    scopeHeightPx: 210,
    scopeTriggerMode: 'free',
    plantOpen: false,
    plantWidthPx: 320,
    plantScenario: 'elevator',
    plantPressEnabled: false,
    plantUseDrainPump: false,
    plantBindings: {},
    elecCtrlOpen: true,
    currentFlowScale: 1.0,
    lastSnapshot: { ...createInitialTickSnapshot(), tabId: id },
  };
}

export function nextTabTitle(moduleId: ModuleId, sessions: TabSession[]): string {
  const prefix = MODULE_TAB_PREFIX[moduleId] || 'Proje';
  const used = new Set(sessions.map((s) => s.title));
  let idx = 1;
  while (used.has(`${prefix} ${idx}`)) idx++;
  return `${prefix} ${idx}`;
}

export function titleFromPath(path: string, fallback: string): string {
  const base = path.split(/[/\\]/).pop() || '';
  const stripped = base.replace(/\.(cuecad|json)$/i, '').trim();
  return stripped || fallback;
}
