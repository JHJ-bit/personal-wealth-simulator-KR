import { HOUSEHOLD_BENCHMARK_MAN } from '../data/assets';
import type {
  SimDetailSeries,
  SimModel,
  SimPercentiles,
  SimResult,
} from '../types/simulator';
import { hashSeed, makeNormal, mulberry32 } from './prng';
import { allocateBuy, withdrawPortfolio } from './rebalance';

interface SinglePathResult {
  hadShortfall: number;
  det: SimDetailSeries | null;
  totalDivPaid: number;
  totalDivTax: number;
  totalDivPaidReal: number;
  totalDivTaxReal: number;
}

export function simulateSinglePath(
  M: SimModel,
  s: number,
  nwMat: Float64Array[] | null,
  finals: Float64Array | null,
  evtShortCounts: Int32Array | null,
  recordDetail: boolean,
): SinglePathResult {
  const rng = mulberry32(hashSeed(M.seed, s));
  const normal = makeNormal(rng);
  const A = M.A;
  const T = M.T;
  const W = M.W;
  const vals = new Float64Array(A);
  for (let i = 0; i < A; i++) vals[i] = M.initWealth * W[i];

  const defBuf = new Float64Array(A);
  const idxBuf = new Int32Array(A);
  const rawU = M.fatTail ? new Float64Array(A) : null;
  const corrZ = M.fatTail ? new Float64Array(A) : null;
  const sqR = Math.sqrt(M.rho);
  const sqR1 = Math.sqrt(1 - M.rho);
  const loanRateM = 0.045 / 12;
  let debt = 0;
  let hadShortfall = 0;
  let totalDivPaid = 0;
  let totalDivTax = 0;
  let totalDivPaidReal = 0;
  let totalDivTaxReal = 0;
  let bootK = 0;
  let bootLeft = 0;

  let det: SimDetailSeries | null = null;
  if (recordDetail) {
    det = {
      us: new Float64Array(T + 1),
      kr: new Float64Array(T + 1),
      lt: new Float64Array(T + 1),
      st: new Float64Array(T + 1),
      cash: new Float64Array(T + 1),
      debt: new Float64Array(T + 1),
      nw: new Float64Array(T + 1),
      divUs: new Float64Array(T + 1),
      divKr: new Float64Array(T + 1),
      divLt: new Float64Array(T + 1),
      divSt: new Float64Array(T + 1),
      divCash: new Float64Array(T + 1),
    };
  }

  const snapAt = (t: number) => {
    const us = vals[0] + vals[1] + vals[2] + vals[3];
    const V = us + vals[4] + vals[5] + vals[6] + vals[7];
    const nw = V - debt;
    if (nwMat) nwMat[t][s] = nw;
    if (det) {
      det.us[t] = us;
      det.kr[t] = vals[4];
      det.lt[t] = vals[5];
      det.st[t] = vals[6];
      det.cash[t] = vals[7];
      det.debt[t] = debt;
      det.nw[t] = nw;
    }
    return nw;
  };
  snapAt(0);

  for (let t = 1; t <= T; t++) {
    // 1. Asset capital returns & dividends
    let fEq = 0;
    if (M.boot) {
      const B = M.boot;
      if (bootLeft <= 0) {
        bootK = Math.floor(rng() * (B.n - B.block + 1));
        bootLeft = B.block;
      } else {
        bootK++;
      }
      bootLeft--;
    } else if (M.fatTail) {
      const FT = M.fatTail;
      const u = rawU!;
      const cz = corrZ!;
      for (let i = 0; i < A; i++) u[i] = normal();
      let chiSq = 0;
      for (let k = 0; k < FT.df; k++) {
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

    let divPool = 0;
    for (let i = 0; i < A; i++) {
      let rTot: number;
      if (M.boot) {
        rTot = M.boot.mat[i][bootK];
      } else if (M.fatTail) {
        rTot = Math.exp(M.fatTail.muLog[i] + M.sgM[i] * corrZ![i]) - 1;
      } else {
        let z: number;
        if (M.risky[i]) z = sqR * fEq + sqR1 * normal();
        else if (M.bondB[i] !== 0) {
          z = M.bondB[i] * fEq + Math.sqrt(1 - M.bondB[i] * M.bondB[i]) * normal();
        } else {
          z = normal();
        }
        rTot = M.capM[i] + M.divM[i] + M.sgM[i] * z;
      }
      if (M.doCrash && t <= 36 && M.risky[i]) rTot += M.crashShift;
      if (rTot < -0.95) rTot = -0.95;

      const dM = M.divM[i];
      const rCap = dM > 0 ? Math.max(-0.95, rTot - dM) : rTot;
      const grossDiv = vals[i] * dM;
      vals[i] *= 1 + rCap;

      if (grossDiv > 0) {
        const netDiv = M.divTax ? grossDiv * (1 - 0.154) : grossDiv;
        const taxD = grossDiv - netDiv;
        totalDivTax += taxD;
        totalDivPaid += netDiv;
        if (det) {
          totalDivPaidReal += netDiv / M.inflF[t];
          totalDivTaxReal += taxD / M.inflF[t];
          if (i < 4) det.divUs[t] += netDiv;
          else if (i === 4) det.divKr[t] += netDiv;
          else if (i === 5) det.divLt[t] += netDiv;
          else if (i === 6) det.divSt[t] += netDiv;
          else det.divCash[t] += netDiv;
        }
        if (M.divReinvest) {
          if (M.rebalMode === 'none') vals[i] += netDiv;
          else divPool += netDiv;
        }
      }
    }

    // 2. Debt interest
    if (debt > 0) debt *= 1 + loanRateM;

    // 3. Net cashflow (contribution + reinvested dividends + inflow - outflow)
    let flow = M.contrib[t] + M.netFlow[t] + divPool;
    if (flow >= 0) {
      if (debt > 0) {
        const pay = Math.min(debt, flow);
        debt -= pay;
        flow -= pay;
      }
      if (flow > 0) {
        if (M.rebalMode === 'none') {
          for (let i = 0; i < A; i++) vals[i] += flow * W[i];
        } else {
          allocateBuy(vals, W, flow, defBuf, idxBuf);
        }
      }
    } else {
      const short = withdrawPortfolio(vals, -flow);
      if (short > 1e-6) {
        debt += short;
        hadShortfall = 1;
      }
    }

    // 4. Optional annual full rebalance in December
    if (M.annualRebal && t % 12 === 0) {
      let V = 0;
      for (let i = 0; i < A; i++) V += vals[i];
      for (let i = 0; i < A; i++) vals[i] = V * W[i];
    }

    const nw = snapAt(t);
    if (evtShortCounts) {
      for (let e = 0; e < M.activeEvents.length; e++) {
        if (M.activeEvents[e].checkT === t && debt > 1) evtShortCounts[e]++;
      }
    }
    if (t === T && finals) finals[s] = nw;
  }

  return { hadShortfall, det, totalDivPaid, totalDivTax, totalDivPaidReal, totalDivTaxReal };
}

export function quantileOfSorted(a: Float64Array, q: number): number {
  if (!a.length) return 0;
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

export function summarizeBuffers(
  M: SimModel,
  nwMat: Float64Array[],
  finals: Float64Array,
  evtShortCounts: Int32Array,
  shortPaths: number,
  elapsedMs: number,
): SimResult {
  const { N, T } = M;
  const qs: Array<[keyof SimPercentiles, number]> = [
    ['p10', 0.1],
    ['p25', 0.25],
    ['p50', 0.5],
    ['p75', 0.75],
    ['p90', 0.9],
  ];
  const pct: SimPercentiles = {
    p10: new Float64Array(T + 1),
    p25: new Float64Array(T + 1),
    p50: new Float64Array(T + 1),
    p75: new Float64Array(T + 1),
    p90: new Float64Array(T + 1),
  };
  for (let t = 0; t <= T; t++) {
    const sorted = Float64Array.from(nwMat[t]).sort();
    for (const [k, q] of qs) pct[k][t] = quantileOfSorted(sorted, q);
  }

  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => finals[a] - finals[b]);
  const medIdx = order[Math.floor((N - 1) / 2)];
  const medRun = simulateSinglePath(M, medIdx, null, null, null, true);
  const medDetail = medRun.det!;

  const inflEnd = M.inflF[T];
  let beatTarget = 0;
  let beatBench = 0;
  let sumFinal = 0;
  for (let s = 0; s < N; s++) {
    sumFinal += finals[s];
    const realNW = finals[s] / inflEnd;
    if (realNW >= M.targetReal) beatTarget++;
    if (realNW >= HOUSEHOLD_BENCHMARK_MAN) beatBench++;
  }

  // Cumulative principal (nominal)
  const cumPrinNom = new Float64Array(T + 1);
  cumPrinNom[0] = M.initWealth;
  for (let t = 1; t <= T; t++) {
    cumPrinNom[t] = cumPrinNom[t - 1] + M.contrib[t] + Math.max(0, M.netFlow[t]);
  }

  // Tax credit bonus estimation (Pension + IRP up to 900만원/yr * taxRate compounded at portfolio expected return)
  let portMu = 0;
  for (let i = 0; i < M.A; i++) portMu += M.W[i] * (Math.pow(1 + M.muM[i], 12) - 1);
  let taxBonusNom = 0;
  for (let y = 0; y < M.Y; y++) {
    const yrContrib = M.contrib[y * 12 + 1] * 12;
    const eligible = Math.min(900, yrContrib);
    taxBonusNom = taxBonusNom * (1 + portMu) + eligible * M.taxRate;
  }

  return {
    M,
    N,
    T,
    pct,
    finalsSorted: Float64Array.from(finals).sort(),
    meanFinal: sumFinal / N,
    medDetail,
    cumPrinNom,
    medDivPaid: medRun.totalDivPaid,
    medDivTax: medRun.totalDivTax,
    medDivPaidReal: medRun.totalDivPaidReal,
    medDivTaxReal: medRun.totalDivTaxReal,
    pTarget: beatTarget / N,
    pBench: beatBench / N,
    pShortfall: shortPaths / N,
    evtShortProbs: Array.from(evtShortCounts, (c) => c / N),
    taxBonusNom,
    elapsedMs,
  };
}

/** Synchronous batch execution (used for instant 1,000-run updates) */
export function executeMonteCarloSync(M: SimModel): SimResult {
  const { N, T } = M;
  const nwMat = Array.from({ length: T + 1 }, () => new Float64Array(N));
  const finals = new Float64Array(N);
  const evtShortCounts = new Int32Array(M.activeEvents.length);
  let shortPaths = 0;
  const t0 = performance.now();

  for (let s = 0; s < N; s++) {
    const r = simulateSinglePath(M, s, nwMat, finals, evtShortCounts, false);
    if (r.hadShortfall) shortPaths++;
  }
  return summarizeBuffers(M, nwMat, finals, evtShortCounts, shortPaths, performance.now() - t0);
}

/** Asynchronous chunked execution (used for 5,000-run precision mode) */
export async function executeMonteCarloAsync(
  M: SimModel,
  onProgress?: (fraction: number) => void,
): Promise<SimResult> {
  const { N, T } = M;
  const nwMat = Array.from({ length: T + 1 }, () => new Float64Array(N));
  const finals = new Float64Array(N);
  const evtShortCounts = new Int32Array(M.activeEvents.length);
  let shortPaths = 0;
  const chunk = Math.max(100, Math.round(90000 / T));
  const t0 = performance.now();

  for (let s = 0; s < N; s++) {
    const r = simulateSinglePath(M, s, nwMat, finals, evtShortCounts, false);
    if (r.hadShortfall) shortPaths++;
    if ((s + 1) % chunk === 0 || s === N - 1) {
      if (onProgress) onProgress((s + 1) / N);
      await new Promise<void>((res) => setTimeout(res, 0));
    }
  }
  return summarizeBuffers(M, nwMat, finals, evtShortCounts, shortPaths, performance.now() - t0);
}

/** Worst-case binomial 95% confidence interval half-width in percentage points (p = 0.5). */
export function calcMaxCi95Pct(n: number): number {
  return +(1.96 * Math.sqrt(0.25 / Math.max(1, n)) * 100).toFixed(1);
}

/** Cancellable async chunked Monte Carlo runner for background auto-refinement & precision runs. */
export async function executeMonteCarloAsyncCancellable(
  M: SimModel,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean,
): Promise<SimResult | null> {
  const { N, T } = M;
  const nwMat = Array.from({ length: T + 1 }, () => new Float64Array(N));
  const finals = new Float64Array(N);
  const evtShortCounts = new Int32Array(M.activeEvents.length);
  let shortPaths = 0;
  const chunk = Math.max(100, Math.round(90000 / T));
  const t0 = performance.now();

  for (let s = 0; s < N; s++) {
    const r = simulateSinglePath(M, s, nwMat, finals, evtShortCounts, false);
    if (r.hadShortfall) shortPaths++;
    if ((s + 1) % chunk === 0 || s === N - 1) {
      if (isCancelled?.()) return null;
      if (onProgress) onProgress((s + 1) / N);
      await new Promise<void>((res) => setTimeout(res, 0));
      if (isCancelled?.()) return null;
    }
  }
  if (isCancelled?.()) return null;
  return summarizeBuffers(M, nwMat, finals, evtShortCounts, shortPaths, performance.now() - t0);
}

