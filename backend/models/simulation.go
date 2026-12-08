package models

// SimStatus represents the current execution state of the simulation engine.
type SimStatus string

const (
	SimIdle    SimStatus = "idle"
	SimRunning SimStatus = "running"
	SimPaused  SimStatus = "paused"
	SimError   SimStatus = "error"
)

// PinRuntimeState holds computed electrical/logical values for a pin at a tick.
type PinRuntimeState struct {
	Voltage float64 `json:"voltage"`
	Current float64 `json:"current"`
	Logic   bool    `json:"logic"`
}

// ShortCircuitInfo describes an active short-circuit fault detected in the topology.
type ShortCircuitInfo struct {
	Active  bool     `json:"active"`
	Message string   `json:"message"`
	WireIDs []string `json:"wireIds"`
}

// ScopeSample stores a single time-series voltage/current sample for internal simulation buffers.
type ScopeSample struct {
	T float64 `json:"t"`
	V float64 `json:"v"`
	I float64 `json:"i"`
}

// ScopeSeries stores compact flat numeric arrays (t, v, i) for low-overhead IPC streaming.
type ScopeSeries struct {
	T []float64 `json:"t"`
	V []float64 `json:"v"`
	I []float64 `json:"i"`
}

// SemiState holds live semiconductor operating region, terminal quantities, and overload status.
type SemiState struct {
	Region   string  `json:"region"`
	V1       float64 `json:"v1,omitempty"`
	V2       float64 `json:"v2,omitempty"`
	I1       float64 `json:"i1,omitempty"`
	I2       float64 `json:"i2,omitempty"`
	I3       float64 `json:"i3,omitempty"`
	Gm       float64 `json:"gm,omitempty"`
	Power    float64 `json:"power,omitempty"`
	Overload bool    `json:"overload,omitempty"`
}

// TickSnapshot is emitted to the frontend at a throttled rate for 60 FPS rendering.
type TickSnapshot struct {
	TabID               string                     `json:"tabId,omitempty"`
	Seq                 uint64                     `json:"seq,omitempty"`
	Status              SimStatus                  `json:"status"`
	Tick                uint64                     `json:"tick"`
	SimTime             float64                    `json:"simTime"`
	Speed               float64                    `json:"speed"`
	Warning             string                     `json:"warning,omitempty"`
	PinStates           map[string]PinRuntimeState `json:"pinStates"`
	WireTypes           map[string]string          `json:"wireTypes"`
	WireNodeIDs         map[string]string          `json:"wireNodeIds"`
	PinNodeIDs          map[string][]string        `json:"pinNodeIds"`
	ComponentStates     map[string]bool            `json:"componentStates"`
	MotorDirections     map[string]int             `json:"motorDirections"`
	MotorLastDirections map[string]int             `json:"motorLastDirections"`
	MotorSpeeds         map[string]float64         `json:"motorSpeeds"`
	MotorCurrents       map[string]float64         `json:"motorCurrents"`
	MotorModes          map[string]string          `json:"motorModes"`
	TimerProgress       map[string]float64         `json:"timerProgress"`
	ThermalHeat         map[string]float64         `json:"thermalHeat"`
	TrippedDevices      map[string]bool            `json:"trippedDevices"`
	ActiveWires         map[string]int             `json:"activeWires"`
	ActiveCompPaths     map[string][]int           `json:"activeCompPaths"`
	WireCurrents        map[string]float64         `json:"wireCurrents"`
	WireVoltages        map[string]float64         `json:"wireVoltages"`
	WireCurrentsRms     map[string]float64         `json:"wireCurrentsRms,omitempty"`
	WireVoltagesRms     map[string]float64         `json:"wireVoltagesRms,omitempty"`
	ComponentVoltages   map[string]float64         `json:"componentVoltages,omitempty"`
	ComponentCurrents   map[string]float64         `json:"componentCurrents,omitempty"`
	CompVoltagesRms     map[string]float64         `json:"compVoltagesRms,omitempty"`
	CompCurrentsRms     map[string]float64         `json:"compCurrentsRms,omitempty"`
	ComponentPowers     map[string]float64         `json:"componentPowers,omitempty"`
	CompPowersAvg       map[string]float64         `json:"compPowersAvg,omitempty"`
	PinVoltages         map[string][]float64       `json:"pinVoltages,omitempty"`
	LedBrightness       map[string]float64         `json:"ledBrightness,omitempty"`
	AcFrequency         float64                    `json:"acFrequency,omitempty"`
	MeterValues         map[string]float64         `json:"meterValues"`
	SwitchPositions     map[string]int             `json:"switchPositions"`
	SemiStates          map[string]SemiState       `json:"semiStates,omitempty"`
	ScopeData           map[string]ScopeSeries     `json:"scopeData,omitempty"`
	ShortCircuit        *ShortCircuitInfo          `json:"shortCircuit"`
	Scenario            *ScenarioSnapshot          `json:"scenario,omitempty"`
}
