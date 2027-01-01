import { ASSET_DEFS } from '../data/assets';
import { EVENT_TEMPLATES } from '../data/presets';
import type { AssetKey, AssetParam, SimState } from '../types/simulator';

export function makeDefaultAssetParams(): Record<AssetKey, AssetParam> {
  const assetParams = {} as Record<AssetKey, AssetParam>;
  ASSET_DEFS.forEach((d) => {
    assetParams[d.key] = {
      muTotal: +(d.muCap + d.div).toFixed(4),
      sigma: d.sigma,
    };
  });
  return assetParams;
}

export function makeDefaultState(): SimState {
  return {
    currentAge: 35,
    years: 20,
    initWealth: 40000,
    monthlySave: 275,
    saveGrowth: 0.03,
    targetReal: 300000,
    topWeights: [75, 0, 5, 10, 10],
    topLocks: [false, true, true, false, false],
    usWeights: [25, 25, 25, 25],
    usLocks: [false, false, false, false],
    usOpen: true,
    engine: 'parametric',
    inflation: 0.025,
    rho: 0.55,
    rebal: 'contrib',
    blockMonths: 1,
    taxRate: 0,
    divReinvest: true,
    divTax: false,
    seed: 20261207,
    assetParams: makeDefaultAssetParams(),
    events: [
      { ...EVENT_TEMPLATES.wedding, on: true },
      { ...EVENT_TEMPLATES.house, on: true },
      { ...EVENT_TEMPLATES.child, on: false },
    ],
  };
}
