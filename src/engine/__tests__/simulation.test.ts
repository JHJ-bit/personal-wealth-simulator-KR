import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { makeDefaultState } from '../../state/defaults';
import { prepareSimModel } from '../model';
import { executeMonteCarloAsync, executeMonteCarloSync } from '../monteCarlo';

const db = buildHistoricalDB();

describe('Monte Carlo simulation golden parity with legacy index.html', () => {
  it('matches default parametric 1,000-run golden outputs within 1e-6', () => {
    const res = executeMonteCarloSync(prepareSimModel(makeDefaultState(), db, { N: 1000 }));
    const T = res.T;
    expect(res.N).toBe(1000);
    expect(T).toBe(240);
    expect(res.pct.p10[T]).toBeCloseTo(149417.29394940755, 6);
    expect(res.pct.p25[T]).toBeCloseTo(188557.91080958315, 6);
    expect(res.pct.p50[T]).toBeCloseTo(250829.9599920171, 6);
    expect(res.pct.p75[T]).toBeCloseTo(343831.00267409754, 6);
    expect(res.pct.p90[T]).toBeCloseTo(482698.9988762022, 6);
    expect(res.meanFinal).toBeCloseTo(300538.55352686153, 6);
    expect(res.pTarget).toBeCloseTo(0.098, 10);
    expect(res.pBench).toBeCloseTo(1, 10);
    expect(res.pShortfall).toBeCloseTo(0.003, 10);
    expect(res.evtShortProbs).toEqual([0, 0.003]);
    expect(res.medDivPaid).toBeCloseTo(29092.81712277194, 6);
    expect(res.medDivTax).toBeCloseTo(0, 6);
    expect(res.taxBonusNom).toBeCloseTo(0, 6);
  });

  it('matches bootstrap (block=6, N=500) golden outputs within 1e-6', () => {
    const state = { ...makeDefaultState(), engine: 'bootstrap' as const, blockMonths: 6 };
    const res = executeMonteCarloSync(prepareSimModel(state, db, { N: 500 }));
    const T = res.T;
    expect(res.pct.p10[T]).toBeCloseTo(179932.96983366503, 6);
    expect(res.pct.p25[T]).toBeCloseTo(248376.25365120394, 6);
    expect(res.pct.p50[T]).toBeCloseTo(373360.51819762506, 6);
    expect(res.pct.p75[T]).toBeCloseTo(605444.1993360324, 6);
    expect(res.pct.p90[T]).toBeCloseTo(1011977.4801064213, 6);
    expect(res.meanFinal).toBeCloseTo(550980.025001608, 6);
    expect(res.pTarget).toBeCloseTo(0.354, 10);
    expect(res.pBench).toBeCloseTo(0.998, 10);
    expect(res.pShortfall).toBeCloseTo(0.022, 10);
    expect(res.evtShortProbs).toEqual([0, 0.022]);
    expect(res.medDivPaid).toBeCloseTo(44054.78874230449, 6);
  });

  it('matches stressed (crash + highInfl + pause, N=500) golden outputs within 1e-6', () => {
    const res = executeMonteCarloSync(
      prepareSimModel(makeDefaultState(), db, {
        N: 500,
        crash: true,
        inflOverride: 0.045,
        pause: true,
      }),
    );
    const T = res.T;
    expect(res.pct.p10[T]).toBeCloseTo(109618.99740727516, 6);
    expect(res.pct.p25[T]).toBeCloseTo(132944.09182216664, 6);
    expect(res.pct.p50[T]).toBeCloseTo(168519.7644285424, 6);
    expect(res.pct.p75[T]).toBeCloseTo(221148.6159031014, 6);
    expect(res.pct.p90[T]).toBeCloseTo(300992.80504338344, 6);
    expect(res.meanFinal).toBeCloseTo(196223.2198311322, 6);
    expect(res.pTarget).toBeCloseTo(0.008, 10);
    expect(res.pBench).toBeCloseTo(0.842, 10);
    expect(res.pShortfall).toBeCloseTo(0.104, 10);
    expect(res.evtShortProbs).toEqual([0, 0.104]);
    expect(res.medDivPaidReal).toBeCloseTo(12627.08286844764, 6);
  });

  it('matches dividend + 15.4% withholding + 16.5% tax bonus variant within 1e-6', () => {
    const state = {
      ...makeDefaultState(),
      divReinvest: false,
      divTax: true,
      taxRate: 0.165,
    };
    const res = executeMonteCarloSync(prepareSimModel(state, db, { N: 500 }));
    const T = res.T;
    expect(res.pct.p10[T]).toBeCloseTo(117196.74122898806, 6);
    expect(res.pct.p25[T]).toBeCloseTo(145361.45810028835, 6);
    expect(res.pct.p50[T]).toBeCloseTo(188736.509675988, 6);
    expect(res.pct.p75[T]).toBeCloseTo(254626.93739668664, 6);
    expect(res.pct.p90[T]).toBeCloseTo(373521.1922248297, 6);
    expect(res.meanFinal).toBeCloseTo(233610.8512594844, 6);
    expect(res.pTarget).toBeCloseTo(0.058, 10);
    expect(res.pBench).toBeCloseTo(0.986, 10);
    expect(res.medDivPaid).toBeCloseTo(37703.06658999385, 6);
    expect(res.medDivTax).toBeCloseTo(6863.2059750107, 6);
    expect(res.medDivPaidReal).toBeCloseTo(28182.530977356226, 6);
    expect(res.medDivTaxReal).toBeCloseTo(5130.153393041202, 6);
    expect(res.taxBonusNom).toBeCloseTo(7456.990714829815, 6);
  });

  it('produces identical results between sync and async chunked execution', async () => {
    const M1 = prepareSimModel(makeDefaultState(), db, { N: 300 });
    const M2 = prepareSimModel(makeDefaultState(), db, { N: 300 });
    const syncRes = executeMonteCarloSync(M1);
    const asyncRes = await executeMonteCarloAsync(M2);
    expect(asyncRes.pct.p50[syncRes.T]).toBe(syncRes.pct.p50[syncRes.T]);
    expect(asyncRes.meanFinal).toBe(syncRes.meanFinal);
    expect(asyncRes.pTarget).toBe(syncRes.pTarget);
  });
});
