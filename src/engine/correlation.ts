import { ASSET_DEFS } from '../data/assets';
import type { HistoricalDB } from '../types/simulator';

/**
 * Computes the empirical A×A Pearson correlation matrix from a HistoricalDB
 * in ASSET_DEFS order, with diagonal shrinkage toward the identity matrix:
 *   R = (1 - shrinkage) * C + shrinkage * I
 */
export function computeEmpiricalCorrelation(
  db: HistoricalDB,
  shrinkage = 0.05,
): Float64Array {
  const A = ASSET_DEFS.length;
  const corr = new Float64Array(A * A);
  const series = ASSET_DEFS.map((d) => db.series[d.key] ?? null);

  const means = new Float64Array(A);
  const stds = new Float64Array(A);

  for (let i = 0; i < A; i++) {
    const arr = series[i];
    if (!arr || arr.length === 0) continue;
    let sum = 0;
    for (let t = 0; t < arr.length; t++) sum += arr[t];
    const m = sum / arr.length;
    means[i] = m;
    let sq = 0;
    for (let t = 0; t < arr.length; t++) {
      const diff = arr[t] - m;
      sq += diff * diff;
    }
    stds[i] = Math.sqrt(sq / arr.length);
  }

  for (let i = 0; i < A; i++) {
    corr[i * A + i] = 1;
    for (let j = i + 1; j < A; j++) {
      const ai = series[i];
      const aj = series[j];
      let c = 0;
      if (ai && aj && ai.length === aj.length && stds[i] > 1e-12 && stds[j] > 1e-12) {
        let cov = 0;
        const mi = means[i];
        const mj = means[j];
        for (let t = 0; t < ai.length; t++) {
          cov += (ai[t] - mi) * (aj[t] - mj);
        }
        c = cov / (ai.length * stds[i] * stds[j]);
        if (!Number.isFinite(c)) c = 0;
        c = Math.max(-0.99, Math.min(0.99, c));
      }
      const shrunk = (1 - shrinkage) * c;
      corr[i * A + j] = shrunk;
      corr[j * A + i] = shrunk;
    }
  }

  return corr;
}

/**
 * Standard lower-triangular Cholesky decomposition R = L * L^T.
 * Returns a flat Float64Array(dim * dim) with L[i*dim + j] = 0 for j > i.
 */
export function choleskyDecompose(matrix: Float64Array, dim: number): Float64Array {
  const L = new Float64Array(dim * dim);
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) {
        sum += L[i * dim + k] * L[j * dim + k];
      }
      if (i === j) {
        const diag = matrix[i * dim + i] - sum;
        L[i * dim + j] = Math.sqrt(diag > 1e-12 ? diag : 1e-6);
      } else {
        const denom = L[j * dim + j];
        L[i * dim + j] = denom > 1e-12 ? (matrix[i * dim + j] - sum) / denom : 0;
      }
    }
  }
  return L;
}

/** Exact portfolio volatility sqrt(sum_i sum_j w_i w_j sigma_i sigma_j R_ij) */
export function calcPortfolioVolFromCorr(
  weights: ArrayLike<number>,
  sigmas: ArrayLike<number>,
  corr: Float64Array,
): number {
  const A = weights.length;
  let variance = 0;
  for (let i = 0; i < A; i++) {
    const wi = weights[i] * sigmas[i];
    if (wi === 0) continue;
    for (let j = 0; j < A; j++) {
      const wj = weights[j] * sigmas[j];
      if (wj === 0) continue;
      variance += wi * wj * corr[i * A + j];
    }
  }
  return Math.sqrt(Math.max(0, variance));
}
