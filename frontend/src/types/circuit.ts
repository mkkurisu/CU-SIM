export type ModuleId =
  | 'electromechanical'
  | 'electronics'
  | 'plc'
  | 'hybrid'
  | 'tutorial';

export interface Point {
  x: number;
  y: number;
}

export interface Pin {
  id: string;
  name: string;
  relX: number;
  relY: number;
  nodeId: string;
  voltage: number;
  current: number;
  logicState: boolean;
}

export interface Component {
  id: string;
  type: string;
  domain: string;
  label: string;
  x: number;
  y: number;
  rotation: number;
  props: Record<string, unknown>;
  pins: Pin[];
}

export interface Wire {
  id: string;
  fromComponent: string;
  fromPin: string;
  toComponent: string;
  toPin: string;
  waypoints: Point[];
}

export interface ViewportState {
  offsetX: number;
  offsetY: number;
  zoom: number;
  gridSize: number;
}

export interface ProjectMeta {
  name: string;
  module: string;
  createdAt: string;
  updatedAt: string;
}

export interface PLCProgram {
  rungs: unknown[];
}

export interface Project {
  schemaVersion: string;
  meta: ProjectMeta;
  viewport: ViewportState;
  components: Component[];
  wires: Wire[];
  plcProgram: PLCProgram | null;
}

export type SimStatus = 'idle' | 'running' | 'paused';

export interface PinRuntimeState {
  voltage: number;
  current: number;
  logic: boolean;
}

export interface TickSnapshot {
  status: SimStatus;
  tick: number;
  simTime: number;
  speed: number;
  pinStates: Record<string, PinRuntimeState>;
}

export interface PaletteItem {
  type: string;
  domain: string;
  title: string;
  subtitle: string;
  defaultLabel: string;
  pins: Array<{ id: string; name: string; relX: number; relY: number }>;
}
