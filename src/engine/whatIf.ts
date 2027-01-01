import type {
  DivCompRow,
  HistoricalDB,
  SavingsSensRow,
  SimOptions,
  SimResult,
  SimState,
} from '../types/simulator';
import { prepareSimModel } from './model';
import { executeMonteCarloSync } from './monteCarlo';

export interface WhatIfCallbacks {
  isCancelled: () => boolean;
  onSavingsReady: (rows: SavingsSensRow[], baseN: number) => void;
  onDividendReady: (rows: DivCompRow[], baseN: number) => void;
}

const YIELD = () => new Promise<void>((r) => setTimeout(r, 0));

export async function runWhatIfComparisons(
  state: SimState,
  db: HistoricalDB,
  baseSim: SimResult,
  stressOpts: Pick<SimOptions, 'crash' | 'inflOverride' | 'pause'>,
  cb: WhatIfCallbacks,
): Promise<void> {
  const baseN = Math.min(1000, baseSim.N);
  const commonOpts: SimOptions = {
    N: baseN,
    crash: stressOpts.crash,
    inflOverride: stressOpts.inflOverride,
    pause: stressOpts.pause,
  };

  const runVariant = (patch: Partial<SimState>) =>
    executeMonteCarloSync(prepareSimModel({ ...state, ...patch }, db, commonOpts));

  // 1) Savings ±10% sensitivity: -20%, -10%, 0%, +10%, +20%
  const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
  const sensRows: SavingsSensRow[] = [];
  for (const d of deltas) {
    await YIELD();
    if (cb.isCancelled()) return;
    const saveAmt = Math.max(0, Math.round(state.monthlySave * (1 + d)));
    const sim = d === 0 && baseSim.N === baseN ? baseSim : runVariant({ monthlySave: saveAmt });
    const T = sim.T;
    const inflEnd = sim.M.inflF[T];
    sensRows.push({
      delta: d,
      saveAmt,
      isCurrent: d === 0,
      nom50: sim.pct.p50[T],
      real50: sim.pct.p50[T] / inflEnd,
      pTarget: sim.pTarget,
    });
  }
  if (cb.isCancelled()) return;
  cb.onSavingsReady(sensRows, baseN);

  // 2) Dividend 2×2 Matrix: (reinvest: true/false) × (divTax: false/true)
  const combos = [
    { reinvest: true, tax: false, title: '재투자 ON · 세전', sub: '절세계좌 (연금·ISA)' },
    { reinvest: true, tax: true, title: '재투자 ON · 15.4% 징수', sub: '일반계좌 복리' },
    { reinvest: false, tax: false, title: '미재투자 · 세전', sub: '배당 인출·소비' },
    { reinvest: false, tax: true, title: '미재투자 · 15.4% 징수', sub: '일반계좌 현금수령' },
  ];
  const divRows: DivCompRow[] = [];
  for (const c of combos) {
    await YIELD();
    if (cb.isCancelled()) return;
    const isCurrent = c.reinvest === state.divReinvest && c.tax === state.divTax;
    const sim =
      isCurrent && baseSim.N === baseN
        ? baseSim
        : runVariant({ divReinvest: c.reinvest, divTax: c.tax });
    const T = sim.T;
    const inflEnd = sim.M.inflF[T];
    divRows.push({
      ...c,
      isCurrent,
      nom50: sim.pct.p50[T],
      real50: sim.pct.p50[T] / inflEnd,
      divPaidNom: sim.medDivPaid,
      divPaidReal: sim.medDivPaidReal,
      divTaxNom: sim.medDivTax,
      divTaxReal: sim.medDivTaxReal,
    });
  }
  if (cb.isCancelled()) return;
  cb.onDividendReady(divRows, baseN);
}
