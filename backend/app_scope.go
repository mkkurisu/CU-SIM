package backend

// SetScopeWatch configures which component/wire targets are buffered for live oscilloscope streaming.
func (a *App) SetScopeWatch(tabID string, enabled bool, targetKeys []string) {
	if ctrl := a.tabs.Get(tabID); ctrl != nil {
		ctrl.SetScopeWatch(enabled, targetKeys)
	}
}
