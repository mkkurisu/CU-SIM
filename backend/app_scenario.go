package backend

import "github.com/mkkurisu/cu-sim/backend/models"

// ConfigureScenario updates Virtual Plant scenario type, enabled state, and tag bindings for a tab.
func (a *App) ConfigureScenario(tabID string, cfg models.ScenarioConfig) models.TickSnapshot {
	defer recoverApp("ConfigureScenario")
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.ConfigureScenario(cfg)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}

// ScenarioAction dispatches an interactive Virtual Plant control action to a tab's controller.
func (a *App) ScenarioAction(tabID string, action string, value float64) models.TickSnapshot {
	defer recoverApp("ScenarioAction")
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		return ctrl.ScenarioAction(action, value)
	}
	return models.TickSnapshot{TabID: tabID, Status: models.SimIdle}
}
