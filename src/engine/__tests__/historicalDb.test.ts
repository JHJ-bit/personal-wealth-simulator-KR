import { describe, expect, it } from 'vitest';
import { HISTORICAL_ANCHORS } from '../../data/historicalAnchors';
import { buildHistoricalDB, calcSeriesStats } from '../../data/historicalDb';

const GOLDEN_STATS = {
  SP500: { cagr: 0.10354173527714883, vol: 0.15720690688360037, mdd: -0.4747647496871873, worstM: -0.14878631494973446, worstY: -0.36999999999999966, winRate: 0.6166666666666667, mult: 7.1742292654806255 },
  NDX: { cagr: 0.14705645078127838, vol: 0.20126613227901505, mdd: -0.5027378453962212, worstM: -0.19351107052341726, worstY: -0.41600000000000015, winRate: 0.5916666666666667, mult: 15.548762589700177 },
  SOXX: { cagr: 0.14124187377831587, vol: 0.2765976330687512, mdd: -0.7259845453415859, worstM: -0.2726243451049253, worstY: -0.5049999999999999, winRate: 0.5708333333333333, mult: 14.046042013821074 },
  SCHD: { cagr: 0.10272866813409287, vol: 0.14230312940835918, mdd: -0.3844967717252967, worstM: -0.14314926185199026, worstY: -0.2450000000000001, winRate: 0.6166666666666667, mult: 7.069249428637949 },
  KOSPI: { cagr: 0.06796826825889446, vol: 0.18190400517217514, mdd: -0.44193719801293607, worstM: -0.12631670616078156, worstY: -0.3900000000000001, winRate: 0.5666666666666667, mult: 3.725349133564074 },
  TLT: { cagr: 0.03176279797465331, vol: 0.11896941644329488, mdd: -0.4625394610792042, worstM: -0.09636168888378148, worstY: -0.31200000000000006, winRate: 0.5583333333333333, mult: 1.8689483151293034 },
  SHY: { cagr: 0.01859413906426255, vol: 0.011903167905079596, mdd: -0.046661323874257254, worstM: -0.008326578477988409, worstY: -0.03900000000000026, winRate: 0.675, mult: 1.445517849582014 },
  CASH: { cagr: 0.02632903389937824, vol: 0.003667876031089255, mdd: -0.00032625956472276396, worstM: -0.00032625956472278, worstY: 0.007999999999999119, winRate: 0.9916666666666667, mult: 1.6816371667304038 },
};

describe('buildHistoricalDB & calcSeriesStats', () => {
  const db = buildHistoricalDB();

  it('builds 240 monthly entries from 2005-01 to 2024-12', () => {
    expect(db.dates).toHaveLength(240);
    expect(db.dates[0]).toBe('2005-01');
    expect(db.dates[239]).toBe('2024-12');
  });

  it('matches every annual anchor compound return within 1e-6', () => {
    for (const [key, anchor] of Object.entries(HISTORICAL_ANCHORS.assets)) {
      const stats = calcSeriesStats(db.series[key], db.dates);
      anchor.annual.forEach((pct, yIdx) => {
        const yr = String(HISTORICAL_ANCHORS.startYear + yIdx);
        expect(Math.abs(stats.annualMap[yr] - pct / 100)).toBeLessThan(1e-6);
      });
    }
  });

  it('matches legacy golden stats for all 8 core assets', () => {
    for (const [key, expected] of Object.entries(GOLDEN_STATS)) {
      const stats = calcSeriesStats(db.series[key], db.dates);
      expect(stats.cagr).toBeCloseTo(expected.cagr, 10);
      expect(stats.vol).toBeCloseTo(expected.vol, 10);
      expect(stats.mdd).toBeCloseTo(expected.mdd, 10);
      expect(stats.worstM).toBeCloseTo(expected.worstM, 10);
      expect(stats.worstY).toBeCloseTo(expected.worstY, 10);
      expect(stats.winRate).toBeCloseTo(expected.winRate, 10);
      expect(stats.mult).toBeCloseTo(expected.mult, 10);
    }
  });
});
