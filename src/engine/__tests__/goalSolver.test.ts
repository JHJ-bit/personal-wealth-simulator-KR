import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { STRATEGY_PRESETS } from '../../data/strategies';
import { makeDefaultState } from '../../state/defaults';
import { computeEmpiricalCorrelation } from '../correlation';
import {
  analyzeExpectedReturnPlaybook,
  simulateDeterministicTerminalReal,
  solveRequiredReturn,
} from '../goalSolver';
import { computeStaticStrategyEval } from '../strategyEvaluator';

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

describe('analyzeExpectedReturnPlaybook', () => {
  const db = buildHistoricalDB();
  const corr = computeEmpiricalCorrelation(db, 0.05);

  const staticEvals = (state: ReturnType<typeof makeDefaultState>) =>
    STRATEGY_PRESETS.map((p) => computeStaticStrategyEval(p, state, db, corr, false));

  it('inverts reqMonthlySave accurately so applying it meets targetReal', () => {
    const state = makeDefaultState();
    const expectedNomReturn = 0.08;
    const guide = analyzeExpectedReturnPlaybook(state, expectedNomReturn, true, staticEvals(state));

    expect(guide.meetsTarget).toBe(false);
    expect(guide.reqMonthlySave).toBeGreaterThan(state.monthlySave);

    const checkAtReq = simulateDeterministicTerminalReal(
      { ...state, monthlySave: guide.reqMonthlySave },
      expectedNomReturn,
      true,
    );
    expect(checkAtReq.terminalReal).toBeGreaterThanOrEqual(state.targetReal);

    const checkBelowReq = simulateDeterministicTerminalReal(
      { ...state, monthlySave: guide.reqMonthlySave - 1 },
      expectedNomReturn,
      true,
    );
    expect(checkBelowReq.terminalReal).toBeLessThan(state.targetReal);
  });

  it('computes reqYears and integer applyYears that meet targetReal', () => {
    const state = { ...makeDefaultState(), years: 15, targetReal: 200000 };
    const expectedNomReturn = 0.085;
    const guide = analyzeExpectedReturnPlaybook(state, expectedNomReturn, true, staticEvals(state));

    expect(guide.reqYears).not.toBeNull();
    expect(guide.applyYears).not.toBeNull();
    const check = simulateDeterministicTerminalReal(
      { ...state, years: guide.applyYears! },
      expectedNomReturn,
      true,
    );
    expect(check.terminalReal).toBeGreaterThanOrEqual(state.targetReal);
  });

  it('marks surplus case as meetsTarget when expected return >= required return', () => {
    const state = makeDefaultState();
    const req = solveRequiredReturn(state, true);
    const guide = analyzeExpectedReturnPlaybook(
      state,
      req.reqNominalCagr + 0.005,
      true,
      staticEvals(state),
    );
    expect(guide.meetsTarget).toBe(true);
    expect(guide.gapReal).toBeGreaterThan(0);
    expect(guide.deltaMonthlySave).toBeLessThanOrEqual(0);
  });

  it('flags over-optimistic expected returns (16%) and returns top 3 presets', () => {
    const state = makeDefaultState();
    const guide = analyzeExpectedReturnPlaybook(state, 0.16, true, staticEvals(state));
    expect(guide.realityTier).toBe('overoptimistic');
    expect(guide.noStrategyReachesReturn).toBe(true);
    expect(guide.matchedStrategies).toHaveLength(3);
    expect(guide.matchedStrategies[0].expectedMu).toBeGreaterThanOrEqual(
      guide.matchedStrategies[1].expectedMu,
    );
  });
});
