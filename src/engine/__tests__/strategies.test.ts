import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { STRATEGY_PRESETS } from '../../data/strategies';
import { makeDefaultState } from '../../state/defaults';
import type { EngineMode, StrategyEvalResult } from '../../types/simulator';
import { prepareSimModel } from '../model';
import { executeMonteCarloSync } from '../monteCarlo';
import { evaluateAllStrategiesAsync, evaluateStrategyCurvesSync } from '../strategyEvaluator';

describe('STRATEGY_PRESETS & evaluator', () => {
  it('defines 16 unique strategies whose weights sum strictly to 100%', () => {
    expect(STRATEGY_PRESETS).toHaveLength(16);
    const ids = new Set(STRATEGY_PRESETS.map((s) => s.id));
    expect(ids.size).toBe(16);

    for (const s of STRATEGY_PRESETS) {
      expect(s.topWeights).toHaveLength(5);
      expect(s.topWeights.reduce((a, b) => a + b, 0)).toBe(100);
      expect(s.usWeights).toHaveLength(4);
      expect(s.usWeights.reduce((a, b) => a + b, 0)).toBe(100);
      expect(s.etfGuide.length).toBeGreaterThan(0);
      expect(s.strongWhen.length).toBeGreaterThan(0);
      expect(s.weakWhen.length).toBeGreaterThan(0);
    }
  });

  it('evaluates all 16 presets + current portfolio cleanly under Mode C', async () => {
    const db = buildHistoricalDB();
    const state = makeDefaultState();
    let finalResults: StrategyEvalResult[] = [];
    let progressCalls = 0;

    await evaluateAllStrategiesAsync(
      STRATEGY_PRESETS,
      state,
      db,
      { engine: 'fat_tail', includeEvents: true, N: 100 },
      {
        isCancelled: () => false,
        onProgress: () => {
          progressCalls++;
        },
        onComplete: (res) => {
          finalResults = res;
        },
      },
    );

    expect(progressCalls).toBeGreaterThanOrEqual(2);
    expect(finalResults).toHaveLength(17);
    expect(finalResults[0].isCurrentPortfolio).toBe(true);

    for (const r of finalResults) {
      expect(r.mcReady).toBe(true);
      expect(r.evalN).toBe(100);
      expect(r.expectedSigma).toBeGreaterThan(0);
      expect(r.pTarget).not.toBeNull();
      expect(r.pTarget!).toBeGreaterThanOrEqual(0);
      expect(r.pTarget!).toBeLessThanOrEqual(1);
    }

    const ultraSafe = finalResults.find((r) => r.preset.id === 'cash_ultra_safe')!;
    const semiTurbo = finalResults.find((r) => r.preset.id === 'ai_semi_turbo')!;
    expect(ultraSafe.expectedSigma).toBeLessThan(semiTurbo.expectedSigma);
  });

  it('matches individual executeMonteCarloSync bit-for-bit across all 3 engines (CRN parity)', async () => {
    const db = buildHistoricalDB();
    const baseState = {
      ...makeDefaultState(),
      divReinvest: true,
      divTax: true,
      blockMonths: 3,
    };
    const samplePresets = [
      STRATEGY_PRESETS[0],
      STRATEGY_PRESETS.find((p) => p.rebal === 'annual') ?? STRATEGY_PRESETS[4],
      STRATEGY_PRESETS.find((p) => p.rebal === 'none') ?? STRATEGY_PRESETS[1],
    ];
    const engines: EngineMode[] = ['parametric', 'bootstrap', 'fat_tail'];
    const N = 120;

    for (const engine of engines) {
      let crnResults: StrategyEvalResult[] = [];
      await evaluateAllStrategiesAsync(
        samplePresets,
        baseState,
        db,
        {
          engine,
          includeEvents: true,
          N,
          stressOpts: { crash: true, inflOverride: 0.04, pause: true },
        },
        {
          isCancelled: () => false,
          onProgress: () => {},
          onComplete: (res) => {
            crnResults = res;
          },
        },
      );

      for (const r of crnResults) {
        const refState = {
          ...baseState,
          topWeights: r.preset.topWeights.slice() as typeof baseState.topWeights,
          usWeights: r.preset.usWeights.slice() as typeof baseState.usWeights,
          rebal: r.preset.rebal,
          engine,
        };
        const ref = executeMonteCarloSync(
          prepareSimModel(refState, db, {
            N,
            crash: true,
            inflOverride: 0.04,
            pause: true,
          }),
        );
        const T = ref.T;
        const inflEnd = ref.M.inflF[T];

        expect(r.pTarget).toBe(ref.pTarget);
        expect(r.pBench).toBe(ref.pBench);
        expect(r.pShortfall).toBe(ref.pShortfall);
        expect(r.p10Real).toBeCloseTo(ref.pct.p10[T] / inflEnd, 9);
        expect(r.p50Real).toBeCloseTo(ref.pct.p50[T] / inflEnd, 9);
        expect(r.p90Real).toBeCloseTo(ref.pct.p90[T] / inflEnd, 9);
      }
    }
  });

  it('generates yearly CRN curves matching executeMonteCarloSync at every year boundary', () => {
    const db = buildHistoricalDB();
    const state = makeDefaultState();
    const picked = STRATEGY_PRESETS[2]; // Classic 60/40 or preset #3
    const curves = evaluateStrategyCurvesSync(
      [{ preset: picked, isCurrent: false }],
      state,
      db,
      { engine: 'fat_tail', includeEvents: true, N: 120 },
    );
    expect(curves).toHaveLength(1);
    const ref = executeMonteCarloSync(
      prepareSimModel(
        {
          ...state,
          topWeights: picked.topWeights.slice() as typeof state.topWeights,
          usWeights: picked.usWeights.slice() as typeof state.usWeights,
          rebal: picked.rebal,
          engine: 'fat_tail',
        },
        db,
        { N: 120 },
      ),
    );
    for (let y = 0; y <= state.years; y++) {
      const t = y * 12;
      expect(curves[0].p50Nom[y]).toBeCloseTo(ref.pct.p50[t], 8);
      expect(curves[0].p10Nom[y]).toBeCloseTo(ref.pct.p10[t], 8);
    }
  });
});

