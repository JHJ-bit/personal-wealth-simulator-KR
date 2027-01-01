import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { makeDefaultState } from '../../state/defaults';
import { sanitizeState } from '../../utils/persistence';
import { prepareSimModel } from '../model';
import { executeMonteCarloSync } from '../monteCarlo';

const db = buildHistoricalDB();

describe('Mode C (fat_tail: empirical Cholesky + Multivariate Student-t)', () => {
  it('is deterministic for identical seed and preserves fat_tail in sanitizeState', () => {
    const state = { ...makeDefaultState(), engine: 'fat_tail' as const };
    expect(sanitizeState({ engine: 'fat_tail' }).engine).toBe('fat_tail');

    const r1 = executeMonteCarloSync(prepareSimModel(state, db, { N: 300 }));
    const r2 = executeMonteCarloSync(prepareSimModel(state, db, { N: 300 }));
    expect(r1.pct.p50[r1.T]).toBe(r2.pct.p50[r2.T]);
    expect(r1.pct.p10[r1.T]).toBe(r2.pct.p10[r2.T]);
    expect(r1.meanFinal).toBe(r2.meanFinal);
  });

  it('produces finite, well-behaved net worth values with realistic downside tail risk', () => {
    const base = makeDefaultState();
    const fatState = { ...base, engine: 'fat_tail' as const };
    const paramState = { ...base, engine: 'parametric' as const };

    const fat = executeMonteCarloSync(prepareSimModel(fatState, db, { N: 1000 }));
    const param = executeMonteCarloSync(prepareSimModel(paramState, db, { N: 1000 }));
    const T = fat.T;

    expect(Number.isFinite(fat.pct.p10[T])).toBe(true);
    expect(Number.isFinite(fat.pct.p50[T])).toBe(true);
    expect(Number.isFinite(fat.pct.p90[T])).toBe(true);
    expect(Number.isFinite(fat.meanFinal)).toBe(true);
    // Clamping + variance normalization should prevent extreme exponential blowups
    expect(fat.pct.p90[T]).toBeLessThan(fat.pct.p50[T] * 10);
    // Empirical high stock correlation (~0.85+) + Student-t fat tail makes downside P10/P50 tighter/harsher than single-factor rho=0.55 Gaussian
    expect(fat.pct.p10[T] / fat.pct.p50[T]).toBeLessThan(param.pct.p10[T] / param.pct.p50[T]);
  });
});
