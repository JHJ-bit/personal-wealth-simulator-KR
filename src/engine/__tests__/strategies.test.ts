import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { STRATEGY_PRESETS } from '../../data/strategies';
import { makeDefaultState } from '../../state/defaults';
import type { StrategyEvalResult } from '../../types/simulator';
import { evaluateAllStrategiesAsync } from '../strategyEvaluator';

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

    expect(progressCalls).toBeGreaterThanOrEqual(17);
    expect(finalResults).toHaveLength(17);
    expect(finalResults[0].isCurrentPortfolio).toBe(true);

    for (const r of finalResults) {
      expect(r.mcReady).toBe(true);
      expect(r.expectedSigma).toBeGreaterThan(0);
      expect(r.pTarget).not.toBeNull();
      expect(r.pTarget!).toBeGreaterThanOrEqual(0);
      expect(r.pTarget!).toBeLessThanOrEqual(1);
    }

    const ultraSafe = finalResults.find((r) => r.preset.id === 'cash_ultra_safe')!;
    const semiTurbo = finalResults.find((r) => r.preset.id === 'ai_semi_turbo')!;
    expect(ultraSafe.expectedSigma).toBeLessThan(semiTurbo.expectedSigma);
  });
});
