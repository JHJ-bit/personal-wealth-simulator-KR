import { ASSET_DEFS } from '../data/assets';
import { HISTORICAL_ANCHORS } from '../data/historicalAnchors';
import { makeNormal, mulberry32, strHash } from '../engine/prng';
import type { HistoricalDB, SeriesStats, SimState } from '../types/simulator';

export function buildHistoricalDB(): HistoricalDB {
  const H = HISTORICAL_ANCHORS;
  const years = H.endYear - H.startYear + 1;
  const n = years * 12;
  const dates: string[] = [];
  const f = new Float64Array(n);
  const nf = makeNormal(mulberry32(0x5eed2005));

  for (let k = 0; k < n; k++) {
    const y = H.startYear + Math.floor(k / 12);
    const m = (k % 12) + 1;
    const d = `${y}-${String(m).padStart(2, '0')}`;
    dates.push(d);
    f[k] = d in H.marketShocks ? H.marketShocks[d] : 0.006 + 0.036 * nf();
  }

  const series: Record<string, Float64Array> = {};
  const labels: Record<string, string> = {};

  for (const [key, a] of Object.entries(H.assets)) {
    const ne = makeNormal(mulberry32(strHash(key)));
    const arr = new Float64Array(n);
    for (let y = 0; y < years; y++) {
      const raw = new Float64Array(12);
      let rawMin = Infinity;
      for (let m = 0; m < 12; m++) {
        const k = y * 12 + m;
        raw[m] = a.beta * f[k] + a.idio * ne();
        if (raw[m] < rawMin) rawMin = raw[m];
      }
      const target = Math.log(1 + a.annual[y] / 100);
      const g = (c: number) => {
        let s = 0;
        for (let m = 0; m < 12; m++) s += Math.log(1 + raw[m] + c);
        return s - target;
      };
      let lo = Math.max(-0.5, -0.95 - rawMin);
      let hi = 0.5;
      for (let it = 0; it < 75; it++) {
        const mid = (lo + hi) / 2;
        if (g(mid) > 0) hi = mid;
        else lo = mid;
      }
      const c = (lo + hi) / 2;
      for (let m = 0; m < 12; m++) arr[y * 12 + m] = raw[m] + c;
    }
    series[key] = arr;
    labels[key] = a.label;
  }

  return {
    id: 'builtin',
    name: '내장 역사적 데이터셋 (2005.01 ~ 2024.12)',
    dates,
    series,
    labels,
  };
}

export function calcSeriesStats(arr: Float64Array, dates: string[]): SeriesStats {
  const n = arr.length;
  let lp = 0;
  let sum = 0;
  let sq = 0;
  let worstM = Infinity;
  let bestM = -Infinity;
  let posM = 0;
  let peak = 1;
  let v = 1;
  let mdd = 0;
  const byYear: Record<string, number> = {};

  for (let i = 0; i < n; i++) {
    const r = arr[i];
    lp += Math.log(1 + r);
    sum += r;
    sq += r * r;
    if (r < worstM) worstM = r;
    if (r > bestM) bestM = r;
    if (r >= 0) posM++;
    v *= 1 + r;
    if (v > peak) peak = v;
    const dd = v / peak - 1;
    if (dd < mdd) mdd = dd;
    const yr = dates[i].slice(0, 4);
    byYear[yr] = (byYear[yr] ?? 1) * (1 + r);
  }

  const yrs = Object.keys(byYear).sort();
  let bestY = -Infinity;
  let worstY = Infinity;
  let bestYLabel = '';
  let worstYLabel = '';
  const annualMap: Record<string, number> = {};

  for (const yr of yrs) {
    const ar = byYear[yr] - 1;
    annualMap[yr] = ar;
    if (ar > bestY) {
      bestY = ar;
      bestYLabel = yr;
    }
    if (ar < worstY) {
      worstY = ar;
      worstYLabel = yr;
    }
  }

  const mean = sum / n;
  const vol = Math.sqrt(Math.max(0, sq / n - mean * mean)) * Math.sqrt(12);
  const cagr = Math.exp((lp * 12) / n) - 1;

  return {
    n,
    mult: v,
    cagr,
    arith: mean * 12,
    vol,
    mdd,
    worstM,
    bestM,
    winRate: posM / n,
    bestY,
    worstY,
    bestYLabel,
    worstYLabel,
    annualMap,
    years: yrs,
  };
}

export function getPortfolioHistoricalSeries(
  db: HistoricalDB,
  state: Pick<SimState, 'topWeights' | 'usWeights'>,
): Float64Array {
  const n = db.dates.length;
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
  const arr = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    let r = 0;
    for (let i = 0; i < ASSET_DEFS.length; i++) {
      const s = db.series[ASSET_DEFS[i].key];
      if (s) r += effW[i] * s[t];
    }
    arr[t] = r;
  }
  return arr;
}
