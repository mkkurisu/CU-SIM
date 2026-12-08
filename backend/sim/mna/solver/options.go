// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

// FidelityMode selects the "Elektronik Simülasyonu Varsayımı" physics fidelity mode.
type FidelityMode string

const (
	// AssumptionIdeal disables parasitic effects (ESR=0, RDC=0, Ig=0, infinite Early voltage)
	// so results align directly with Boylestad / CU-ECAD textbook hand calculations.
	AssumptionIdeal FidelityMode = "ideal"

	// AssumptionRealistic enables SPICE-like physical parasitics (finite diode bulk Rs,
	// MOSFET body diode & lambda, capacitor ESR, inductor RDC, BJT Early voltage) and
	// prepares hooks for high-frequency junction/gate capacitances.
	AssumptionRealistic FidelityMode = "realistic"
)

// IntegrationMethod selects the numerical companion integration scheme for L and C.
type IntegrationMethod string

const (
	// IntegrationBackwardEuler is L-stable and prevents trapezoidal ringing at diode cutoff.
	IntegrationBackwardEuler IntegrationMethod = "backward_euler"

	// IntegrationTrapezoidal offers second-order accuracy for smooth linear reactive circuits.
	IntegrationTrapezoidal IntegrationMethod = "trapezoidal"
)

// ParasiticConfig configures active and extensible Phase 2 parasitic parameters used when
// AssumptionRealistic is selected (or overridden per component).
type ParasiticConfig struct {
	// Active Phase 1 realistic parameters
	EnableFiniteROn      bool
	DefaultDiodeRs       float64 // Default diode bulk series resistance (Ohm)
	EnableBodyDiode      bool
	EnableESR            bool
	DefaultESR           float64 // Default capacitor ESR (Ohm)
	EnableRDC            bool
	DefaultRDC           float64 // Default inductor DC winding resistance (Ohm)
	EnableEarlyEffect    bool
	DefaultEarlyVoltage  float64 // Default BJT forward Early voltage VAF (V)
	DefaultChannelLambda float64 // Default MOSFET channel-length modulation lambda (1/V)

	// Extensible Phase 2 high-frequency parasitic hooks (documented in MNA_STATE.md)
	EnableJunctionCaps bool
	EnableGateCaps     bool
	DefaultGateCapCgs  float64 // MOSFET Cgs (F)
	DefaultGateCapCgd  float64 // MOSFET Cgd (F)
	DefaultGateCapCds  float64 // MOSFET Cds (F)
	DefaultDiodeCj0    float64 // Zero-bias junction capacitance (F)
	DefaultDiodeTt     float64 // Transit time / reverse recovery tau_rr (s)
	DefaultBjtCpi      float64 // BJT base-emitter diffusion/depletion cap (F)
	DefaultBjtCmu      float64 // BJT base-collector Miller cap (F)
}

// SolverOptions configures the MNA solver core and simulation assumption mode.
type SolverOptions struct {
	Assumption           FidelityMode
	Integration          IntegrationMethod
	SourceCurrentPassive bool // false = generator (+ leaves + pin), true = SPICE passive
	DefaultSubDt         float64
	MinSubDt             float64
	MaxSubsteps          int
	MaxNRIter            int
	AbsVoltTol           float64
	EnableGminStepping   bool
	EnableSourceStepping bool
	EnableAdaptiveDt     bool
	Parasitics           ParasiticConfig
}

// DefaultOptions returns recommended SolverOptions for the given FidelityMode.
func DefaultOptions(mode FidelityMode) SolverOptions {
	if mode == "" {
		mode = AssumptionIdeal
	}
	opts := SolverOptions{
		Assumption:           mode,
		Integration:          IntegrationBackwardEuler,
		SourceCurrentPassive: false,
		DefaultSubDt:         100e-6,
		MinSubDt:             0.5e-6,
		MaxSubsteps:          1000,
		MaxNRIter:            100,
		AbsVoltTol:           1e-6,
		EnableGminStepping:   true,
		EnableSourceStepping: true,
		EnableAdaptiveDt:     true,
	}
	if mode == AssumptionRealistic {
		opts.Parasitics = ParasiticConfig{
			EnableFiniteROn:      true,
			DefaultDiodeRs:       0.5,
			EnableBodyDiode:      true,
			EnableESR:            true,
			DefaultESR:           0.1,
			EnableRDC:            true,
			DefaultRDC:           0.5,
			EnableEarlyEffect:    true,
			DefaultEarlyVoltage:  100.0,
			DefaultChannelLambda: 0.01,
		}
	}
	return opts
}

// SemiTelemetry holds live semiconductor operating-point telemetry.
type SemiTelemetry struct {
	Region   string
	V1       float64 // Diode: Vd; BJT: Vbe; FET: Vgs
	V2       float64 // BJT: Vce; FET: Vds
	I1       float64 // Diode: Id; BJT: Ib; FET: Ig
	I2       float64 // BJT: Ic; FET: Id
	I3       float64 // BJT: Ie; FET: Is
	Gm       float64 // Transconductance (S)
	Power    float64 // Instantaneous dissipation (W)
	Overload bool
}

// ElementState holds the solved instantaneous state of a single circuit element.
type ElementState struct {
	ID            string
	Type          string
	Voltage       float64
	Current       float64
	Power         float64
	PinCurrents   [6]float64
	NumPins       int
	Conducting    bool
	LedBrightness float64
	Semi          *SemiTelemetry
	HasSemi       bool
}

// ShortCircuitInfo describes a fatal singular matrix or ideal voltage-source short circuit.
type ShortCircuitInfo struct {
	Active  bool
	Message string
}

// EngineStats tracks LU factorization reuse and convergence diagnostics.
type EngineStats struct {
	FactorCount uint64
	CacheHits   uint64
	LastSubIter int
	LastSubDt   float64
}
