import { ASSET_DEFS, US_ETFS } from '../data/assets';
import { calcSeriesStats } from '../data/historicalDb';
import type {
  AssetKey,
  AssetMetrics,
  HistoricalDB,
  SeriesStats,
  SimState,
} from '../types/simulator';

export function getSingleAssetMetrics(
  key: AssetKey,
  state: Pick<SimState, 'assetParams'>,
  db: HistoricalDB,
  builtinStats: Record<string, SeriesStats>,
): AssetMetrics {
  const def = ASSET_DEFS.find((d) => d.key === key)!;
  const custom = state.assetParams[key] ?? { muTotal: def.muCap + def.div, sigma: def.sigma };
  const s = db.series[key] ? calcSeriesStats(db.series[key], db.dates) : builtinStats[key];
  const div = Math.min(custom.muTotal, def.div);
  const cap = custom.muTotal - div;
  return {
    title: def.name,
    muTotal: custom.muTotal,
    cap,
    div,
    sigma: custom.sigma,
    cagr: s.cagr,
    mdd: s.mdd,
    worstM: s.worstM,
    worstY: s.worstY,
    worstYLabel: s.worstYLabel,
    winRate: s.winRate,
    rationale: def.rationale,
    role: def.role,
  };
}

export function getUsCompositeMetrics(
  state: Pick<SimState, 'usWeights' | 'assetParams'>,
  db: HistoricalDB,
  builtinStats: Record<string, SeriesStats>,
): AssetMetrics {
  let muTotal = 0;
  let div = 0;
  let cagr = 0;
  let mdd = 0;
  let worstM = 0;
  let worstY = 0;
  let winRate = 0;
  let sigSq = 0;
  let sigLin = 0;

  US_ETFS.forEach((u, i) => {
    const f = state.usWeights[i] / 100;
    const m = getSingleAssetMetrics(u.key, state, db, builtinStats);
    muTotal += f * m.muTotal;
    div += f * m.div;
    cagr += f * m.cagr;
    mdd += f * m.mdd;
    worstM += f * m.worstM;
    worstY += f * m.worstY;
    winRate += f * m.winRate;
    sigSq += Math.pow(f * m.sigma, 2);
    sigLin += f * m.sigma;
  });

  const sigma = Math.sqrt(0.25 * sigSq + 0.75 * sigLin * sigLin);
  return {
    title: '미국 주식 (현재 세부 조합 가중치)',
    muTotal,
    cap: muTotal - div,
    div,
    sigma,
    cagr,
    mdd,
    worstM,
    worstY,
    worstYLabel: '2008/2022',
    winRate,
    rationale: '선택하신 4종 ETF 비중의 가중평균입니다. 과거 20년 실적 대비 장기 보수적 기대치가 반영되어 있습니다.',
    role: '미국 대표지수(S&P500·나스닥100)·반도체(SOXX)·배당성장(SCHD) 결합 성장 엔진',
  };
}

export function getPortfolioSummaryMetrics(
  state: Pick<SimState, 'topWeights' | 'usWeights' | 'assetParams' | 'rho'>,
): {
  eqPct: number;
  bondPct: number;
  cashPct: number;
  mu: number;
  divW: number;
  sigma: number;
} {
  const eqPct = state.topWeights[0] + state.topWeights[1];
  const bondPct = state.topWeights[2] + state.topWeights[3];
  const cashPct = state.topWeights[4];
  const usW = state.topWeights[0] / 100;
  const effW = [
    (usW * state.usWeights[0]) / 100,
    (usW * state.usWeights[1]) / 100,
    (usW * state.usWeights[2]) / 100,
    (usW * state.usWeights[3]) / 100,
    state.topWeights[1] / 100,
    state.topWeights[2] / 100,
    state.topWeights[3] / 100,
    state.topWeights[4] / 100,
  ];
  let mu = 0;
  let divW = 0;
  let idioSq = 0;
  let eqLin = 0;
  ASSET_DEFS.forEach((d, i) => {
    const p = state.assetParams[d.key];
    mu += effW[i] * p.muTotal;
    divW += effW[i] * Math.min(Math.max(0, p.muTotal), d.div);
    idioSq += Math.pow(effW[i] * p.sigma, 2);
    if (d.risky) eqLin += effW[i] * p.sigma;
  });
  const sigma = Math.sqrt((1 - state.rho) * idioSq + state.rho * eqLin * eqLin);
  return { eqPct, bondPct, cashPct, mu, divW, sigma };
}
