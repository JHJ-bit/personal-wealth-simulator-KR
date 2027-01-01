import { describe, expect, it } from 'vitest';
import { ASSET_DEFS } from '../../data/assets';
import { buildHistoricalDB } from '../../data/historicalDb';
import {
  calcPortfolioVolFromCorr,
  choleskyDecompose,
  computeEmpiricalCorrelation,
} from '../correlation';

describe('empirical correlation & Cholesky decomposition', () => {
  const db = buildHistoricalDB();
  const A = ASSET_DEFS.length;
  const corr = computeEmpiricalCorrelation(db, 0.05);

  it('produces a symmetric matrix with unit diagonal and expected stock/bond signs', () => {
    for (let i = 0; i < A; i++) {
      expect(corr[i * A + i]).toBeCloseTo(1, 10);
      for (let j = 0; j < A; j++) {
        expect(corr[i * A + j]).toBeCloseTo(corr[j * A + i], 10);
      }
    }
    // Indices: SP500=0, NDX=1, TLT=5
    expect(corr[0 * A + 1]).toBeGreaterThan(0.8);
    expect(corr[0 * A + 5]).toBeLessThan(-0.15);
  });

  it('satisfies L * L^T = R within 1e-10', () => {
    const L = choleskyDecompose(corr, A);
    for (let i = 0; i < A; i++) {
      for (let j = 0; j < A; j++) {
        let sum = 0;
        for (let k = 0; k < A; k++) {
          sum += L[i * A + k] * L[j * A + k];
        }
        expect(sum).toBeCloseTo(corr[i * A + j], 10);
      }
    }
  });

  it('matches single-asset sigma and captures diversification between SP500 and TLT', () => {
    const sigmas = ASSET_DEFS.map((d) => d.sigma);
    const wSp = [1, 0, 0, 0, 0, 0, 0, 0];
    expect(calcPortfolioVolFromCorr(wSp, sigmas, corr)).toBeCloseTo(sigmas[0], 10);

    const w6040 = [0.6, 0, 0, 0, 0, 0.4, 0, 0];
    const vol6040 = calcPortfolioVolFromCorr(w6040, sigmas, corr);
    const naiveWeightedAvg = 0.6 * sigmas[0] + 0.4 * sigmas[5];
    expect(vol6040).toBeGreaterThan(0);
    expect(vol6040).toBeLessThan(naiveWeightedAvg);
  });
});
