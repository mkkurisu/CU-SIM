// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package elements

import (
	"fmt"

	"github.com/mkkurisu/cu-sim/backend/sim/mna/solver"
)

const (
	currentSourceComplianceV = 100.0
	currentSourceClampG      = 1e3
	currentSourceG           = 1e-12
)

// DCCurrentSource models an independent DC current source with open-circuit safety and +/-100 V compliance clamp.
type DCCurrentSource struct {
	BaseElement
	Current     float64
	ComplianceV float64
	clampState  int8
}

func NewDCCurrentSource(id string, nPos, nNeg int, current float64) *DCCurrentSource {
	return &DCCurrentSource{
		BaseElement: BaseElement{CompID: id, CompType: "dc_current_source", ExtNodes: []int{nPos, nNeg}},
		Current:     current,
		ComplianceV: currentSourceComplianceV,
	}
}

func (s *DCCurrentSource) IsSource() bool { return true }
func (s *DCCurrentSource) SetOpenCircuit(open bool) {
	s.IsOpenCkt = open
	if open {
		s.clampState = 0
	}
}
func (s *DCCurrentSource) ConductiveEdges(map[string]bool) [][2]int {
	if s.IsOpenCkt {
		return nil
	}
	return [][2]int{{s.ExtNodes[0], s.ExtNodes[1]}}
}

func (s *DCCurrentSource) StampLinear(st solver.MatrixStamper, _ *solver.StepContext) {
	if s.clampState != 0 {
		st.StampConductance(s.ExtNodes[0], s.ExtNodes[1], currentSourceClampG)
		return
	}
	st.StampConductance(s.ExtNodes[0], s.ExtNodes[1], currentSourceG)
}

func (s *DCCurrentSource) StampStep(st solver.MatrixStamper, ctx *solver.StepContext) {
	if s.IsOpenCkt {
		return
	}
	vComp := s.ComplianceV
	if vComp <= 0 {
		vComp = currentSourceComplianceV
	}
	if s.clampState > 0 {
		st.StampCurrentSource(s.ExtNodes[1], s.ExtNodes[0], currentSourceClampG*vComp)
		return
	}
	if s.clampState < 0 {
		st.StampCurrentSource(s.ExtNodes[1], s.ExtNodes[0], -currentSourceClampG*vComp)
		return
	}
	st.StampCurrentSource(s.ExtNodes[1], s.ExtNodes[0], s.Current*ctx.SrcScale)
}

func (s *DCCurrentSource) UpdateNR(v []float64, _ []float64, _ *solver.StepContext) bool {
	if s.IsOpenCkt {
		return false
	}
	vComp := s.ComplianceV
	if vComp <= 0 {
		vComp = currentSourceComplianceV
	}
	vd := NodeVolt(v, s.ExtNodes[0]) - NodeVolt(v, s.ExtNodes[1])
	if s.clampState == 0 {
		if s.Current > 0 && vd > vComp {
			s.clampState = 1
			return true
		}
		if s.Current < 0 && vd < -vComp {
			s.clampState = -1
			return true
		}
	} else if s.clampState > 0 {
		if currentSourceClampG*(vComp-vd) > s.Current*1.001 {
			s.clampState = 0
			return true
		}
	} else if s.clampState < 0 {
		if currentSourceClampG*(-vComp-vd) < s.Current*1.001 {
			s.clampState = 0
			return true
		}
	}
	return false
}

func (s *DCCurrentSource) Commit(v []float64, _ []float64, ctx *solver.StepContext) solver.ElementState {
	if s.IsIsol || s.IsOpenCkt {
		return solver.ElementState{ID: s.CompID, Type: s.CompType, NumPins: 2}
	}
	vd := NodeVolt(v, s.ExtNodes[0]) - NodeVolt(v, s.ExtNodes[1])
	vComp := s.ComplianceV
	if vComp <= 0 {
		vComp = currentSourceComplianceV
	}
	var iPass float64
	if s.clampState > 0 {
		iPass = currentSourceClampG * (vd - vComp)
	} else if s.clampState < 0 {
		iPass = currentSourceClampG * (vd + vComp)
	} else {
		iPass = -s.Current + vd*currentSourceG
	}
	cur := displaySourceCurrent(iPass, ctx.Options)
	return solver.ElementState{
		ID: s.CompID, Type: s.CompType, Voltage: vd, Current: cur, Power: vd * cur,
		PinCurrents: [6]float64{iPass, -iPass}, NumPins: 2,
	}
}

func (s *DCCurrentSource) Reset()          { s.clampState = 0 }
func (s *DCCurrentSource) ResetNonLinear() { s.clampState = 0 }
func (s *DCCurrentSource) TopologySignature() string {
	return fmt.Sprintf("IDC:%d:%d", s.ExtNodes[0], s.ExtNodes[1])
}
func (s *DCCurrentSource) StateSignature(map[string]bool) string {
	if s.IsOpenCkt {
		return "O"
	}
	if s.clampState > 0 {
		return "+"
	}
	if s.clampState < 0 {
		return "-"
	}
	return "C"
}
