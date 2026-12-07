export namespace backend {
	
	export class LoadedProject {
	    project: models.Project;
	    path: string;
	
	    static createFrom(source: any = {}) {
	        return new LoadedProject(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.project = this.convertValues(source["project"], models.Project);
	        this.path = source["path"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace models {
	
	export class Pin {
	    id: string;
	    name: string;
	    relX: number;
	    relY: number;
	    nodeId: string;
	    voltage: number;
	    current: number;
	    logicState: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Pin(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.relX = source["relX"];
	        this.relY = source["relY"];
	        this.nodeId = source["nodeId"];
	        this.voltage = source["voltage"];
	        this.current = source["current"];
	        this.logicState = source["logicState"];
	    }
	}
	export class Component {
	    id: string;
	    type: string;
	    domain: string;
	    label: string;
	    x: number;
	    y: number;
	    rotation: number;
	    props: Record<string, any>;
	    pins: Pin[];
	
	    static createFrom(source: any = {}) {
	        return new Component(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.type = source["type"];
	        this.domain = source["domain"];
	        this.label = source["label"];
	        this.x = source["x"];
	        this.y = source["y"];
	        this.rotation = source["rotation"];
	        this.props = source["props"];
	        this.pins = this.convertValues(source["pins"], Pin);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PLCProgram {
	    rungs: any[];
	
	    static createFrom(source: any = {}) {
	        return new PLCProgram(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.rungs = source["rungs"];
	    }
	}
	
	export class PinRuntimeState {
	    voltage: number;
	    current: number;
	    logic: boolean;
	
	    static createFrom(source: any = {}) {
	        return new PinRuntimeState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.voltage = source["voltage"];
	        this.current = source["current"];
	        this.logic = source["logic"];
	    }
	}
	export class Wire {
	    id: string;
	    x1: number;
	    y1: number;
	    x2: number;
	    y2: number;
	
	    static createFrom(source: any = {}) {
	        return new Wire(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.x1 = source["x1"];
	        this.y1 = source["y1"];
	        this.x2 = source["x2"];
	        this.y2 = source["y2"];
	    }
	}
	export class ViewportState {
	    offsetX: number;
	    offsetY: number;
	    zoom: number;
	    gridSize: number;
	
	    static createFrom(source: any = {}) {
	        return new ViewportState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.offsetX = source["offsetX"];
	        this.offsetY = source["offsetY"];
	        this.zoom = source["zoom"];
	        this.gridSize = source["gridSize"];
	    }
	}
	export class ProjectMeta {
	    name: string;
	    module: string;
	    symbolStandard: string;
	    createdAt: string;
	    updatedAt: string;
	
	    static createFrom(source: any = {}) {
	        return new ProjectMeta(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.module = source["module"];
	        this.symbolStandard = source["symbolStandard"];
	        this.createdAt = source["createdAt"];
	        this.updatedAt = source["updatedAt"];
	    }
	}
	export class Project {
	    schemaVersion: string;
	    meta: ProjectMeta;
	    viewport: ViewportState;
	    components: Component[];
	    wires: Wire[];
	    plcProgram?: PLCProgram;
	
	    static createFrom(source: any = {}) {
	        return new Project(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.schemaVersion = source["schemaVersion"];
	        this.meta = this.convertValues(source["meta"], ProjectMeta);
	        this.viewport = this.convertValues(source["viewport"], ViewportState);
	        this.components = this.convertValues(source["components"], Component);
	        this.wires = this.convertValues(source["wires"], Wire);
	        this.plcProgram = this.convertValues(source["plcProgram"], PLCProgram);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class ScenarioConfig {
	    type: string;
	    enabled: boolean;
	    pressEnabled: boolean;
	    useDrainPump: boolean;
	    bindings: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new ScenarioConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.type = source["type"];
	        this.enabled = source["enabled"];
	        this.pressEnabled = source["pressEnabled"];
	        this.useDrainPump = source["useDrainPump"];
	        this.bindings = source["bindings"];
	    }
	}
	export class ScenarioSnapshot {
	    type: string;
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
	    jamLoadRatio: number;
	    activeSensors: Record<string, boolean>;
	    triggeredLabels: Record<string, boolean>;
	
	    static createFrom(source: any = {}) {
	        return new ScenarioSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.type = source["type"];
	        this.enabled = source["enabled"];
	        this.pressEnabled = source["pressEnabled"];
	        this.useDrainPump = source["useDrainPump"];
	        this.bindings = source["bindings"];
	        this.position = source["position"];
	        this.pressPos = source["pressPos"];
	        this.level = source["level"];
	        this.velocity = source["velocity"];
	        this.motor1Dir = source["motor1Dir"];
	        this.motor1Speed = source["motor1Speed"];
	        this.motor2Dir = source["motor2Dir"];
	        this.motor2Speed = source["motor2Speed"];
	        this.motor3Dir = source["motor3Dir"];
	        this.motor3Speed = source["motor3Speed"];
	        this.obstacleActive = source["obstacleActive"];
	        this.drainRate = source["drainRate"];
	        this.lampOn = source["lampOn"];
	        this.buzzerOn = source["buzzerOn"];
	        this.faultActive = source["faultActive"];
	        this.faultKind = source["faultKind"];
	        this.faultMessage = source["faultMessage"];
	        this.jamLoadRatio = source["jamLoadRatio"];
	        this.activeSensors = source["activeSensors"];
	        this.triggeredLabels = source["triggeredLabels"];
	    }
	}
	export class ScopeSample {
	    t: number;
	    v: number;
	    i: number;
	
	    static createFrom(source: any = {}) {
	        return new ScopeSample(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.t = source["t"];
	        this.v = source["v"];
	        this.i = source["i"];
	    }
	}
	export class SemiState {
	    region: string;
	    v1?: number;
	    v2?: number;
	    i1?: number;
	    i2?: number;
	    i3?: number;
	    gm?: number;
	    power?: number;
	    overload?: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SemiState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.region = source["region"];
	        this.v1 = source["v1"];
	        this.v2 = source["v2"];
	        this.i1 = source["i1"];
	        this.i2 = source["i2"];
	        this.i3 = source["i3"];
	        this.gm = source["gm"];
	        this.power = source["power"];
	        this.overload = source["overload"];
	    }
	}
	export class ShortCircuitInfo {
	    active: boolean;
	    message: string;
	    wireIds: string[];
	
	    static createFrom(source: any = {}) {
	        return new ShortCircuitInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.active = source["active"];
	        this.message = source["message"];
	        this.wireIds = source["wireIds"];
	    }
	}
	export class TickSnapshot {
	    tabId?: string;
	    seq?: number;
	    status: string;
	    tick: number;
	    simTime: number;
	    speed: number;
	    warning?: string;
	    pinStates: Record<string, PinRuntimeState>;
	    wireTypes: Record<string, string>;
	    wireNodeIds: Record<string, string>;
	    pinNodeIds: Record<string, Array<string>>;
	    componentStates: Record<string, boolean>;
	    motorDirections: Record<string, number>;
	    motorLastDirections: Record<string, number>;
	    motorSpeeds: Record<string, number>;
	    motorCurrents: Record<string, number>;
	    motorModes: Record<string, string>;
	    timerProgress: Record<string, number>;
	    thermalHeat: Record<string, number>;
	    trippedDevices: Record<string, boolean>;
	    activeWires: Record<string, number>;
	    activeCompPaths: Record<string, Array<number>>;
	    wireCurrents: Record<string, number>;
	    wireVoltages: Record<string, number>;
	    wireCurrentsRms?: Record<string, number>;
	    wireVoltagesRms?: Record<string, number>;
	    componentVoltages?: Record<string, number>;
	    componentCurrents?: Record<string, number>;
	    compVoltagesRms?: Record<string, number>;
	    compCurrentsRms?: Record<string, number>;
	    componentPowers?: Record<string, number>;
	    compPowersAvg?: Record<string, number>;
	    pinVoltages?: Record<string, Array<number>>;
	    ledBrightness?: Record<string, number>;
	    acFrequency?: number;
	    meterValues: Record<string, number>;
	    switchPositions: Record<string, number>;
	    semiStates?: Record<string, SemiState>;
	    scopeSamples?: Record<string, Array<ScopeSample>>;
	    shortCircuit?: ShortCircuitInfo;
	    scenario?: ScenarioSnapshot;
	
	    static createFrom(source: any = {}) {
	        return new TickSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.tabId = source["tabId"];
	        this.seq = source["seq"];
	        this.status = source["status"];
	        this.tick = source["tick"];
	        this.simTime = source["simTime"];
	        this.speed = source["speed"];
	        this.warning = source["warning"];
	        this.pinStates = this.convertValues(source["pinStates"], PinRuntimeState, true);
	        this.wireTypes = source["wireTypes"];
	        this.wireNodeIds = source["wireNodeIds"];
	        this.pinNodeIds = source["pinNodeIds"];
	        this.componentStates = source["componentStates"];
	        this.motorDirections = source["motorDirections"];
	        this.motorLastDirections = source["motorLastDirections"];
	        this.motorSpeeds = source["motorSpeeds"];
	        this.motorCurrents = source["motorCurrents"];
	        this.motorModes = source["motorModes"];
	        this.timerProgress = source["timerProgress"];
	        this.thermalHeat = source["thermalHeat"];
	        this.trippedDevices = source["trippedDevices"];
	        this.activeWires = source["activeWires"];
	        this.activeCompPaths = source["activeCompPaths"];
	        this.wireCurrents = source["wireCurrents"];
	        this.wireVoltages = source["wireVoltages"];
	        this.wireCurrentsRms = source["wireCurrentsRms"];
	        this.wireVoltagesRms = source["wireVoltagesRms"];
	        this.componentVoltages = source["componentVoltages"];
	        this.componentCurrents = source["componentCurrents"];
	        this.compVoltagesRms = source["compVoltagesRms"];
	        this.compCurrentsRms = source["compCurrentsRms"];
	        this.componentPowers = source["componentPowers"];
	        this.compPowersAvg = source["compPowersAvg"];
	        this.pinVoltages = source["pinVoltages"];
	        this.ledBrightness = source["ledBrightness"];
	        this.acFrequency = source["acFrequency"];
	        this.meterValues = source["meterValues"];
	        this.switchPositions = source["switchPositions"];
	        this.semiStates = this.convertValues(source["semiStates"], SemiState, true);
	        this.scopeSamples = this.convertValues(source["scopeSamples"], Array<ScopeSample>, true);
	        this.shortCircuit = this.convertValues(source["shortCircuit"], ShortCircuitInfo);
	        this.scenario = this.convertValues(source["scenario"], ScenarioSnapshot);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

