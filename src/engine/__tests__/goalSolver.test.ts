import { describe, expect, it } from 'vitest';
import { makeDefaultState } from '../../state/defaults';
import { simulateDeterministicTerminalReal, solveRequiredReturn } from '../goalSolver';

describe('goalSolver reverse return bisection', () => {
  it('inverts targetReal accurately within 0.1 만원', () => {
    const state = makeDefaultState();
    const res = solveRequiredReturn(state, true);
    const check = simulateDeterministicTerminalReal(state, res.reqNominalCagr, true);
    expect(Math.abs(check.terminalReal - state.targetReal)).toBeLessThan(0.1);
    expect(res.reqRealCagr).toBeCloseTo((1 + res.reqNominalCagr) / (1 + state.inflation) - 1, 10);
  });

  it('handles already-achievable goals cleanly', () => {
    const state = {
      ...makeDefaultState(),
      initWealth: 50000,
      monthlySave: 500,
      targetReal: 50000,
      events: [],
    };
    const res = solveRequiredReturn(state, true);
    expect(res.alreadyAchievable).toBe(true);
    expect(res.reqNominalCagr).toBeLessThanOrEqual(0);
    expect(res.feasibility).toBe('easy');
  });

  it('classifies extreme goals and flags unrealistic returns above 15%', () => {
    const state = {
      ...makeDefaultState(),
      years: 10,
      initWealth: 5000,
      monthlySave: 100,
      targetReal: 1000000,
      events: [],
    };
    const res = solveRequiredReturn(state, true);
    expect(res.feasibility).toBe('extreme');
    expect(res.unrealistic).toBe(true);
    expect(res.reqNominalCagr).toBeGreaterThan(0.15);
  });

  it('computes relief levers that strictly reduce the required return', () => {
    const state = { ...makeDefaultState(), years: 20, targetReal: 200000 };
    const res = solveRequiredReturn(state, true);
    expect(res.savingsPlus20ReqNom).toBeLessThan(res.reqNominalCagr);
    expect(res.horizonPlus5ReqNom).not.toBeNull();
    expect(res.horizonPlus5ReqNom!).toBeLessThan(res.reqNominalCagr);
  });
});
