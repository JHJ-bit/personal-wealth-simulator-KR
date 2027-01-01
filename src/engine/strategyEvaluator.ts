import { ASSET_DEFS } from '../data/assets';
import { calcSeriesStats, getPortfolioHistoricalSeries } from '../data/historicalDb';
import type {
  EngineMode,
  HistoricalDB,
  SimOptions,
  SimState,
  StrategyEvalResult,
  StrategyPreset,
} from '../types/simulator';
import { calcPortfolioVolFromCorr, computeEmpiricalCorrelation } from './correlation';
import { prepareSimModel } from './model';
import { executeMonteCarloSync } from './monteCarlo';

export function buildStrategyWeights8(
  topWeights: readonly [number, number, number, number, number],
  usWeights: readonly [number, number, number, number],
): Float64Array {
  const W = new Float64Array(ASSET_DEFS.length);
  const usW = topWeights[0] / 100;
  for (let i = 0; i < 4; i++) W[i] = usW * (usWeights[i] / 100);
  W[4] = topWeights[1] / 100;
  W[5] = topWeights[2] / 100;
  W[6] = topWeights[3] / 100;
  W[7] = topWeights[4] / 100;
  return W;
}

export function buildCurrentPortfolioPseudoPreset(state: SimState): StrategyPreset {
  return {
    id: '__current__',
    name: '현재 내 포트폴리오',
    shortName: '내 포트',
    tier: 'complex',
    tierLabel: '현재 설정',
    tagline: '시뮬레이터에 현재 설정되어 있는 나의 자산 배분입니다.',
    topWeights: state.topWeights.slice() as StrategyPreset['topWeights'],
    usWeights: state.usWeights.slice() as StrategyPreset['usWeights'],
    rebal: state.rebal,
    etfGuide: ['현재 포트폴리오 탭에서 설정한 비중 그대로 반영'],
    strongWhen: ['내가 직접 설정한 가정과 비중이 시장에 맞을 때'],
    weakWhen: ['집중된 자산군에서 예상보다 큰 변동성·낙폭이 발생할 때'],
    suitableFor: '현재 운용 중인 전략과 프리셋 전략의 객관적 비교 기준점',
  };
}

export function computeStaticStrategyEval(
  preset: StrategyPreset,
  state: SimState,
  db: HistoricalDB,
  corrMatrix: Float64Array,
  isCurrentPortfolio = false,
): StrategyEvalResult {
  const w8 = buildStrategyWeights8(preset.topWeights, preset.usWeights);
  const sigmas = new Float64Array(ASSET_DEFS.length);
  let expectedMu = 0;
  let expectedDiv = 0;

  ASSET_DEFS.forEach((d, i) => {
    const p = state.assetParams[d.key] ?? { muTotal: d.muCap + d.div, sigma: d.sigma };
    sigmas[i] = p.sigma;
    expectedMu += w8[i] * p.muTotal;
    expectedDiv += w8[i] * Math.min(Math.max(0, p.muTotal), d.div);
  });

  const expectedSigma = calcPortfolioVolFromCorr(w8, sigmas, corrMatrix);
  const expectedGeoMu = expectedMu - 0.5 * expectedSigma * expectedSigma;

  const histSeries = getPortfolioHistoricalSeries(db, {
    topWeights: preset.topWeights,
    usWeights: preset.usWeights,
  });
  const histStats = calcSeriesStats(histSeries, db.dates);

  return {
    preset,
    isCurrentPortfolio,
    expectedMu,
    expectedGeoMu,
    expectedDiv,
    expectedSigma,
    histCagr: histStats.cagr,
    histMdd: histStats.mdd,
    pTarget: null,
    pBench: null,
    pShortfall: null,
    p10Real: null,
    p50Real: null,
    p90Real: null,
    p10Nom: null,
    p50Nom: null,
    p90Nom: null,
    mcReady: false,
  };
}

export interface StrategyEvalOptions {
  engine: EngineMode;
  includeEvents: boolean;
  N?: number;
  stressOpts?: Pick<SimOptions, 'crash' | 'inflOverride' | 'pause'>;
}

export interface StrategyEvalCallbacks {
  isCancelled: () => boolean;
  onProgress: (done: number, total: number, results: StrategyEvalResult[]) => void;
  onComplete: (results: StrategyEvalResult[]) => void;
}

const YIELD = () => new Promise<void>((r) => setTimeout(r, 0));

export async function evaluateAllStrategiesAsync(
  presets: readonly StrategyPreset[],
  state: SimState,
  db: HistoricalDB,
  opts: StrategyEvalOptions,
  cb: StrategyEvalCallbacks,
): Promise<void> {
  const corr = computeEmpiricalCorrelation(db, 0.05);
  const currentPseudo = buildCurrentPortfolioPseudoPreset(state);
  const items: Array<{ preset: StrategyPreset; isCurrent: boolean }> = [
    { preset: currentPseudo, isCurrent: true },
    ...presets.map((p) => ({ preset: p, isCurrent: false })),
  ];

  const results = items.map((it) =>
    computeStaticStrategyEval(it.preset, state, db, corr, it.isCurrent),
  );
  const total = results.length;
  cb.onProgress(0, total, results.slice());

  const runN = opts.N ?? 400;
  for (let i = 0; i < total; i++) {
    await YIELD();
    if (cb.isCancelled()) return;

    const p = items[i].preset;
    const variantState: SimState = {
      ...state,
      topWeights: p.topWeights.slice() as SimState['topWeights'],
      usWeights: p.usWeights.slice() as SimState['usWeights'],
      rebal: p.rebal,
      engine: opts.engine,
      events: opts.includeEvents ? state.events : [],
    };
    const model = prepareSimModel(variantState, db, {
      N: runN,
      crash: opts.stressOpts?.crash,
      inflOverride: opts.stressOpts?.inflOverride,
      pause: opts.stressOpts?.pause,
    });
    const sim = executeMonteCarloSync(model);
    const T = sim.T;
    const inflEnd = sim.M.inflF[T];

    results[i] = {
      ...results[i],
      pTarget: sim.pTarget,
      pBench: sim.pBench,
      pShortfall: sim.pShortfall,
      p10Nom: sim.pct.p10[T],
      p50Nom: sim.pct.p50[T],
      p90Nom: sim.pct.p90[T],
      p10Real: sim.pct.p10[T] / inflEnd,
      p50Real: sim.pct.p50[T] / inflEnd,
      p90Real: sim.pct.p90[T] / inflEnd,
      mcReady: true,
    };

    cb.onProgress(i + 1, total, results.slice());
  }

  if (cb.isCancelled()) return;
  cb.onComplete(results.slice());
}
