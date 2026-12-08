export const SEC_PER_DIV_STEPS = [
  0.0001, 0.0002, 0.0005,
  0.001, 0.002, 0.005,
  0.01, 0.02, 0.05,
  0.1, 0.2, 0.5,
] as const;

export const MS_PER_DIV_STEPS = SEC_PER_DIV_STEPS.map((s) => +(s * 1000).toPrecision(6));

export const VOLT_PER_DIV_STEPS = [
  0.01, 0.02, 0.05,
  0.1, 0.2, 0.5,
  1, 2, 5,
  10, 20, 50,
  100, 200, 500,
] as const;

// 4 vertical divisions total in graticule -> ±2 divisions around center.
export const VERTICAL_HALF_DIVS = 2;

export function nearestLogStep(steps: readonly number[], value: number): number {
  const safeVal = Math.max(steps[0], value);
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < steps.length; i++) {
    const d = Math.abs(Math.log10(steps[i]) - Math.log10(safeVal));
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function stepMsPerDiv(currentMs: number, dir: -1 | 1): number {
  const idx = nearestLogStep(MS_PER_DIV_STEPS, currentMs);
  const next = Math.min(MS_PER_DIV_STEPS.length - 1, Math.max(0, idx + dir));
  return MS_PER_DIV_STEPS[next];
}

export function nearestVoltPerDiv(vDiv: number): number {
  return VOLT_PER_DIV_STEPS[nearestLogStep(VOLT_PER_DIV_STEPS, vDiv)];
}

export function stepVoltPerDiv(currentVDiv: number, dir: -1 | 1): number {
  const idx = nearestLogStep(VOLT_PER_DIV_STEPS, currentVDiv);
  const next = Math.min(VOLT_PER_DIV_STEPS.length - 1, Math.max(0, idx + dir));
  return VOLT_PER_DIV_STEPS[next];
}

export function formatSecPerDiv(msPerDiv: number): string {
  const snapped = MS_PER_DIV_STEPS[nearestLogStep(MS_PER_DIV_STEPS, msPerDiv)];
  const val = Math.abs(msPerDiv - snapped) < snapped * 0.02 ? snapped : msPerDiv;
  if (val < 1) return `${Math.round(val * 1000)}µs/div`;
  return `${Number(val.toFixed(2))}ms/div`;
}

export function formatVoltPerDiv(vDiv: number): string {
  if (vDiv < 1) return `${Math.round(vDiv * 1000)}mV/div`;
  return `${Number(vDiv.toFixed(2))}V/div`;
}

export function computeAcCenteredValue(v: number, vAvg: number): number {
  return v - vAvg;
}
