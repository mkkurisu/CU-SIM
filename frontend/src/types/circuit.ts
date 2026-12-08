import type {
  ScopeCanvasTagHit,
  ScopeCoupling,
  ScopeDefaults,
  ScopeFloatingRect,
  ScopeInfoFlags,
  ScopeLayoutRow,
  ScopeSample,
  ScopeScaleMode,
  ScopeSegment,
  ScopeSeries,
  ScopeTraceItem,
  ScopeTriggerMode,
} from './scope';

export type {
  ScopeCanvasTagHit,
  ScopeCoupling,
  ScopeDefaults,
  ScopeFloatingRect,
  ScopeInfoFlags,
  ScopeLayoutRow,
  ScopeSample,
  ScopeScaleMode,
  ScopeSegment,
  ScopeSeries,
  ScopeTraceItem,
  ScopeTriggerMode,
};

export type ModuleId =
  | 'electromechanical'
  | 'electronics'
  | 'plc'
  | 'hybrid'
  | 'tutorial';

export type SymbolStandard = 'ANSI' | 'DIN' | 'IEC';
export type ToolMode = 'select' | 'wire' | 'text';
export type ThemeMode = 'dark' | 'light';
export type Language = 'tr' | 'en';
export type ElectronicAssumption = 'ideal' | 'realistic';

export type PaletteCategory =
  | 'all'
  | 'favorites'
  | 'sources'
  | 'buttons'
  | 'coils'
  | 'contacts'
  | 'protection'
  | 'passive'
  | 'active'
  | 'power'
  | 'analog'
  | 'transformers'
  | 'measurement';

export interface AppSettings {
  standard: SymbolStandard;
  language: Language;
  theme: ThemeMode;
  accent: string;
  showCurrentFlow: boolean;
  voltageColoring: boolean;
  electronicAssumption: ElectronicAssumption;
  sourceCurrentDirection: 'generator' | 'passive';
  muted: boolean;
  lowSystemOptimization: boolean;
}

export interface PinnedSliderEntry {
  key: string;
  min?: number;
  max?: number;
}

export interface LoadedProject {
  project: Project;
  path: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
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
  x1: number;
  y1: number;
  x2: number;
  y2: number;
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
  symbolStandard?: SymbolStandard;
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

export type SimStatus = 'idle' | 'running' | 'paused' | 'error';

export interface PinRuntimeState {
  voltage: number;
  current: number;
  logic: boolean;
}

export type ScenarioType = 'elevator' | 'conveyor' | 'gate' | 'water_tank';

export interface ScenarioConfig {
  type: ScenarioType;
  enabled: boolean;
  pressEnabled: boolean;
  useDrainPump: boolean;
  bindings: Record<string, string>;
}

export interface ScenarioSnapshot {
  type: ScenarioType;
  enabled: boolean;
  pressEnabled: boolean;
  useDrainPump: boolean;
  bindings: Record<string, string>;
  position: number;
  pressPos: number;
  level: number;
  velocity: number;
  motor1Dir: number;
  motor1Speed: number;
  motor2Dir: number;
  motor2Speed: number;
  motor3Dir: number;
  motor3Speed: number;
  obstacleActive: boolean;
  drainRate: number;
  lampOn: boolean;
  buzzerOn: boolean;
  faultActive: boolean;
  faultKind: string;
  faultMessage: string;
  jamLoadRatio?: number;
  activeSensors: Record<string, boolean>;
  triggeredLabels: Record<string, boolean>;
}

export interface ShortCircuitInfo {
  active: boolean;
  message: string;
  wireIds: string[];
}

export interface SemiState {
  region: string;
  v1?: number;
  v2?: number;
  i1?: number;
  i2?: number;
  i3?: number;
  gm?: number;
  power?: number;
  overload?: boolean;
}

export interface TickSnapshot {
  tabId?: string;
  seq?: number;
  status: SimStatus;
  tick: number;
  simTime: number;
  speed: number;
  warning?: string;
  pinStates: Record<string, PinRuntimeState>;
  wireTypes: Record<string, string>;
  wireNodeIds?: Record<string, string>;
  pinNodeIds?: Record<string, string[]>;
  componentStates: Record<string, boolean>;
  motorDirections?: Record<string, -1 | 0 | 1>;
  motorLastDirections?: Record<string, -1 | 0 | 1>;
  motorSpeeds?: Record<string, number>;
  motorCurrents?: Record<string, number>;
  motorModes?: Record<string, string>;
  timerProgress?: Record<string, number>;
  thermalHeat?: Record<string, number>;
  trippedDevices?: Record<string, boolean>;
  activeWires?: Record<string, number>;
  activeCompPaths?: Record<string, number[]>;
  wireCurrents?: Record<string, number>;
  wireVoltages?: Record<string, number>;
  wireCurrentsRms?: Record<string, number>;
  wireVoltagesRms?: Record<string, number>;
  componentVoltages?: Record<string, number>;
  componentCurrents?: Record<string, number>;
  compVoltagesRms?: Record<string, number>;
  compCurrentsRms?: Record<string, number>;
  componentPowers?: Record<string, number>;
  compPowersAvg?: Record<string, number>;
  pinVoltages?: Record<string, number[]>;
  ledBrightness?: Record<string, number>;
  acFrequency?: number;
  meterValues?: Record<string, number>;
  switchPositions?: Record<string, number>;
  semiStates?: Record<string, SemiState>;
  scopeData?: Record<string, ScopeSeries>;
  shortCircuit: ShortCircuitInfo | null;
  scenario?: ScenarioSnapshot;
}

export interface PaletteItem {
  type: string;
  domain: string;
  category: PaletteCategory;
  modules: ModuleId[];
  title: string;
  subtitle: string;
  defaultLabel: string;
  fixedLabel?: boolean;
  defaultProps?: Record<string, unknown>;
  pins: Array<{ id: string; name: string; relX: number; relY: number }>;
}
