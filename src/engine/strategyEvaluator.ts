import { ASSET_DEFS, HOUSEHOLD_BENCHMARK_MAN } from '../data/assets';
import { calcSeriesStats, getPortfolioHistoricalSeries } from '../data/historicalDb';
import type {
  EngineMode,
  HistoricalDB,
  SimOptions,
  SimState,
  StrategyCurveSeries,
  StrategyEvalResult,
  StrategyPreset,
} from '../types/simulator';
import { calcPortfolioVolFromCorr, computeEmpiricalCorrelation } from './correlation';
import { prepareSimModel } from './model';
import { quantileOfSorted } from './monteCarlo';
import { hashSeed, makeNormal, mulberry32 } from './prng';
import { allocateBuy, withdrawPortfolio } from './rebalance';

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
    evalN: 0,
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

/**
 * Shared-path (Common Random Numbers) Monte Carlo evaluation across current portfolio + presets.
 * Draws the 8-asset monthly return vector ONCE per path `s` and steps every strategy in lockstep,
 * matching `simulateSinglePath` bit-for-bit for all 3 engines while running ~10x faster.
 */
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

  const baseResults = items.map((it) =>
    computeStaticStrategyEval(it.preset, state, db, corr, it.isCurrent),
  );
  const runN = Math.max(1, opts.N ?? 2000);
  cb.onProgress(0, runN, baseResults.slice());

  const models = items.map((it) => {
    const p = it.preset;
    const variantState: SimState = {
      ...state,
      topWeights: p.topWeights.slice() as SimState['topWeights'],
      usWeights: p.usWeights.slice() as SimState['usWeights'],
      rebal: p.rebal,
      engine: opts.engine,
      events: opts.includeEvents ? state.events : [],
    };
    return prepareSimModel(variantState, db, {
      N: runN,
      crash: opts.stressOpts?.crash,
      inflOverride: opts.stressOpts?.inflOverride,
      pause: opts.stressOpts?.pause,
    });
  });

  const K = models.length;
  const baseM = models[0];
  const A = baseM.A;
  const T = baseM.T;
  const inflEnd = baseM.inflF[T];
  const loanRateM = 0.045 / 12;
  const sqR = Math.sqrt(baseM.rho);
  const sqR1 = Math.sqrt(1 - baseM.rho);

  const finals = Array.from({ length: K }, () => new Float64Array(runN));
  const shortCounts = new Int32Array(K);
  const valsArr = Array.from({ length: K }, () => new Float64Array(A));
  const debts = new Float64Array(K);
  const hadShort = new Uint8Array(K);

  const rawU = baseM.fatTail ? new Float64Array(A) : null;
  const corrZ = baseM.fatTail ? new Float64Array(A) : null;
  const rTotBuf = new Float64Array(A);
  const defBuf = new Float64Array(A);
  const idxBuf = new Int32Array(A);

  const emitSnapshot = (done: number): StrategyEvalResult[] => {
    const snap = new Array<StrategyEvalResult>(K);
    for (let k = 0; k < K; k++) {
      const fSub = finals[k].subarray(0, done);
      let beatTarget = 0;
      let beatBench = 0;
      for (let s = 0; s < done; s++) {
        const realNW = fSub[s] / inflEnd;
        if (realNW >= baseM.targetReal) beatTarget++;
        if (realNW >= HOUSEHOLD_BENCHMARK_MAN) beatBench++;
      }
      const sorted = Float64Array.from(fSub).sort();
      const p10Nom = quantileOfSorted(sorted, 0.1);
      const p50Nom = quantileOfSorted(sorted, 0.5);
      const p90Nom = quantileOfSorted(sorted, 0.9);
      snap[k] = {
        ...baseResults[k],
        pTarget: beatTarget / done,
        pBench: beatBench / done,
        pShortfall: shortCounts[k] / done,
        p10Nom,
        p50Nom,
        p90Nom,
        p10Real: p10Nom / inflEnd,
        p50Real: p50Nom / inflEnd,
        p90Real: p90Nom / inflEnd,
        mcReady: true,
        evalN: done,
      };
    }
    return snap;
  };

  const chunk = Math.max(100, Math.round(48000 / T));
  let nextMilestone = Math.min(500, runN);
  let lastEmitted = 0;
  let lastSnap: StrategyEvalResult[] | null = null;

  for (let s = 0; s < runN; s++) {
    const rng = mulberry32(hashSeed(baseM.seed, s));
    const normal = makeNormal(rng);
    let bootK = 0;
    let bootLeft = 0;

    for (let k = 0; k < K; k++) {
      const W = models[k].W;
      const v = valsArr[k];
      for (let i = 0; i < A; i++) v[i] = baseM.initWealth * W[i];
      debts[k] = 0;
      hadShort[k] = 0;
    }

    for (let t = 1; t <= T; t++) {
      // 1. Shared 8-asset monthly return draw (exact parity with simulateSinglePath)
      let fEq = 0;
      if (baseM.boot) {
        const B = baseM.boot;
        if (bootLeft <= 0) {
          bootK = Math.floor(rng() * (B.n - B.block + 1));
          bootLeft = B.block;
        } else {
          bootK++;
        }
        bootLeft--;
      } else if (baseM.fatTail) {
        const FT = baseM.fatTail;
        const u = rawU!;
        const cz = corrZ!;
        for (let i = 0; i < A; i++) u[i] = normal();
        let chiSq = 0;
        for (let c = 0; c < FT.df; c++) {
          const g = normal();
          chiSq += g * g;
        }
        const tScale = Math.sqrt((FT.df - 2) / Math.max(1e-6, chiSq));
        for (let i = 0; i < A; i++) {
          let y = 0;
          const rowOffset = i * A;
          for (let j = 0; j <= i; j++) y += FT.L[rowOffset + j] * u[j];
          const z = y * tScale;
          cz[i] = z > 6 ? 6 : z < -6 ? -6 : z;
        }
      } else {
        fEq = normal();
      }

      for (let i = 0; i < A; i++) {
        let rTot: number;
        if (baseM.boot) {
          rTot = baseM.boot.mat[i][bootK];
        } else if (baseM.fatTail) {
          rTot = Math.exp(baseM.fatTail.muLog[i] + baseM.sgM[i] * corrZ![i]) - 1;
        } else {
          let z: number;
          if (baseM.risky[i]) z = sqR * fEq + sqR1 * normal();
          else if (baseM.bondB[i] !== 0) {
            z = baseM.bondB[i] * fEq + Math.sqrt(1 - baseM.bondB[i] * baseM.bondB[i]) * normal();
          } else {
            z = normal();
          }
          rTot = baseM.capM[i] + baseM.divM[i] + baseM.sgM[i] * z;
        }
        if (baseM.doCrash && t <= 36 && baseM.risky[i]) rTot += baseM.crashShift;
        if (rTot < -0.95) rTot = -0.95;
        rTotBuf[i] = rTot;
      }

      const commonFlow = baseM.contrib[t] + baseM.netFlow[t];

      // 2. Step all K strategies on the identical return vector
      for (let k = 0; k < K; k++) {
        const mk = models[k];
        const v = valsArr[k];
        const W = mk.W;
        let divPool = 0;

        for (let i = 0; i < A; i++) {
          const dM = baseM.divM[i];
          const rCap = dM > 0 ? Math.max(-0.95, rTotBuf[i] - dM) : rTotBuf[i];
          const grossDiv = v[i] * dM;
          v[i] *= 1 + rCap;

          if (grossDiv > 0) {
            const netDiv = baseM.divTax ? grossDiv * (1 - 0.154) : grossDiv;
            if (baseM.divReinvest) {
              if (mk.rebalMode === 'none') v[i] += netDiv;
              else divPool += netDiv;
            }
          }
        }

        if (debts[k] > 0) debts[k] *= 1 + loanRateM;

        let flow = commonFlow + divPool;
        if (flow >= 0) {
          if (debts[k] > 0) {
            const pay = Math.min(debts[k], flow);
            debts[k] -= pay;
            flow -= pay;
          }
          if (flow > 0) {
            if (mk.rebalMode === 'none') {
              for (let i = 0; i < A; i++) v[i] += flow * W[i];
            } else {
              allocateBuy(v, W, flow, defBuf, idxBuf);
            }
          }
        } else {
          const short = withdrawPortfolio(v, -flow);
          if (short > 1e-6) {
            debts[k] += short;
            hadShort[k] = 1;
          }
        }

        if (mk.annualRebal && t % 12 === 0) {
          let V = 0;
          for (let i = 0; i < A; i++) V += v[i];
          for (let i = 0; i < A; i++) v[i] = V * W[i];
        }
      }
    }

    for (let k = 0; k < K; k++) {
      const v = valsArr[k];
      finals[k][s] = v[0] + v[1] + v[2] + v[3] + v[4] + v[5] + v[6] + v[7] - debts[k];
      if (hadShort[k]) shortCounts[k]++;
    }

    const done = s + 1;
    const hitChunk = done % chunk === 0 || done === runN;
    if (hitChunk) {
      if (done >= nextMilestone || done === runN) {
        lastSnap = emitSnapshot(done);
        lastEmitted = done;
        cb.onProgress(done, runN, lastSnap);
        while (nextMilestone <= done) nextMilestone += 500;
      }
      await YIELD();
      if (cb.isCancelled()) return;
    }
  }

  if (cb.isCancelled()) return;
  cb.onComplete(lastEmitted === runN && lastSnap ? lastSnap : emitSnapshot(runN));
}

/**
 * Synchronous shared-path CRN yearly trajectory evaluator for 1..4 shortlisted strategies.
 * Produces exact P50 and P10 curves (years 0..Y) on identical market paths for side-by-side comparison.
 */
export function evaluateStrategyCurvesSync(
  items: ReadonlyArray<{ preset: StrategyPreset; isCurrent: boolean }>,
  state: SimState,
  db: HistoricalDB,
  opts: StrategyEvalOptions,
): StrategyCurveSeries[] {
  if (items.length === 0) return [];
  const runN = Math.max(10, opts.N ?? 1000);

  const models = items.map((it) => {
    const p = it.preset;
    const variantState: SimState = {
      ...state,
      topWeights: p.topWeights.slice() as SimState['topWeights'],
      usWeights: p.usWeights.slice() as SimState['usWeights'],
      rebal: p.rebal,
      engine: opts.engine,
      events: opts.includeEvents ? state.events : [],
    };
    return prepareSimModel(variantState, db, {
      N: runN,
      crash: opts.stressOpts?.crash,
      inflOverride: opts.stressOpts?.inflOverride,
      pause: opts.stressOpts?.pause,
    });
  });

  const K = models.length;
  const baseM = models[0];
  const A = baseM.A;
  const T = baseM.T;
  const Y = baseM.Y;
  const loanRateM = 0.045 / 12;
  const sqR = Math.sqrt(baseM.rho);
  const sqR1 = Math.sqrt(1 - baseM.rho);

  // nwByYear[k][y] holds Float64Array(runN) of nominal net worth at year y
  const nwByYear = Array.from({ length: K }, () =>
    Array.from({ length: Y + 1 }, () => new Float64Array(runN)),
  );
  const valsArr = Array.from({ length: K }, () => new Float64Array(A));
  const debts = new Float64Array(K);
  const rawU = baseM.fatTail ? new Float64Array(A) : null;
  const corrZ = baseM.fatTail ? new Float64Array(A) : null;
  const rTotBuf = new Float64Array(A);
  const defBuf = new Float64Array(A);
  const idxBuf = new Int32Array(A);

  for (let s = 0; s < runN; s++) {
    const rng = mulberry32(hashSeed(baseM.seed, s));
    const normal = makeNormal(rng);
    let bootK = 0;
    let bootLeft = 0;

    for (let k = 0; k < K; k++) {
      const W = models[k].W;
      const v = valsArr[k];
      for (let i = 0; i < A; i++) v[i] = baseM.initWealth * W[i];
      debts[k] = 0;
      nwByYear[k][0][s] = baseM.initWealth;
    }

    for (let t = 1; t <= T; t++) {
      let fEq = 0;
      if (baseM.boot) {
        const B = baseM.boot;
        if (bootLeft <= 0) {
          bootK = Math.floor(rng() * (B.n - B.block + 1));
          bootLeft = B.block;
        } else {
          bootK++;
        }
        bootLeft--;
      } else if (baseM.fatTail) {
        const FT = baseM.fatTail;
        const u = rawU!;
        const cz = corrZ!;
        for (let i = 0; i < A; i++) u[i] = normal();
        let chiSq = 0;
        for (let c = 0; c < FT.df; c++) {
          const g = normal();
          chiSq += g * g;
        }
        const tScale = Math.sqrt((FT.df - 2) / Math.max(1e-6, chiSq));
        for (let i = 0; i < A; i++) {
          let y = 0;
          const rowOffset = i * A;
          for (let j = 0; j <= i; j++) y += FT.L[rowOffset + j] * u[j];
          const z = y * tScale;
          cz[i] = z > 6 ? 6 : z < -6 ? -6 : z;
        }
      } else {
        fEq = normal();
      }

      for (let i = 0; i < A; i++) {
        let rTot: number;
        if (baseM.boot) {
          rTot = baseM.boot.mat[i][bootK];
        } else if (baseM.fatTail) {
          rTot = Math.exp(baseM.fatTail.muLog[i] + baseM.sgM[i] * corrZ![i]) - 1;
        } else {
          let z: number;
          if (baseM.risky[i]) z = sqR * fEq + sqR1 * normal();
          else if (baseM.bondB[i] !== 0) {
            z = baseM.bondB[i] * fEq + Math.sqrt(1 - baseM.bondB[i] * baseM.bondB[i]) * normal();
          } else {
            z = normal();
          }
          rTot = baseM.capM[i] + baseM.divM[i] + baseM.sgM[i] * z;
        }
        if (baseM.doCrash && t <= 36 && baseM.risky[i]) rTot += baseM.crashShift;
        if (rTot < -0.95) rTot = -0.95;
        rTotBuf[i] = rTot;
      }

      const commonFlow = baseM.contrib[t] + baseM.netFlow[t];
      const isYearEnd = t % 12 === 0;
      const yrIdx = isYearEnd ? t / 12 : 0;

      for (let k = 0; k < K; k++) {
        const mk = models[k];
        const v = valsArr[k];
        const W = mk.W;
        let divPool = 0;

        for (let i = 0; i < A; i++) {
          const dM = baseM.divM[i];
          const rCap = dM > 0 ? Math.max(-0.95, rTotBuf[i] - dM) : rTotBuf[i];
          const grossDiv = v[i] * dM;
          v[i] *= 1 + rCap;

          if (grossDiv > 0) {
            const netDiv = baseM.divTax ? grossDiv * (1 - 0.154) : grossDiv;
            if (baseM.divReinvest) {
              if (mk.rebalMode === 'none') v[i] += netDiv;
              else divPool += netDiv;
            }
          }
        }

        if (debts[k] > 0) debts[k] *= 1 + loanRateM;

        let flow = commonFlow + divPool;
        if (flow >= 0) {
          if (debts[k] > 0) {
            const pay = Math.min(debts[k], flow);
            debts[k] -= pay;
            flow -= pay;
          }
          if (flow > 0) {
            if (mk.rebalMode === 'none') {
              for (let i = 0; i < A; i++) v[i] += flow * W[i];
            } else {
              allocateBuy(v, W, flow, defBuf, idxBuf);
            }
          }
        } else {
          const short = withdrawPortfolio(v, -flow);
          if (short > 1e-6) debts[k] += short;
        }

        if (mk.annualRebal && isYearEnd) {
          let V = 0;
          for (let i = 0; i < A; i++) V += v[i];
          for (let i = 0; i < A; i++) v[i] = V * W[i];
        }

        if (isYearEnd) {
          nwByYear[k][yrIdx][s] = v[0] + v[1] + v[2] + v[3] + v[4] + v[5] + v[6] + v[7] - debts[k];
        }
      }
    }
  }

  return items.map((it, k) => {
    const p50Nom = new Float64Array(Y + 1);
    const p10Nom = new Float64Array(Y + 1);
    const p50Real = new Float64Array(Y + 1);
    const p10Real = new Float64Array(Y + 1);

    for (let y = 0; y <= Y; y++) {
      const sorted = Float64Array.from(nwByYear[k][y]).sort();
      const med = quantileOfSorted(sorted, 0.5);
      const low = quantileOfSorted(sorted, 0.1);
      const infl = baseM.inflF[y * 12];
      p50Nom[y] = med;
      p10Nom[y] = low;
      p50Real[y] = med / infl;
      p10Real[y] = low / infl;
    }

    return {
      id: it.preset.id,
      name: it.preset.name,
      shortName: it.preset.shortName,
      isCurrent: it.isCurrent,
      p50Real,
      p10Real,
      p50Nom,
      p10Nom,
    };
  });
}

