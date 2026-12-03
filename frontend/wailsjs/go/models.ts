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
	export class Point {
	    x: number;
	    y: number;
	
	    static createFrom(source: any = {}) {
	        return new Point(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.x = source["x"];
	        this.y = source["y"];
	    }
	}
	export class Wire {
	    id: string;
	    fromComponent: string;
	    fromPin: string;
	    toComponent: string;
	    toPin: string;
	    waypoints: Point[];
	
	    static createFrom(source: any = {}) {
	        return new Wire(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.fromComponent = source["fromComponent"];
	        this.fromPin = source["fromPin"];
	        this.toComponent = source["toComponent"];
	        this.toPin = source["toPin"];
	        this.waypoints = this.convertValues(source["waypoints"], Point);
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
	    createdAt: string;
	    updatedAt: string;
	
	    static createFrom(source: any = {}) {
	        return new ProjectMeta(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.module = source["module"];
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
	
	export class TickSnapshot {
	    status: string;
	    tick: number;
	    simTime: number;
	    speed: number;
	    pinStates: Record<string, PinRuntimeState>;
	
	    static createFrom(source: any = {}) {
	        return new TickSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = source["status"];
	        this.tick = source["tick"];
	        this.simTime = source["simTime"];
	        this.speed = source["speed"];
	        this.pinStates = this.convertValues(source["pinStates"], PinRuntimeState, true);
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

