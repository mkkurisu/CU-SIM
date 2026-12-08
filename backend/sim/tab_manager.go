package sim

import (
	"sync"

	"github.com/mkkurisu/cu-sim/backend/models"
)

// TabManager orchestrates independent simulation controllers per open workspace tab.
// Low-system optimization pauses background tabs on switch; even when disabled,
// IPC tick emits are strictly gated to the currently active tab.
type TabManager struct {
	mu                    sync.Mutex
	tabs                  map[string]*Controller
	activeTabID           string
	lowSystemOptimization bool
	sourceCurrentPassive  bool
	electronicAssumption  string
	emitter               Emitter
}

// NewTabManager creates a TabManager with low-system optimization enabled by default.
func NewTabManager(emitter Emitter) *TabManager {
	return &TabManager{
		tabs:                  make(map[string]*Controller),
		lowSystemOptimization: true,
		electronicAssumption:  "ideal",
		emitter:               emitter,
	}
}

// SetEmitter updates the global event emitter used for active tab broadcasts.
func (m *TabManager) SetEmitter(emitter Emitter) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.emitter = emitter
}

// IsLowSystemOptimization returns whether switching tabs automatically pauses background tabs.
func (m *TabManager) IsLowSystemOptimization() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.lowSystemOptimization
}

// SetLowSystemOptimization updates optimization mode and pauses background tabs when enabled.
func (m *TabManager) SetLowSystemOptimization(enabled bool) {
	var toPause []*Controller
	m.mu.Lock()
	m.lowSystemOptimization = enabled
	if enabled {
		for id, ctrl := range m.tabs {
			if id != m.activeTabID {
				toPause = append(toPause, ctrl)
			}
		}
	}
	m.mu.Unlock()

	for _, ctrl := range toPause {
		ctrl.Pause()
	}
}

// ElectronicAssumption returns the active electronics simulation assumption ("ideal" or "realistic").
func (m *TabManager) ElectronicAssumption() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.electronicAssumption == "realistic" {
		return "realistic"
	}
	return "ideal"
}

// SetElectronicAssumption updates electronics assumption mode on existing and future tabs.
func (m *TabManager) SetElectronicAssumption(mode string) {
	norm := normalizeElectronicAssumption(mode)
	m.mu.Lock()
	m.electronicAssumption = norm
	ctrls := make([]*Controller, 0, len(m.tabs))
	for _, ctrl := range m.tabs {
		ctrls = append(ctrls, ctrl)
	}
	m.mu.Unlock()

	for _, ctrl := range ctrls {
		ctrl.SetElectronicAssumption(norm)
	}
}

// SetSourceCurrentPassive updates source current sign convention on existing and future tabs.
func (m *TabManager) SetSourceCurrentPassive(passive bool) {
	m.mu.Lock()
	m.sourceCurrentPassive = passive
	ctrls := make([]*Controller, 0, len(m.tabs))
	for _, ctrl := range m.tabs {
		ctrls = append(ctrls, ctrl)
	}
	m.mu.Unlock()

	for _, ctrl := range ctrls {
		ctrl.SetSourceCurrentPassive(passive)
	}
}

// OpenTab registers a controller for tabID, loads its project, and activates it.
func (m *TabManager) OpenTab(tabID string, p models.Project) *Controller {
	ctrl := NewController(m.makeTabEmitter(tabID))
	ctrl.SetTabID(tabID)

	var prevCtrl *Controller
	var oldCtrl *Controller
	m.mu.Lock()
	passive := m.sourceCurrentPassive
	assumption := m.electronicAssumption
	oldCtrl = m.tabs[tabID]
	if m.lowSystemOptimization && m.activeTabID != "" && m.activeTabID != tabID {
		prevCtrl = m.tabs[m.activeTabID]
	}
	m.tabs[tabID] = ctrl
	m.activeTabID = tabID
	m.mu.Unlock()

	ctrl.SetSourceCurrentPassive(passive)
	ctrl.SetElectronicAssumption(assumption)

	if oldCtrl != nil {
		oldCtrl.Stop()
	}
	if prevCtrl != nil {
		prevCtrl.Pause()
	}
	ctrl.SetProject(p)
	return ctrl
}

// ActivateTab switches the active tab (empty tabID = Launcher/Start) and returns its snapshot.
func (m *TabManager) ActivateTab(tabID string) (models.TickSnapshot, bool) {
	var prevCtrl *Controller
	var nextCtrl *Controller

	m.mu.Lock()
	prevID := m.activeTabID
	m.activeTabID = tabID
	if m.lowSystemOptimization && prevID != "" && prevID != tabID {
		prevCtrl = m.tabs[prevID]
	}
	if tabID != "" {
		nextCtrl = m.tabs[tabID]
	}
	m.mu.Unlock()

	if prevCtrl != nil {
		prevCtrl.Pause()
	}
	if nextCtrl == nil {
		return models.TickSnapshot{TabID: tabID, Status: models.SimIdle, Speed: 1.0}, false
	}
	return nextCtrl.Snapshot(), true
}

// CloseTab stops the controller for tabID and removes it from the manager.
func (m *TabManager) CloseTab(tabID string) {
	m.mu.Lock()
	ctrl := m.tabs[tabID]
	delete(m.tabs, tabID)
	if m.activeTabID == tabID {
		m.activeTabID = ""
	}
	m.mu.Unlock()

	if ctrl != nil {
		ctrl.Stop()
	}
}

// Get returns the controller for tabID, or the currently active controller when tabID is empty.
func (m *TabManager) Get(tabID string) *Controller {
	m.mu.Lock()
	defer m.mu.Unlock()
	if tabID == "" {
		tabID = m.activeTabID
	}
	return m.tabs[tabID]
}

// StopAll stops all active tab simulation loops on application exit.
func (m *TabManager) StopAll() {
	m.mu.Lock()
	all := make([]*Controller, 0, len(m.tabs))
	for _, c := range m.tabs {
		all = append(all, c)
	}
	m.tabs = make(map[string]*Controller)
	m.activeTabID = ""
	m.mu.Unlock()

	for _, c := range all {
		c.Stop()
	}
}

func (m *TabManager) makeTabEmitter(tabID string) Emitter {
	return func(event string, data any) {
		m.mu.Lock()
		active := m.activeTabID == tabID
		em := m.emitter
		m.mu.Unlock()
		if active && em != nil {
			em(event, data)
		}
	}
}
