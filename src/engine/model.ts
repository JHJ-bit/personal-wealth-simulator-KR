import { ASSET_DEFS } from '../data/assets';
import type {
  ActiveEventMeta,
  FatTailModel,
  HistoricalDB,
  SimModel,
  SimOptions,
  SimState,
} from '../types/simulator';
import { choleskyDecompose, computeEmpiricalCorrelation } from './correlation';

/** Build monthly simulation model (all amounts in 만원 internally) */
export function prepareSimModel(
  state: SimState,
  db: HistoricalDB,
  opts: SimOptions = {},
): SimModel {
  const Y = Math.max(3, Math.min(50, state.years | 0));
  const T = Y * 12;
  const N = opts.N || 1000;
  const inf = opts.inflOverride != null ? opts.inflOverride : state.inflation;
  const doCrash = !!opts.crash;
  const doPause = !!opts.pause;

  const A = ASSET_DEFS.length;
  const W = new Float64Array(A);
  const usW = state.topWeights[0] / 100;
  for (let i = 0; i < 4; i++) W[i] = usW * (state.usWeights[i] / 100);
  W[4] = state.topWeights[1] / 100; // KOSPI
  W[5] = state.topWeights[2] / 100; // TLT
  W[6] = state.topWeights[3] / 100; // SHY
  W[7] = state.topWeights[4] / 100; // CASH

  const muM = new Float64Array(A);
  const capM = new Float64Array(A);
  const divM = new Float64Array(A);
  const sgM = new Float64Array(A);
  const risky = new Uint8Array(A);
  const bondB = new Float64Array(A);

  ASSET_DEFS.forEach((d, i) => {
    const custom = state.assetParams[d.key] || { muTotal: d.muCap + d.div, sigma: d.sigma };
    const totM = Math.pow(1 + custom.muTotal, 1 / 12) - 1;
    const divAnnual = Math.min(Math.max(0, custom.muTotal), d.div);
    divM[i] = divAnnual / 12;
    capM[i] = totM - divM[i];
    muM[i] = totM;
    sgM[i] = custom.sigma / Math.sqrt(12);
    risky[i] = d.risky;
    bondB[i] = d.bondBeta;
  });

  // Crash shock shift: ~ -30% cumulative over first 36 months on equities
  const crashShift = -0.0115;

  let boot: SimModel['boot'] = null;
  if (state.engine === 'bootstrap') {
    const n = db.dates.length;
    const block = Math.max(1, Math.min(n, state.blockMonths | 0));
    const mat = ASSET_DEFS.map((d) => db.series[d.key] || db.series.SP500);
    boot = { n, block, mat };
  }

  let fatTail: FatTailModel | null = null;
  if (state.engine === 'fat_tail') {
    const corr = computeEmpiricalCorrelation(db, 0.05);
    const L = choleskyDecompose(corr, A);
    const muLog = new Float64Array(A);
    for (let i = 0; i < A; i++) {
      muLog[i] = Math.log(Math.max(1e-6, 1 + muM[i])) - 0.5 * sgM[i] * sgM[i];
    }
    fatTail = { L, df: 5, muLog };
  }

  const inflF = new Float64Array(T + 1);
  for (let t = 0; t <= T; t++) inflF[t] = Math.pow(1 + inf, t / 12);

  // Monthly contribution & net event cashflows
  const contrib = new Float64Array(T + 1);
  const netFlow = new Float64Array(T + 1);
  for (let t = 1; t <= T; t++) {
    const yIdx = ((t - 1) / 12) | 0;
    const yNum = yIdx + 1;
    const paused = doPause && (yNum === 4 || yNum === 5);
    contrib[t] = paused ? 0 : state.monthlySave * Math.pow(1 + state.saveGrowth, yIdx);
  }

  const activeEvents: ActiveEventMeta[] = [];
  state.events.forEach((ev) => {
    if (!ev.on || !(ev.amount > 0)) return;
    const sign = ev.kind === 'inflow' ? 1 : -1;
    const y1 = Math.max(1, ev.year | 0);
    const y2 = ev.mode === 'once' ? y1 : Math.max(y1, ev.endYear | 0);
    if (y1 > Y) return;

    if (ev.mode === 'once') {
      const t = (y1 - 1) * 12 + 6;
      if (t <= T) {
        const f = ev.infl ? inflF[t] : 1;
        netFlow[t] += sign * ev.amount * f;
        activeEvents.push({ ev, checkT: t, yLabel: `${y1}년차` });
      }
    } else if (ev.mode === 'annual') {
      for (let y = y1; y <= Math.min(Y, y2); y++) {
        const t = (y - 1) * 12 + 6;
        const f = ev.infl ? inflF[t] : 1;
        netFlow[t] += sign * ev.amount * f;
      }
      activeEvents.push({
        ev,
        checkT: (Math.min(Y, y2) - 1) * 12 + 6,
        yLabel: `${y1}~${Math.min(Y, y2)}년차(매년)`,
      });
    } else {
      for (let y = y1; y <= Math.min(Y, y2); y++) {
        for (let m = 1; m <= 12; m++) {
          const t = (y - 1) * 12 + m;
          if (t <= T) {
            const f = ev.infl ? inflF[t] : 1;
            netFlow[t] += sign * ev.amount * f;
          }
        }
      }
      activeEvents.push({
        ev,
        checkT: Math.min(T, y2 * 12),
        yLabel: `${y1}~${Math.min(Y, y2)}년차(매월)`,
      });
    }
  });

  return {
    Y,
    T,
    N,
    A,
    W,
    muM,
    capM,
    divM,
    sgM,
    risky,
    bondB,
    boot,
    fatTail,
    rho: Math.max(0, Math.min(0.95, state.rho)),
    rebalMode: state.rebal || 'contrib',
    annualRebal: state.rebal === 'annual',
    divReinvest: state.divReinvest !== false,
    divTax: !!state.divTax,
    seed: state.seed >>> 0 || 20261207,
    initWealth: state.initWealth,
    inflF,
    inf,
    contrib,
    netFlow,
    activeEvents,
    doCrash,
    crashShift,
    targetReal: state.targetReal,
    taxRate: state.taxRate,
  };
}
