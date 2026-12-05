package models

// ScenarioConfig describes the active Virtual Plant scenario, options, and tag bindings.
type ScenarioConfig struct {
	Type         string            `json:"type"`
	Enabled      bool              `json:"enabled"`
	PressEnabled bool              `json:"pressEnabled"`
	UseDrainPump bool              `json:"useDrainPump"`
	Bindings     map[string]string `json:"bindings"`
}

// ScenarioSnapshot carries real-time Virtual Plant physical state and faults for 60 FPS rendering.
type ScenarioSnapshot struct {
	Type            string            `json:"type"`
	Enabled         bool              `json:"enabled"`
	PressEnabled    bool              `json:"pressEnabled"`
	UseDrainPump    bool              `json:"useDrainPump"`
	Bindings        map[string]string `json:"bindings"`
	Position        float64           `json:"position"`
	PressPos        float64           `json:"pressPos"`
	Level           float64           `json:"level"`
	Velocity        float64           `json:"velocity"`
	Motor1Dir       int               `json:"motor1Dir"`
	Motor1Speed     float64           `json:"motor1Speed"`
	Motor2Dir       int               `json:"motor2Dir"`
	Motor2Speed     float64           `json:"motor2Speed"`
	Motor3Dir       int               `json:"motor3Dir"`
	Motor3Speed     float64           `json:"motor3Speed"`
	ObstacleActive  bool              `json:"obstacleActive"`
	DrainRate       float64           `json:"drainRate"`
	LampOn          bool              `json:"lampOn"`
	BuzzerOn        bool              `json:"buzzerOn"`
	FaultActive     bool              `json:"faultActive"`
	FaultKind       string            `json:"faultKind"`
	FaultMessage    string            `json:"faultMessage"`
	JamLoadRatio    float64           `json:"jamLoadRatio"`
	ActiveSensors   map[string]bool   `json:"activeSensors"`
	TriggeredLabels map[string]bool   `json:"triggeredLabels"`
}
