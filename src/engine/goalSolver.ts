import type {
  ExpectedReturnGuideResult,
  ExpectedReturnReality,
  GoalFeasibility,
  GoalRequirementResult,
  SimState,
  StrategyEvalResult,
  TolerableRiskSummary,
} from '../types/simulator';

const LOAN_RATE_M = 0.045 / 12;

export function simulateDeterministicTerminalReal(
  state: SimState,
  annualNomReturn: number,
  includeEvents = true,
): {
  terminalReal: number;
  totalPrincipalNom: number;
  totalOutflowNom: number;
} {
  const Y = Math.max(3, Math.min(50, state.years | 0));
  const T = Y * 12;
  const inf = state.inflation;
  const rM = Math.pow(Math.max(1e-6, 1 + annualNomReturn), 1 / 12) - 1;

  const inflF = new Float64Array(T + 1);
  for (let t = 0; t <= T; t++) inflF[t] = Math.pow(1 + inf, t / 12);

  const netFlow = new Float64Array(T + 1);
  let totalOutflowNom = 0;

  if (includeEvents) {
    state.events.forEach((ev) => {
      if (!ev.on || !(ev.amount > 0)) return;
      const sign = ev.kind === 'inflow' ? 1 : -1;
      const y1 = Math.max(1, ev.year | 0);
      const y2 = ev.mode === 'once' ? y1 : Math.max(y1, ev.endYear | 0);
      if (y1 > Y) return;

      if (ev.mode === 'once') {
        const t = (y1 - 1) * 12 + 6;
        if (t <= T) {
          const amt = ev.amount * (ev.infl ? inflF[t] : 1);
          netFlow[t] += sign * amt;
          if (sign < 0) totalOutflowNom += amt;
        }
      } else if (ev.mode === 'annual') {
        for (let y = y1; y <= Math.min(Y, y2); y++) {
          const t = (y - 1) * 12 + 6;
          const amt = ev.amount * (ev.infl ? inflF[t] : 1);
          netFlow[t] += sign * amt;
          if (sign < 0) totalOutflowNom += amt;
        }
      } else {
        for (let y = y1; y <= Math.min(Y, y2); y++) {
          for (let m = 1; m <= 12; m++) {
            const t = (y - 1) * 12 + m;
            if (t <= T) {
              const amt = ev.amount * (ev.infl ? inflF[t] : 1);
              netFlow[t] += sign * amt;
              if (sign < 0) totalOutflowNom += amt;
            }
          }
        }
      }
    });
  }

  let assets = Math.max(0, state.initWealth);
  let debt = 0;
  let totalPrincipalNom = assets;

  for (let t = 1; t <= T; t++) {
    assets *= 1 + rM;
    if (debt > 0) debt *= 1 + LOAN_RATE_M;

    const yIdx = ((t - 1) / 12) | 0;
    const contrib = state.monthlySave * Math.pow(1 + state.saveGrowth, yIdx);
    totalPrincipalNom += contrib + Math.max(0, netFlow[t]);

    let flow = contrib + netFlow[t];
    if (flow >= 0) {
      if (debt > 0) {
        const pay = Math.min(debt, flow);
        debt -= pay;
        flow -= pay;
      }
      assets += flow;
    } else {
      const need = -flow;
      if (assets >= need) {
        assets -= need;
      } else {
        debt += need - assets;
        assets = 0;
      }
    }
  }

  const terminalNom = assets - debt;
  return {
    terminalReal: terminalNom / inflF[T],
    totalPrincipalNom,
    totalOutflowNom,
  };
}

function solveBisectionNomReturn(state: SimState, includeEvents: boolean): {
  reqNom: number;
  alreadyAchievable: boolean;
  zeroResult: { terminalReal: number; totalPrincipalNom: number; totalOutflowNom: number };
} {
  const target = Math.max(0, state.targetReal);
  const zeroResult = simulateDeterministicTerminalReal(state, 0, includeEvents);

  if (zeroResult.terminalReal >= target) {
    let lo = -0.25;
    let hi = 0;
    if (simulateDeterministicTerminalReal(state, lo, includeEvents).terminalReal >= target) {
      return { reqNom: lo, alreadyAchievable: true, zeroResult };
    }
    for (let i = 0; i < 70; i++) {
      const mid = (lo + hi) / 2;
      if (simulateDeterministicTerminalReal(state, mid, includeEvents).terminalReal >= target) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return { reqNom: (lo + hi) / 2, alreadyAchievable: true, zeroResult };
  }

  let lo = 0;
  let hi = 0.5;
  while (hi < 2.0 && simulateDeterministicTerminalReal(state, hi, includeEvents).terminalReal < target) {
    hi *= 1.5;
  }
  if (hi > 2.0) hi = 2.0;

  if (simulateDeterministicTerminalReal(state, hi, includeEvents).terminalReal < target) {
    return { reqNom: hi, alreadyAchievable: false, zeroResult };
  }

  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (simulateDeterministicTerminalReal(state, mid, includeEvents).terminalReal >= target) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return { reqNom: (lo + hi) / 2, alreadyAchievable: false, zeroResult };
}

function classifyFeasibility(reqNominalCagr: number): GoalFeasibility {
  if (reqNominalCagr <= 0.045) return 'easy';
  if (reqNominalCagr <= 0.085) return 'moderate';
  if (reqNominalCagr <= 0.125) return 'challenging';
  return 'extreme';
}

export function solveRequiredReturn(
  state: SimState,
  includeEvents = true,
): GoalRequirementResult {
  const { reqNom, alreadyAchievable, zeroResult } = solveBisectionNomReturn(state, includeEvents);
  const reqRealCagr = (1 + reqNom) / (1 + state.inflation) - 1;

  // Lever 1: +20% monthly savings (or +50만원 if currently 0)
  const boostedSave = state.monthlySave > 0 ? Math.round(state.monthlySave * 1.2) : 50;
  const plus20 = solveBisectionNomReturn({ ...state, monthlySave: boostedSave }, includeEvents);

  // Lever 2: +5 years horizon (null if already >= 50)
  const horizonPlus5ReqNom =
    state.years >= 50
      ? null
      : solveBisectionNomReturn(
          { ...state, years: Math.min(50, state.years + 5) },
          includeEvents,
        ).reqNom;

  return {
    reqNominalCagr: reqNom,
    reqRealCagr,
    alreadyAchievable,
    unrealistic: reqNom > 0.15,
    feasibility: classifyFeasibility(reqNom),
    totalPrincipalNom: zeroResult.totalPrincipalNom,
    totalOutflowNom: zeroResult.totalOutflowNom,
    terminalAtZeroReal: zeroResult.terminalReal,
    savingsPlus20ReqNom: plus20.reqNom,
    horizonPlus5ReqNom,
  };
}

export function summarizeTolerableRisk(
  evals: readonly StrategyEvalResult[],
  reqNominalCagr: number,
): TolerableRiskSummary {
  const presetsOnly = evals.filter((e) => !e.isCurrentPortfolio);
  if (presetsOnly.length === 0) {
    return {
      mode: 'pending',
      minSigma: 0,
      maxSigma: 0,
      minHistMdd: 0,
      maxHistMdd: 0,
      recommended: null,
      bestProbStrategy: null,
      achieverCount: 0,
      highConfidenceCount: 0,
    };
  }

  const allMcReady = presetsOnly.every((e) => e.mcReady && e.pTarget !== null);

  if (allMcReady) {
    const byProbDesc = presetsOnly.slice().sort((a, b) => (b.pTarget ?? 0) - (a.pTarget ?? 0));
    const bestProbStrategy = byProbDesc[0];
    const achievers = presetsOnly.filter((e) => (e.pTarget ?? 0) >= 0.5);
    const highConfidenceCount = presetsOnly.filter((e) => (e.pTarget ?? 0) >= 0.7).length;

    if (achievers.length > 0) {
      const byVolAsc = achievers.slice().sort((a, b) => a.expectedSigma - b.expectedSigma);
      const recommended = byVolAsc[0];
      const sigmas = achievers.map((e) => e.expectedSigma);
      const mdds = achievers.map((e) => e.histMdd);
      return {
        mode: 'achievable',
        minSigma: Math.min(...sigmas),
        maxSigma: Math.max(...sigmas),
        minHistMdd: Math.max(...mdds), // least severe (closer to 0)
        maxHistMdd: Math.min(...mdds), // most severe
        recommended,
        bestProbStrategy,
        achieverCount: achievers.length,
        highConfidenceCount,
      };
    }

    return {
      mode: 'stretch',
      minSigma: bestProbStrategy.expectedSigma,
      maxSigma: bestProbStrategy.expectedSigma,
      minHistMdd: bestProbStrategy.histMdd,
      maxHistMdd: bestProbStrategy.histMdd,
      recommended: bestProbStrategy,
      bestProbStrategy,
      achieverCount: 0,
      highConfidenceCount: 0,
    };
  }

  // Analytical fallback while MC batch is computing
  const geoAchievers = presetsOnly.filter((e) => e.expectedGeoMu >= reqNominalCagr);
  if (geoAchievers.length > 0) {
    const byVolAsc = geoAchievers.slice().sort((a, b) => a.expectedSigma - b.expectedSigma);
    const sigmas = geoAchievers.map((e) => e.expectedSigma);
    const mdds = geoAchievers.map((e) => e.histMdd);
    return {
      mode: 'pending',
      minSigma: Math.min(...sigmas),
      maxSigma: Math.max(...sigmas),
      minHistMdd: Math.max(...mdds),
      maxHistMdd: Math.min(...mdds),
      recommended: byVolAsc[0],
      bestProbStrategy: geoAchievers
        .slice()
        .sort((a, b) => b.expectedGeoMu - a.expectedGeoMu)[0],
      achieverCount: geoAchievers.length,
      highConfidenceCount: 0,
    };
  }

  const bestGeo = presetsOnly.slice().sort((a, b) => b.expectedGeoMu - a.expectedGeoMu)[0];
  return {
    mode: 'pending',
    minSigma: bestGeo.expectedSigma,
    maxSigma: bestGeo.expectedSigma,
    minHistMdd: bestGeo.histMdd,
    maxHistMdd: bestGeo.histMdd,
    recommended: bestGeo,
    bestProbStrategy: bestGeo,
    achieverCount: 0,
    highConfidenceCount: 0,
  };
}

function classifyRealityTier(expectedNomReturn: number): ExpectedReturnReality {
  if (expectedNomReturn <= 0.045) return 'conservative';
  if (expectedNomReturn <= 0.095) return 'realistic';
  if (expectedNomReturn <= 0.12) return 'aggressive';
  return 'overoptimistic';
}

function solveReqMonthlySave(
  state: SimState,
  annualNomReturn: number,
  includeEvents: boolean,
): number {
  const target = Math.max(0, state.targetReal);
  if (
    simulateDeterministicTerminalReal({ ...state, monthlySave: 0 }, annualNomReturn, includeEvents)
      .terminalReal >= target
  ) {
    return 0;
  }

  let lo = 0;
  let hi = Math.max(1000, state.monthlySave * 2);
  while (
    hi < 100000 &&
    simulateDeterministicTerminalReal({ ...state, monthlySave: hi }, annualNomReturn, includeEvents)
      .terminalReal < target
  ) {
    hi = Math.min(100000, hi * 2);
  }
  if (
    simulateDeterministicTerminalReal({ ...state, monthlySave: hi }, annualNomReturn, includeEvents)
      .terminalReal < target
  ) {
    return Math.ceil(hi);
  }

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (
      simulateDeterministicTerminalReal({ ...state, monthlySave: mid }, annualNomReturn, includeEvents)
        .terminalReal >= target
    ) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return Math.ceil(hi);
}

function solveReqYears(
  state: SimState,
  annualNomReturn: number,
  includeEvents: boolean,
): { reqYears: number | null; applyYears: number | null; deltaYears: number | null } {
  const target = Math.max(0, state.targetReal);
  let prevTerm = 0;
  for (let y = 3; y <= 50; y++) {
    const termY = simulateDeterministicTerminalReal({ ...state, years: y }, annualNomReturn, includeEvents)
      .terminalReal;
    if (termY >= target) {
      const reqYears =
        y === 3
          ? 3
          : y - 1 + Math.max(0, Math.min(1, (target - prevTerm) / Math.max(1e-9, termY - prevTerm)));
      const applyYears = Math.min(50, Math.max(3, Math.ceil(reqYears)));
      return {
        reqYears,
        applyYears,
        deltaYears: reqYears - state.years,
      };
    }
    prevTerm = termY;
  }
  return { reqYears: null, applyYears: null, deltaYears: null };
}

export function analyzeExpectedReturnPlaybook(
  state: SimState,
  expectedNomReturn: number,
  includeEvents: boolean,
  evals: readonly StrategyEvalResult[],
): ExpectedReturnGuideResult {
  const r = Math.max(-0.1, Math.min(0.5, expectedNomReturn));
  const projectedReal = simulateDeterministicTerminalReal(state, r, includeEvents).terminalReal;
  const projectedNom = projectedReal * Math.pow(1 + state.inflation, state.years);
  const expectedRealReturn = (1 + r) / (1 + state.inflation) - 1;
  const gapReal = projectedReal - state.targetReal;
  const achievementRatio = state.targetReal > 0 ? projectedReal / state.targetReal : 1;
  const meetsTarget = gapReal >= -0.05;

  const reqMonthlySave = solveReqMonthlySave(state, r, includeEvents);
  const deltaMonthlySave = reqMonthlySave - state.monthlySave;
  const { reqYears, applyYears, deltaYears } = solveReqYears(state, r, includeEvents);
  const realisticTargetReal = Math.max(0, Math.round(projectedReal));
  const realityTier = classifyRealityTier(r);

  const presetsOnly = evals.filter((e) => !e.isCurrentPortfolio);
  const maxPresetExpectedMu =
    presetsOnly.length > 0 ? Math.max(...presetsOnly.map((e) => e.expectedMu)) : 0;
  const noStrategyReachesReturn = presetsOnly.length > 0 && r > maxPresetExpectedMu + 0.005;

  let matchedStrategies: StrategyEvalResult[] = [];
  if (presetsOnly.length > 0) {
    if (noStrategyReachesReturn) {
      matchedStrategies = presetsOnly
        .slice()
        .sort((a, b) => b.expectedMu - a.expectedMu)
        .slice(0, 3);
    } else {
      const eligible = presetsOnly.filter((e) => e.expectedMu >= r - 0.008);
      if (eligible.length >= 3) {
        matchedStrategies = eligible
          .slice()
          .sort(
            (a, b) =>
              Math.abs(a.expectedMu - r) * 2 +
              a.expectedSigma * 0.35 -
              (Math.abs(b.expectedMu - r) * 2 + b.expectedSigma * 0.35),
          )
          .slice(0, 3);
      } else {
        matchedStrategies = presetsOnly
          .slice()
          .sort((a, b) => Math.abs(a.expectedMu - r) - Math.abs(b.expectedMu - r))
          .slice(0, 3);
      }
    }
  }

  const matchedSigmas = matchedStrategies.map((e) => e.expectedSigma);
  const matchedMdds = matchedStrategies.map((e) => e.histMdd);

  return {
    expectedNomReturn: r,
    expectedRealReturn,
    projectedReal,
    projectedNom,
    gapReal,
    achievementRatio,
    meetsTarget,
    reqMonthlySave,
    deltaMonthlySave,
    reqYears,
    applyYears,
    deltaYears,
    realisticTargetReal,
    realityTier,
    noStrategyReachesReturn,
    maxPresetExpectedMu,
    matchedStrategies,
    matchedSigmaMin: matchedSigmas.length ? Math.min(...matchedSigmas) : 0,
    matchedSigmaMax: matchedSigmas.length ? Math.max(...matchedSigmas) : 0,
    matchedWorstMdd: matchedMdds.length ? Math.min(...matchedMdds) : 0,
  };
}

