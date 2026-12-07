package mna

// SetSourceCurrentPassive switches whether independent sources report current in
// SPICE passive convention (entering + pin) or generator convention (leaving + pin, default).
func (e *Engine) SetSourceCurrentPassive(passive bool) {
	e.mu.Lock()
	if e.sourceCurrentPassive != passive {
		e.sourceCurrentPassive = passive
		e.stats.clear()
	}
	e.mu.Unlock()
}

// SourceCurrentPassive reports whether independent sources use SPICE passive sign convention.
func (e *Engine) SourceCurrentPassive() bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.sourceCurrentPassive
}

func (e *Engine) displayCompCurrent(el Elem) float64 {
	if !e.sourceCurrentPassive && isSourceCompType(el.compType) {
		return -el.curInst
	}
	return el.curInst
}

func (e *Engine) displayCompPower(el Elem) float64 {
	return el.voltInst * e.displayCompCurrent(el)
}
