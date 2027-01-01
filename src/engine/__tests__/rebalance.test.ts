import { describe, expect, it } from 'vitest';
import { allocateBuy, rebalanceLocked, withdrawPortfolio } from '../rebalance';

describe('rebalanceLocked', () => {
  it('matches legacy largest-remainder golden result and preserves locked weights', () => {
    const weights = [75, 0, 5, 10, 10];
    const locks = [false, true, true, false, false];
    const snap = [75, 0, 5, 10, 10];

    const changed = rebalanceLocked(weights, locks, snap, 0, 60);
    expect(changed).toBe(true);
    expect(weights).toEqual([60, 0, 5, 18, 17]);
    expect(weights.reduce((a, b) => a + b, 0)).toBe(100);
    expect(weights[1]).toBe(0);
    expect(weights[2]).toBe(5);
  });

  it('refuses to move a locked asset', () => {
    const weights = [75, 0, 5, 10, 10];
    const locks = [false, true, true, false, false];
    expect(rebalanceLocked(weights, locks, weights.slice(), 1, 20)).toBe(false);
    expect(weights).toEqual([75, 0, 5, 10, 10]);
  });

  it('clamps to maxAllowed when only 1 unlocked asset exists', () => {
    const weights = [75, 0, 5, 10, 10];
    const locks = [false, true, true, true, true];
    expect(rebalanceLocked(weights, locks, weights.slice(), 0, 50)).toBe(false);
    expect(weights).toEqual([75, 0, 5, 10, 10]);
  });

  it('distributes equally when all unlocked others start at 0', () => {
    const weights = [100, 0, 0, 0];
    const locks = [false, false, false, false];
    rebalanceLocked(weights, locks, weights.slice(), 0, 50);
    expect(weights).toEqual([50, 17, 17, 16]);
    expect(weights.reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe('allocateBuy & withdrawPortfolio', () => {
  it('buys underweight assets first without selling', () => {
    const vals = new Float64Array([90, 10]);
    const W = new Float64Array([0.5, 0.5]);
    allocateBuy(vals, W, 20, new Float64Array(2), new Int32Array(2));
    expect(vals[0]).toBeCloseTo(90, 8);
    expect(vals[1]).toBeCloseTo(30, 8);
  });

  it('withdraws proportionally and returns shortfall when depleted', () => {
    const vals = new Float64Array([60, 40]);
    expect(withdrawPortfolio(vals, 50)).toBeCloseTo(0, 8);
    expect(vals[0]).toBeCloseTo(30, 8);
    expect(vals[1]).toBeCloseTo(20, 8);

    const shortfall = withdrawPortfolio(vals, 80);
    expect(shortfall).toBeCloseTo(30, 8);
    expect(vals[0]).toBe(0);
    expect(vals[1]).toBe(0);
  });
});
