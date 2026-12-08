// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

// DenseStamper stamps MNA equations into pre-allocated dense matrix and RHS buffers.
// Either a or rhs may be nil to perform matrix-only or RHS-only stamping without overhead.
type DenseStamper struct {
	a        []float64
	rhs      []float64
	dim      int
	numNodes int
}

// NewDenseStamper constructs a DenseStamper over buffers of dimension dim.
func NewDenseStamper(a, rhs []float64, dim, numNodes int) *DenseStamper {
	return &DenseStamper{
		a:        a,
		rhs:      rhs,
		dim:      dim,
		numNodes: numNodes,
	}
}

// VSRow returns the 1-based MNA row/column index for voltage source vsIdx (0-based).
func (s *DenseStamper) VSRow(vsIdx int) int {
	return s.numNodes + 1 + vsIdx
}

// StampMatrix adds val to entry (row, col) using 1-based indices (ground <= 0 ignored).
func (s *DenseStamper) StampMatrix(row, col int, val float64) {
	if s.a == nil || row <= 0 || col <= 0 || row > s.dim || col > s.dim || val == 0 {
		return
	}
	s.a[(row-1)*s.dim+(col-1)] += val
}

// StampRightSide adds val to RHS row using 1-based indexing (ground <= 0 ignored).
func (s *DenseStamper) StampRightSide(row int, val float64) {
	if s.rhs == nil || row <= 0 || row > s.dim || val == 0 {
		return
	}
	s.rhs[row-1] += val
}

// StampConductance stamps a conductance g between 1-based nodes n1 and n2.
func (s *DenseStamper) StampConductance(n1, n2 int, g float64) {
	if s.a == nil || g == 0 {
		return
	}
	if n1 > 0 && n1 <= s.dim {
		i := n1 - 1
		s.a[i*s.dim+i] += g
		if n2 > 0 && n2 <= s.dim {
			j := n2 - 1
			s.a[i*s.dim+j] -= g
			s.a[j*s.dim+i] -= g
		}
	}
	if n2 > 0 && n2 <= s.dim {
		j := n2 - 1
		s.a[j*s.dim+j] += g
	}
}

// StampResistor stamps a resistance r between nodes n1 and n2.
func (s *DenseStamper) StampResistor(n1, n2 int, r float64) {
	if r <= 0 {
		return
	}
	s.StampConductance(n1, n2, 1.0/r)
}

// StampCurrentSource stamps an independent current i flowing from nFrom to nTo.
func (s *DenseStamper) StampCurrentSource(nFrom, nTo int, i float64) {
	if s.rhs == nil || i == 0 {
		return
	}
	if nFrom > 0 && nFrom <= s.dim {
		s.rhs[nFrom-1] -= i
	}
	if nTo > 0 && nTo <= s.dim {
		s.rhs[nTo-1] += i
	}
}

// StampVoltageSource stamps branch equations for V[nPos] - V[nNeg] - rInt*I_branch = v.
func (s *DenseStamper) StampVoltageSource(nPos, nNeg, vsIdx int, v, rInt float64) {
	vn := s.VSRow(vsIdx)
	if s.a != nil {
		s.StampMatrix(vn, nPos, 1.0)
		s.StampMatrix(vn, nNeg, -1.0)
		s.StampMatrix(nPos, vn, 1.0)
		s.StampMatrix(nNeg, vn, -1.0)
		if rInt > 0 {
			s.StampMatrix(vn, vn, -rInt)
		}
	}
	if s.rhs != nil && v != 0 {
		s.StampRightSide(vn, v)
	}
}

// UpdateVoltageSource stamps the time-varying voltage v onto branch row vsIdx.
func (s *DenseStamper) UpdateVoltageSource(vsIdx int, v float64) {
	if s.rhs == nil || v == 0 {
		return
	}
	s.StampRightSide(s.VSRow(vsIdx), v)
}

// StampVCCS stamps a voltage-controlled current source: I(cn1->cn2) = g*(V[vn1]-V[vn2]).
func (s *DenseStamper) StampVCCS(cn1, cn2, vn1, vn2 int, g float64) {
	if s.a == nil || g == 0 {
		return
	}
	s.StampMatrix(cn1, vn1, g)
	s.StampMatrix(cn2, vn2, g)
	s.StampMatrix(cn1, vn2, -g)
	s.StampMatrix(cn2, vn1, -g)
}

// StampVCVS stamps a voltage-controlled voltage source term onto branch row vsIdx.
func (s *DenseStamper) StampVCVS(n1, n2 int, coef float64, vsIdx int) {
	if s.a == nil || coef == 0 {
		return
	}
	vn := s.VSRow(vsIdx)
	s.StampMatrix(vn, n1, coef)
	s.StampMatrix(vn, n2, -coef)
}

// StampCCCS stamps a current-controlled current source from n1 to n2 depending on vsIdx.
func (s *DenseStamper) StampCCCS(n1, n2, vsIdx int, gain float64) {
	if s.a == nil || gain == 0 {
		return
	}
	vn := s.VSRow(vsIdx)
	s.StampMatrix(n1, vn, gain)
	s.StampMatrix(n2, vn, -gain)
}
