// SPDX-License-Identifier: GPL-3.0-or-later
// Based on CircuitJS1 (Paul Falstad and Iain Sharp, pfalstad/circuitjs1, GPL-2.0-or-later;
// reference fork: mkkurisu/circuitjs1-CU-MNA), adapted and improved in pure Go for CU-MNA.

package solver

import (
	"errors"
	"math"
)

// ErrSingularMatrix indicates a singular MNA system (e.g., shorted ideal voltage sources).
var ErrSingularMatrix = errors.New("singular MNA matrix")

const pivotTol = 1e-18

// LUFactor stores an in-place partial-pivoted LU factorization for zero-allocation solves.
type LUFactor struct {
	n     int
	lu    []float64
	piv   []int
	valid bool
}

// Valid reports whether the cached LU factorization is currently usable.
func (f *LUFactor) Valid() bool {
	return f.valid
}

// Invalidate marks the cached LU factorization as stale.
func (f *LUFactor) Invalidate() {
	f.valid = false
}

// Factorize computes an in-place Doolittle/Crout partial-pivoted LU decomposition on row-major a (n x n).
func (f *LUFactor) Factorize(a []float64, n int) error {
	f.valid = false
	if n <= 0 || len(a) < n*n {
		return ErrSingularMatrix
	}

	// Falstad fast-check: reject any all-zero row immediately.
	for i := 0; i < n; i++ {
		row := i * n
		allZero := true
		for j := 0; j < n; j++ {
			if a[row+j] != 0 {
				allZero = false
				break
			}
		}
		if allZero {
			return ErrSingularMatrix
		}
	}

	f.n = n
	if cap(f.lu) < n*n {
		f.lu = make([]float64, n*n)
	} else {
		f.lu = f.lu[:n*n]
	}
	copy(f.lu, a[:n*n])

	if cap(f.piv) < n {
		f.piv = make([]int, n)
	} else {
		f.piv = f.piv[:n]
	}
	for i := 0; i < n; i++ {
		f.piv[i] = i
	}

	lu := f.lu
	for k := 0; k < n; k++ {
		pivRow := k
		maxVal := math.Abs(lu[k*n+k])
		for i := k + 1; i < n; i++ {
			if v := math.Abs(lu[i*n+k]); v > maxVal {
				maxVal = v
				pivRow = i
			}
		}
		if maxVal < pivotTol || math.IsNaN(maxVal) || math.IsInf(maxVal, 0) {
			return ErrSingularMatrix
		}
		if pivRow != k {
			rowK, rowP := k*n, pivRow*n
			for j := 0; j < n; j++ {
				lu[rowK+j], lu[rowP+j] = lu[rowP+j], lu[rowK+j]
			}
			f.piv[k], f.piv[pivRow] = f.piv[pivRow], f.piv[k]
		}
		diag := lu[k*n+k]
		invDiag := 1.0 / diag
		rowK := k * n
		for i := k + 1; i < n; i++ {
			rowI := i * n
			factor := lu[rowI+k] * invDiag
			lu[rowI+k] = factor
			for j := k + 1; j < n; j++ {
				lu[rowI+j] -= factor * lu[rowK+j]
			}
		}
	}

	f.valid = true
	return nil
}

// Solve computes x = A^-1 * rhs using the cached LU factors with zero heap allocations.
func (f *LUFactor) Solve(rhs, out []float64) {
	n := f.n
	lu := f.lu
	for i := 0; i < n; i++ {
		out[i] = rhs[f.piv[i]]
	}
	for i := 1; i < n; i++ {
		sum := out[i]
		row := i * n
		for j := 0; j < i; j++ {
			sum -= lu[row+j] * out[j]
		}
		out[i] = sum
	}
	for i := n - 1; i >= 0; i-- {
		sum := out[i]
		row := i * n
		for j := i + 1; j < n; j++ {
			sum -= lu[row+j] * out[j]
		}
		out[i] = sum / lu[row+i]
	}
}
