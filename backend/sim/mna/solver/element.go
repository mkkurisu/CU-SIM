// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

// MatrixStamper provides Falstad-compatible MNA matrix and RHS stamping primitives.
// Node indices are 1-based; index <= 0 denotes the ground reference (row/col omitted).
type MatrixStamper interface {
	StampMatrix(row, col int, val float64)
	StampRightSide(row int, val float64)
	StampConductance(n1, n2 int, g float64)
	StampResistor(n1, n2 int, r float64)
	StampCurrentSource(nFrom, nTo int, i float64)
	StampVoltageSource(nPos, nNeg, vsIdx int, v, rInt float64)
	UpdateVoltageSource(vsIdx int, v float64)
	StampVCCS(cn1, cn2, vn1, vn2 int, g float64)
	StampVCVS(n1, n2 int, coef float64, vsIdx int)
	StampCCCS(n1, n2, vsIdx int, gain float64)
	VSRow(vsIdx int) int
}

// StepContext carries per-substep and per-iteration parameters passed to elements.
type StepContext struct {
	Time            float64
	Dt              float64
	SrcScale        float64
	GminBoost       float64
	SubIter         int
	IsDC            bool
	UpdateCompanion bool
	Options         SolverOptions
	Inputs          map[string]bool
	Converged       bool
}

// Element defines the contract every circuit component must implement for MNA solving.
type Element interface {
	ID() string
	Type() string
	Nodes() []int
	InternalNodeCount() int
	SetInternalNodes(nodes []int)
	VoltageSourceCount() int
	SetVoltageSourceBase(base int)

	IsNonLinear() bool
	IsSource() bool
	IsIdealVoltageSource() bool
	MaxFreq() float64
	ReactiveValues() (cap, ind float64)

	ConductiveEdges(inputs map[string]bool) [][2]int
	IsFETGateAnchor() (gateNode, sourceNode int, ok bool)
	IsOpenableDiode() bool

	Isolated() bool
	SetIsolated(isolated bool)
	SetOpenPin(open bool)
	SetOpenCircuit(open bool)

	// StampLinear populates static matrix entries (and optional initial DC RHS).
	StampLinear(s MatrixStamper, ctx *StepContext)
	// StartIteration prepares companion history values at the start of a substep.
	StartIteration(v []float64, ctx *StepContext)
	// StampStep stamps time-varying RHS and linearized nonlinear Jacobian/RHS at current operating point.
	StampStep(s MatrixStamper, ctx *StepContext)
	// UpdateNR checks Newton-Raphson convergence against solved node voltages and updates operating point.
	// Returns true when another Newton iteration is required.
	UpdateNR(v []float64, branchI []float64, ctx *StepContext) bool
	// Commit finalizes companion memory (when ctx.UpdateCompanion is true) and computes telemetry.
	Commit(v []float64, branchI []float64, ctx *StepContext) ElementState

	Reset()
	ResetNonLinear()
	SaveMemory() any
	RestoreMemory(mem any)

	TopologySignature() string
	StateSignature(inputs map[string]bool) string
	PWMStateBit(t, dt float64) (isPWM bool, high bool)
}
