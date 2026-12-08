import {
  ActivateTab,
  CloseTab,
  ConfigureScenario,
  ExportCanvas,
  ExportScopeCSV,
  GetScopePreRoll,
  LoadProject,
  OpenLoadedTab,
  OpenTab,
  ResetDevice,
  SaveProject,
  ScenarioAction,
  SetComponentInput,
  SetElectronicAssumption,
  SetLowSystemOptimization,
  SetScopeWatch,
  SetSourceCurrentPassive,
  SetSwitchPosition,
  SetTabDirty,
  SimGetSnapshot,
  SimPause,
  SimReset,
  SimSetSpeed,
  SimStart,
  SimStep,
  SyncProject,
  UpdateComponentProp,
} from '../../wailsjs/go/backend/App';
import { EventsOn } from '../../wailsjs/runtime/runtime';
import type { LoadedProject, ModuleId, Project, ScenarioConfig, TickSnapshot } from '../types/circuit';

export const api = {
  openTab: (tabId: string, module: ModuleId): Promise<Project> =>
    OpenTab(tabId, module) as unknown as Promise<Project>,

  openLoadedTab: (tabId: string, project: Project): Promise<TickSnapshot> =>
    OpenLoadedTab(tabId, project as never) as unknown as Promise<TickSnapshot>,

  activateTab: (tabId: string): Promise<TickSnapshot> =>
    ActivateTab(tabId) as unknown as Promise<TickSnapshot>,

  closeTab: (tabId: string): Promise<void> => CloseTab(tabId),

  setLowSystemOptimization: (enabled: boolean): Promise<void> =>
    SetLowSystemOptimization(enabled),

  setScopeWatch: (tabId: string, enabled: boolean, targetKeys: string[]): Promise<void> =>
    SetScopeWatch(tabId, enabled, targetKeys),

  getScopePreRoll: (tabId: string, targetKeys: string[]): Promise<Record<string, import('../types/scope').ScopeSeries> | null> =>
    GetScopePreRoll(tabId, targetKeys) as unknown as Promise<Record<string, import('../types/scope').ScopeSeries> | null>,

  setSourceCurrentPassive: (passive: boolean): Promise<void> =>
    SetSourceCurrentPassive(passive),

  setElectronicAssumption: (mode: 'ideal' | 'realistic'): Promise<void> =>
    SetElectronicAssumption(mode),

  exportScopeCSV: (defaultName: string, content: string): Promise<string> =>
    ExportScopeCSV(defaultName, content),

  setTabDirty: (tabId: string, dirty: boolean): Promise<void> =>
    SetTabDirty(tabId, dirty),

  exportCanvas: (format: 'png' | 'jpg' | 'pdf' | 'svg', dataUrl: string, width: number, height: number): Promise<string> =>
    ExportCanvas(format, dataUrl, width, height),

  saveProject: (tabId: string, project: Project, currentPath: string, saveAs: boolean): Promise<string> =>
    SaveProject(tabId, project as never, currentPath, saveAs),

  loadProject: (): Promise<LoadedProject | null> =>
    LoadProject() as unknown as Promise<LoadedProject | null>,

  syncProject: (tabId: string, project: Project): Promise<TickSnapshot> =>
    SyncProject(tabId, project as never) as unknown as Promise<TickSnapshot>,

  setComponentInput: (tabId: string, id: string, active: boolean): Promise<TickSnapshot> =>
    SetComponentInput(tabId, id, active) as unknown as Promise<TickSnapshot>,

  setSwitchPosition: (tabId: string, id: string, pos: number): Promise<TickSnapshot> =>
    SetSwitchPosition(tabId, id, pos) as unknown as Promise<TickSnapshot>,

  updateComponentProp: (tabId: string, id: string, key: string, value: number): Promise<TickSnapshot> =>
    UpdateComponentProp(tabId, id, key, value) as unknown as Promise<TickSnapshot>,

  resetDevice: (tabId: string, id: string): Promise<TickSnapshot> =>
    ResetDevice(tabId, id) as unknown as Promise<TickSnapshot>,

  simStart: (tabId: string): Promise<TickSnapshot> =>
    SimStart(tabId) as unknown as Promise<TickSnapshot>,

  simPause: (tabId: string): Promise<TickSnapshot> =>
    SimPause(tabId) as unknown as Promise<TickSnapshot>,

  simStep: (tabId: string): Promise<TickSnapshot> =>
    SimStep(tabId) as unknown as Promise<TickSnapshot>,

  simReset: (tabId: string): Promise<TickSnapshot> =>
    SimReset(tabId) as unknown as Promise<TickSnapshot>,

  simSetSpeed: (tabId: string, speed: number): Promise<TickSnapshot> =>
    SimSetSpeed(tabId, speed) as unknown as Promise<TickSnapshot>,

  simGetSnapshot: (tabId: string): Promise<TickSnapshot> =>
    SimGetSnapshot(tabId) as unknown as Promise<TickSnapshot>,

  configureScenario: (tabId: string, cfg: ScenarioConfig): Promise<TickSnapshot> =>
    ConfigureScenario(tabId, cfg as never) as unknown as Promise<TickSnapshot>,

  scenarioAction: (tabId: string, action: string, value = 0): Promise<TickSnapshot> =>
    ScenarioAction(tabId, action, value) as unknown as Promise<TickSnapshot>,

  onSimTick: (cb: (snap: TickSnapshot) => void): (() => void) =>
    EventsOn('sim:tick', (data: unknown) => cb(data as TickSnapshot)),
};
