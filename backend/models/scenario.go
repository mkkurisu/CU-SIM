package models

// ScenarioConfig describes the active Virtual Plant scenario and tag bindings.
type ScenarioConfig struct {
	Type     string            `json:"type"`
	Enabled  bool              `json:"enabled"`
	Bindings map[string]string `json:"bindings"`
}

// ScenarioSnapshot carries real-time Virtual Plant physical state for 60 FPS rendering.
type ScenarioSnapshot struct {
	Type            string            `json:"type"`
	Enabled         bool              `json:"enabled"`
	Bindings        map[string]string `json:"bindings"`
	Position        float64           `json:"position"`
	Level           float64           `json:"level"`
	Velocity        float64           `json:"velocity"`
	Motor1Dir       int               `json:"motor1Dir"`
	Motor1Speed     float64           `json:"motor1Speed"`
	Motor2Speed     float64           `json:"motor2Speed"`
	ObstacleActive  bool              `json:"obstacleActive"`
	DrainRate       float64           `json:"drainRate"`
	LampOn          bool              `json:"lampOn"`
	BuzzerOn        bool              `json:"buzzerOn"`
	ActiveSensors   map[string]bool   `json:"activeSensors"`
	TriggeredLabels map[string]bool   `json:"triggeredLabels"`
}
