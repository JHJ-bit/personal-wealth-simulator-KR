export type AssetKey =
  | 'SP500'
  | 'NDX'
  | 'SOXX'
  | 'SCHD'
  | 'KOSPI'
  | 'TLT'
  | 'SHY'
  | 'CASH';

export type TopGroupId = 'us' | 'kr' | 'ltbond' | 'stbond' | 'cash';
export type TopPresetKey = 'agg' | 'bal' | 'safe';
export type UsPresetKey = 'equal' | 'core' | 'growth' | 'div' | 'half' | 'sp100';
export type EventTemplateKey = 'wedding' | 'house' | 'child' | 'edu' | 'inflow';
export type PersonaKey = 'starter' | 'fire' | 'family' | 'retire';

export type EventKind = 'outflow' | 'inflow';
export type EventMode = 'once' | 'annual' | 'monthly';
export type EngineMode = 'parametric' | 'bootstrap' | 'fat_tail';
export type RebalMode = 'contrib' | 'annual' | 'none';
export type ViewMode = 'real' | 'nominal';
export type DivViewMode = 'annual' | 'cum';
export type SheetId = 'planner' | 'lab' | 'data';
export type SubTabId = 'alloc' | 'table' | 'dist';
export type MobileSubTabId = 'alloc' | 'table' | 'dist' | 'whatif';
export type MobileTabId = 'planner' | 'lab' | 'portfolio' | 'events' | 'data';
export type RawViewId = 'annual' | 'monthly' | 'growth';
export type StressKey = 'crash' | 'highInfl' | 'pause';
export type ShellMode = 'auto' | 'desktop' | 'mobile';

export type HelpKey =
  | 'engine'
  | 'inflation'
  | 'rho'
  | 'rebal'
  | 'block'
  | 'taxRate'
  | 'divReinvest'
  | 'divTax'
  | 'seed';

export type MetricId = 'GROUP_US' | AssetKey;

export interface AssetDef {
  key: AssetKey;
  name: string;
  short: string;
  group: TopGroupId;
  muCap: number;
  div: number;
  sigma: number;
  risky: 0 | 1;
  bondBeta: number;
  color: string;
  rationale: string;
  role: string;
}

export interface TopGroupDef {
  id: TopGroupId;
  name: string;
  color: string;
  risky: boolean;
  expandable?: boolean;
  assetKey?: AssetKey;
}

export interface UsEtfDef {
  id: 'sp500' | 'ndx' | 'soxx' | 'schd';
  key: AssetKey;
  name: string;
  color: string;
}

export interface LifeEvent {
  on: boolean;
  icon: string;
  name: string;
  kind: EventKind;
  mode: EventMode;
  year: number;
  endYear: number;
  amount: number;
  infl: boolean;
}

export interface AssetParam {
  muTotal: number;
  sigma: number;
}

export interface SimState {
  currentAge?: number | null;
  years: number;
  initWealth: number;
  monthlySave: number;
  saveGrowth: number;
  targetReal: number;
  topWeights: [number, number, number, number, number];
  topLocks: [boolean, boolean, boolean, boolean, boolean];
  usWeights: [number, number, number, number];
  usLocks: [boolean, boolean, boolean, boolean];
  usOpen: boolean;
  engine: EngineMode;
  inflation: number;
  rho: number;
  rebal: RebalMode;
  blockMonths: number;
  taxRate: number;
  divReinvest: boolean;
  divTax: boolean;
  seed: number;
  assetParams: Record<AssetKey, AssetParam>;
  events: LifeEvent[];
}

export interface HistoricalDB {
  id: string;
  name: string;
  dates: string[];
  series: Record<string, Float64Array>;
  labels: Record<string, string>;
}

export interface SeriesStats {
  n: number;
  mult: number;
  cagr: number;
  arith: number;
  vol: number;
  mdd: number;
  worstM: number;
  bestM: number;
  winRate: number;
  bestY: number;
  worstY: number;
  bestYLabel: string;
  worstYLabel: string;
  annualMap: Record<string, number>;
  years: string[];
}

export interface ActiveEventMeta {
  ev: LifeEvent;
  checkT: number;
  yLabel: string;
}

export interface SimOptions {
  N?: number;
  inflOverride?: number | null;
  crash?: boolean;
  pause?: boolean;
}

export interface FatTailModel {
  L: Float64Array; // flat A*A lower-triangular Cholesky matrix
  df: number; // Student-t degrees of freedom (5)
  muLog: Float64Array; // Jensen-corrected log-normal monthly drift
}

export interface SimModel {
  Y: number;
  T: number;
  N: number;
  A: number;
  W: Float64Array;
  muM: Float64Array;
  capM: Float64Array;
  divM: Float64Array;
  sgM: Float64Array;
  risky: Uint8Array;
  bondB: Float64Array;
  boot: { n: number; block: number; mat: Float64Array[] } | null;
  fatTail: FatTailModel | null;
  rho: number;
  rebalMode: RebalMode;
  annualRebal: boolean;
  divReinvest: boolean;
  divTax: boolean;
  seed: number;
  initWealth: number;
  inflF: Float64Array;
  inf: number;
  contrib: Float64Array;
  netFlow: Float64Array;
  activeEvents: ActiveEventMeta[];
  doCrash: boolean;
  crashShift: number;
  targetReal: number;
  taxRate: number;
}

export interface SimDetailSeries {
  us: Float64Array;
  kr: Float64Array;
  lt: Float64Array;
  st: Float64Array;
  cash: Float64Array;
  debt: Float64Array;
  nw: Float64Array;
  divUs: Float64Array;
  divKr: Float64Array;
  divLt: Float64Array;
  divSt: Float64Array;
  divCash: Float64Array;
}

export interface SimPercentiles {
  p10: Float64Array;
  p25: Float64Array;
  p50: Float64Array;
  p75: Float64Array;
  p90: Float64Array;
}

export interface SimResult {
  M: SimModel;
  N: number;
  T: number;
  pct: SimPercentiles;
  finalsSorted: Float64Array;
  meanFinal: number;
  medDetail: SimDetailSeries;
  cumPrinNom: Float64Array;
  medDivPaid: number;
  medDivTax: number;
  medDivPaidReal: number;
  medDivTaxReal: number;
  pTarget: number;
  pBench: number;
  pShortfall: number;
  evtShortProbs: number[];
  taxBonusNom: number;
  elapsedMs: number;
}

export interface PinnedSnap {
  label: string;
  T: number;
  p50Nom: Float64Array;
  p50Real: Float64Array;
  p10Real: number;
}

export interface SavingsSensRow {
  delta: number;
  saveAmt: number;
  isCurrent: boolean;
  nom50: number;
  real50: number;
  pTarget: number;
}

export interface DivCompRow {
  reinvest: boolean;
  tax: boolean;
  title: string;
  sub: string;
  isCurrent: boolean;
  nom50: number;
  real50: number;
  divPaidNom: number;
  divPaidReal: number;
  divTaxNom: number;
  divTaxReal: number;
}

export interface AssetMetrics {
  title: string;
  muTotal: number;
  cap: number;
  div: number;
  sigma: number;
  cagr: number;
  mdd: number;
  worstM: number;
  worstY: number;
  worstYLabel: string;
  winRate: number;
  rationale: string;
  role: string;
}

export interface HelpContent {
  title: string;
  meaning: string;
  avg: string;
}

export type StrategyTier = 'simple' | 'classic' | 'focused' | 'complex';

export interface StrategyPreset {
  id: string;
  name: string;
  shortName: string;
  tier: StrategyTier;
  tierLabel: string;
  tagline: string;
  topWeights: [number, number, number, number, number];
  usWeights: [number, number, number, number];
  rebal: RebalMode;
  etfGuide: string[];
  strongWhen: string[];
  weakWhen: string[];
  suitableFor: string;
}

export type GoalFeasibility = 'easy' | 'moderate' | 'challenging' | 'extreme';

export interface GoalRequirementResult {
  reqNominalCagr: number;
  reqRealCagr: number;
  alreadyAchievable: boolean;
  unrealistic: boolean;
  feasibility: GoalFeasibility;
  totalPrincipalNom: number;
  totalOutflowNom: number;
  terminalAtZeroReal: number;
  savingsPlus20ReqNom: number;
  horizonPlus5ReqNom: number | null;
}

export interface StrategyEvalResult {
  preset: StrategyPreset;
  isCurrentPortfolio?: boolean;
  expectedMu: number;
  expectedGeoMu: number;
  expectedDiv: number;
  expectedSigma: number;
  histCagr: number;
  histMdd: number;
  pTarget: number | null;
  pBench: number | null;
  pShortfall: number | null;
  p10Real: number | null;
  p50Real: number | null;
  p90Real: number | null;
  p10Nom: number | null;
  p50Nom: number | null;
  p90Nom: number | null;
  mcReady: boolean;
  evalN?: number;
}

export interface TolerableRiskSummary {
  mode: 'achievable' | 'stretch' | 'pending';
  minSigma: number;
  maxSigma: number;
  minHistMdd: number;
  maxHistMdd: number;
  recommended: StrategyEvalResult | null;
  bestProbStrategy: StrategyEvalResult | null;
  achieverCount: number;
  highConfidenceCount: number;
}

export type ExpectedReturnReality =
  | 'conservative'
  | 'realistic'
  | 'aggressive'
  | 'overoptimistic';

export interface ExpectedReturnGuideResult {
  expectedNomReturn: number;
  expectedRealReturn: number;
  projectedReal: number;
  projectedNom: number;
  gapReal: number;
  achievementRatio: number;
  meetsTarget: boolean;
  reqMonthlySave: number;
  deltaMonthlySave: number;
  reqYears: number | null; // null if > 50 years needed
  applyYears: number | null; // integer 3..50 for 1-click apply
  deltaYears: number | null;
  realisticTargetReal: number;
  realityTier: ExpectedReturnReality;
  noStrategyReachesReturn: boolean;
  maxPresetExpectedMu: number;
  matchedStrategies: StrategyEvalResult[];
  matchedSigmaMin: number;
  matchedSigmaMax: number;
  matchedWorstMdd: number;
}

export interface StrategyCurveSeries {
  id: string;
  name: string;
  shortName: string;
  isCurrent: boolean;
  p50Real: Float64Array;
  p10Real: Float64Array;
  p50Nom: Float64Array;
  p10Nom: Float64Array;
}

export interface SimKpiSnapshot {
  p50Real: number;
  p50Nom: number;
  p10Real: number;
  pTarget: number;
  reqNom: number;
}

export interface ChangeDeltaSummary {
  label: string;
  dP50Real: number;
  dP50Nom: number;
  dP10Real: number;
  dPTarget: number;
  dReqNom: number;
  at: number;
}

