import {
  ExportCanvas,
  LoadProject,
  OpenModule,
  ResetDevice,
  SaveProject,
  SetComponentInput,
  SetDirty,
  SetLauncherMode,
  SetSwitchPosition,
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
import type { ModuleId, Project, TickSnapshot } from '../types/circuit';

export const api = {
  openModule: (module: ModuleId): Promise<Project> =>
    OpenModule(module) as unknown as Promise<Project>,

  setLauncherMode: (): Promise<void> => SetLauncherMode(),

  setDirty: (dirty: boolean): Promise<void> => SetDirty(dirty),

  exportCanvas: (format: 'png' | 'jpg' | 'pdf', dataUrl: string, width: number, height: number): Promise<string> =>
    ExportCanvas(format, dataUrl, width, height),

  saveProject: (project: Project): Promise<string> =>
    SaveProject(project as never),

  loadProject: (): Promise<Project | null> =>
    LoadProject() as unknown as Promise<Project | null>,

  syncProject: (project: Project): Promise<TickSnapshot> =>
    SyncProject(project as never) as unknown as Promise<TickSnapshot>,

  setComponentInput: (id: string, active: boolean): Promise<TickSnapshot> =>
    SetComponentInput(id, active) as unknown as Promise<TickSnapshot>,

  setSwitchPosition: (id: string, pos: number): Promise<TickSnapshot> =>
    SetSwitchPosition(id, pos) as unknown as Promise<TickSnapshot>,

  updateComponentProp: (id: string, key: string, value: number): Promise<TickSnapshot> =>
    UpdateComponentProp(id, key, value) as unknown as Promise<TickSnapshot>,

  resetDevice: (id: string): Promise<TickSnapshot> =>
    ResetDevice(id) as unknown as Promise<TickSnapshot>,

  simStart: (): Promise<TickSnapshot> =>
    SimStart() as unknown as Promise<TickSnapshot>,

  simPause: (): Promise<TickSnapshot> =>
    SimPause() as unknown as Promise<TickSnapshot>,

  simStep: (): Promise<TickSnapshot> =>
    SimStep() as unknown as Promise<TickSnapshot>,

  simReset: (): Promise<TickSnapshot> =>
    SimReset() as unknown as Promise<TickSnapshot>,

  simSetSpeed: (speed: number): Promise<TickSnapshot> =>
    SimSetSpeed(speed) as unknown as Promise<TickSnapshot>,

  simGetSnapshot: (): Promise<TickSnapshot> =>
    SimGetSnapshot() as unknown as Promise<TickSnapshot>,

  onSimTick: (cb: (snap: TickSnapshot) => void): (() => void) =>
    EventsOn('sim:tick', (data: unknown) => cb(data as TickSnapshot)),
};
