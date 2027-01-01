import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  HelpCircle,
  LayoutGrid,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  Undo2,
  X,
} from 'lucide-react';
import { TOP_GROUPS } from '../../data/assets';
import { PERSONAS } from '../../data/presets';
import { STRATEGY_PRESETS, STRATEGY_TIER_META } from '../../data/strategies';
import { solveRequiredReturn, summarizeTolerableRisk } from '../../engine/goalSolver';
import { evaluateAllStrategiesAsync } from '../../engine/strategyEvaluator';
import { BottomSheet } from '../../shells/mobile/BottomSheet';
import { formatPrecisionBadge, useSimulator } from '../../state/SimulatorContext';
import type {
  EngineMode,
  GoalFeasibility,
  PersonaKey,
  StrategyEvalResult,
  StrategyTier,
} from '../../types/simulator';
import { fmtAxisMan, fmtMan, fmtPct } from '../../utils/format';
import {
  StrategyFrontierChart,
  type FrontierYAxisMode,
} from '../charts/StrategyFrontierChart';
import { CommaNumberInput } from '../common/CommaNumberInput';
import { CurrentAgeBar } from '../common/CurrentAgeBar';
import { DecimalNumberInput } from '../common/DecimalNumberInput';
import { QuickStepChips, type StepOption } from '../common/QuickStepChips';
import { InlineQuickTuner } from '../controls/InlineQuickTuner';
import { ExpectedReturnGuide } from './ExpectedReturnGuide';
import { StrategyCompareContent } from './StrategyCompareContent';
import { StrategyDetailContent } from './StrategyDetailContent';

type TierFilter = 'all' | StrategyTier;
type SortKey = 'prob' | 'vol' | 'return' | 'mdd' | 'tier';
type ListMode = 'cards' | 'table';
type MobilePlannerPane = 'guide' | 'compare';

const TARGET_STEPS: readonly StepOption[] = [
  { label: '-5억', delta: -50000 },
  { label: '-1억', delta: -10000 },
  { label: '+1억', delta: 10000 },
  { label: '+5억', delta: 50000 },
];

const INIT_STEPS: readonly StepOption[] = [
  { label: '-5천', delta: -5000 },
  { label: '-1천', delta: -1000 },
  { label: '+1천', delta: 1000 },
  { label: '+5천', delta: 5000 },
];

const SAVE_STEPS: readonly StepOption[] = [
  { label: '-50만', delta: -50 },
  { label: '-10만', delta: -10 },
  { label: '+10만', delta: 10 },
  { label: '+50만', delta: 50 },
];

const YEAR_STEPS: readonly StepOption[] = [
  { label: '-5년', delta: -5 },
  { label: '-1년', delta: -1 },
  { label: '+1년', delta: 1 },
  { label: '+5년', delta: 5 },
];

const FEASIBILITY_META: Record<GoalFeasibility, { label: string; cls: string }> = {
  easy: {
    label: '여유',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  moderate: {
    label: '보통',
    cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  challenging: {
    label: '도전',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  extreme: {
    label: '매우 공격적',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
};

const TIER_ORDER: Record<StrategyTier, number> = {
  simple: 0,
  classic: 1,
  focused: 2,
  complex: 3,
};

const PROB_BAR_COLOR = (p: number | null) => {
  if (p === null) return 'bg-slate-300 dark:bg-slate-700';
  if (p >= 0.7) return 'bg-emerald-500';
  if (p >= 0.5) return 'bg-blue-600 dark:bg-sky-400';
  if (p >= 0.3) return 'bg-amber-500';
  return 'bg-rose-500';
};

const PROB_TEXT_COLOR = (p: number | null) => {
  if (p === null) return 'text-slate-400';
  if (p >= 0.7) return 'text-emerald-600 dark:text-emerald-400';
  if (p >= 0.5) return 'text-blue-600 dark:text-sky-400';
  if (p >= 0.3) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
};

interface GoalStrategyFinderProps {
  compact?: boolean;
  onAppliedStrategy: () => void;
  onGoToLab?: () => void;
  onOpenStrategySheet?: (item: StrategyEvalResult, engine: EngineMode) => void;
  onOpenEngineHelp?: (anchorEl: HTMLElement | null) => void;
}

export function GoalStrategyFinder({
  compact = false,
  onAppliedStrategy,
  onGoToLab,
  onOpenStrategySheet,
  onOpenEngineHelp,
}: GoalStrategyFinderProps) {
  const {
    state,
    userExpectedReturn,
    compareIds,
    toggleCompareStrategy,
    setCompareStrategies,
    clearCompareStrategies,
    canUndo,
    undo,
    lastDelta,
    activeDB,
    stressSet,
    viewMode,
    updateState,
    applyPersona,
    applyStrategyPreset,
    showToast,
  } = useSimulator();

  const [finderEngine, setFinderEngine] = useState<EngineMode>('fat_tail');
  const [includeEvents, setIncludeEvents] = useState<boolean>(true);
  const [yMode, setYMode] = useState<FrontierYAxisMode>('return');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [onlyAchievable, setOnlyAchievable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('prob');
  const [listMode, setListMode] = useState<ListMode>('cards');
  const [mobilePane, setMobilePane] = useState<MobilePlannerPane>('guide');
  const [stickyTunerOpen, setStickyTunerOpen] = useState<boolean>(false);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [evals, setEvals] = useState<StrategyEvalResult[]>([]);
  const [evalTargetN, setEvalTargetN] = useState<number>(2000);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 2000 });
  const [completedN, setCompletedN] = useState<number>(0);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(true);

  const tokenRef = useRef(0);
  const debounceRef = useRef<number | null>(null);
  const prevSigRef = useRef<string | null>(null);

  const activeEventsCount = useMemo(
    () => state.events.filter((e) => e.on && e.amount > 0).length,
    [state.events],
  );

  // Reverse deterministic required return calculation
  const goalReq = useMemo(
    () => solveRequiredReturn(state, includeEvents),
    [
      state.years,
      state.initWealth,
      state.monthlySave,
      state.saveGrowth,
      state.targetReal,
      state.inflation,
      state.events,
      includeEvents,
    ],
  );

  // Stable key for triggering async 17-strategy CRN batch only when model inputs change
  const evalSignature = useMemo(
    () =>
      JSON.stringify({
        years: state.years,
        initWealth: state.initWealth,
        monthlySave: state.monthlySave,
        saveGrowth: state.saveGrowth,
        targetReal: state.targetReal,
        inflation: state.inflation,
        rho: state.rho,
        blockMonths: state.blockMonths,
        divReinvest: state.divReinvest,
        divTax: state.divTax,
        seed: state.seed,
        topWeights: state.topWeights,
        usWeights: state.usWeights,
        rebal: state.rebal,
        assetParams: state.assetParams,
        events: includeEvents ? state.events : [],
        dbId: activeDB.id,
        dbLen: activeDB.dates.length,
        finderEngine,
        includeEvents,
        stress: Array.from(stressSet).sort(),
      }),
    [
      state.years,
      state.initWealth,
      state.monthlySave,
      state.saveGrowth,
      state.targetReal,
      state.inflation,
      state.rho,
      state.blockMonths,
      state.divReinvest,
      state.divTax,
      state.seed,
      state.topWeights,
      state.usWeights,
      state.rebal,
      state.assetParams,
      state.events,
      activeDB.id,
      activeDB.dates.length,
      finderEngine,
      includeEvents,
      stressSet,
    ],
  );

  const stateRef = useRef(state);
  const dbRef = useRef(activeDB);
  const stressRef = useRef(stressSet);
  stateRef.current = state;
  dbRef.current = activeDB;
  stressRef.current = stressSet;

  useEffect(() => {
    let runN = evalTargetN;
    if (prevSigRef.current !== null && prevSigRef.current !== evalSignature && evalTargetN !== 2000) {
      runN = 2000;
      setEvalTargetN(2000);
    }
    prevSigRef.current = evalSignature;

    const myToken = ++tokenRef.current;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setIsEvaluating(true);
    setProgress({ done: 0, total: runN });

    debounceRef.current = window.setTimeout(() => {
      const s = stateRef.current;
      const stress = stressRef.current;
      void evaluateAllStrategiesAsync(
        STRATEGY_PRESETS,
        s,
        dbRef.current,
        {
          engine: finderEngine,
          includeEvents,
          N: runN,
          stressOpts: {
            crash: stress.has('crash'),
            inflOverride: stress.has('highInfl') ? 0.045 : null,
            pause: stress.has('pause'),
          },
        },
        {
          isCancelled: () => myToken !== tokenRef.current,
          onProgress: (done, total, results) => {
            setProgress({ done, total });
            setEvals(results);
            if (done > 0) setCompletedN(done);
          },
          onComplete: (results) => {
            setEvals(results);
            setProgress({ done: runN, total: runN });
            setCompletedN(runN);
            setIsEvaluating(false);
          },
        },
      );
    }, 100);

    return () => {
      tokenRef.current++;
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [evalSignature, finderEngine, includeEvents, evalTargetN]);

  // Tolerable risk & recommended strategy summary
  const riskSummary = useMemo(
    () => summarizeTolerableRisk(evals, goalReq.reqNominalCagr),
    [evals, goalReq.reqNominalCagr],
  );

  const isReal = viewMode === 'real';
  const currentEval = useMemo(
    () => evals.find((e) => e.isCurrentPortfolio) ?? null,
    [evals],
  );

  const filteredStrategies = useMemo(() => {
    const presetsOnly = evals.filter((e) => !e.isCurrentPortfolio);
    const filtered = presetsOnly.filter((e) => {
      if (tierFilter !== 'all' && e.preset.tier !== tierFilter) return false;
      if (onlyAchievable && e.mcReady && (e.pTarget ?? 0) < 0.5) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (sortBy === 'prob') {
        const diff = (b.pTarget ?? -1) - (a.pTarget ?? -1);
        if (Math.abs(diff) > 1e-6) return diff;
        return a.expectedSigma - b.expectedSigma;
      }
      if (sortBy === 'vol') return a.expectedSigma - b.expectedSigma;
      if (sortBy === 'return') return b.expectedMu - a.expectedMu;
      if (sortBy === 'mdd') return b.histMdd - a.histMdd; // closer to 0 first
      return TIER_ORDER[a.preset.tier] - TIER_ORDER[b.preset.tier] || (b.pTarget ?? 0) - (a.pTarget ?? 0);
    });
  }, [evals, tierFilter, onlyAchievable, sortBy]);

  const comparedItems = useMemo(
    () =>
      compareIds
        .map((id) => evals.find((e) => e.preset.id === id))
        .filter((x): x is StrategyEvalResult => Boolean(x)),
    [compareIds, evals],
  );

  const selectedEval = useMemo(
    () => (selectedId ? evals.find((e) => e.preset.id === selectedId) ?? null : null),
    [evals, selectedId],
  );

  const openDetail = (item: StrategyEvalResult) => {
    if (compact && onOpenStrategySheet) {
      onOpenStrategySheet(item, finderEngine);
    } else {
      setSelectedId(item.preset.id);
    }
  };

  const applyInPlace = (item: StrategyEvalResult) => {
    if (item.isCurrentPortfolio) return;
    applyStrategyPreset(item.preset, finderEngine);
    setSelectedId(null);
  };

  const applyAndGo = (item: StrategyEvalResult) => {
    if (item.isCurrentPortfolio) return;
    applyStrategyPreset(item.preset, finderEngine);
    setSelectedId(null);
    setCompareOpen(false);
    onAppliedStrategy();
  };

  const autoCompareTop3 = () => {
    const top3 = filteredStrategies.slice(0, 3).map((e) => e.preset.id);
    if (!top3.length) return;
    setCompareStrategies(top3);
    setCompareOpen(true);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpAllStrategies = () => {
    if (compact) {
      setMobilePane('compare');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    } else {
      scrollToSection('planner-step-3');
    }
  };

  useEffect(() => {
    if (compact || (!selectedId && !compareOpen)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedId) setSelectedId(null);
        else if (compareOpen) setCompareOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compact, selectedId, compareOpen]);

  const feasibility = FEASIBILITY_META[goalReq.feasibility];
  const boostedSaveAmt = state.monthlySave > 0 ? Math.round(state.monthlySave * 1.2) : 50;
  const targetNomEnd = state.targetReal * Math.pow(1 + state.inflation, state.years);
  const principalRatioPct = Math.max(
    0,
    Math.min(100, Math.round((goalReq.totalPrincipalNom / Math.max(1, targetNomEnd)) * 100)),
  );
  const gainRatioPct = Math.max(0, 100 - principalRatioPct);

  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;
  const endAgeText = hasAge ? `(${Math.round(state.currentAge!) + state.years}세)` : '';
  const dReqPct = lastDelta ? lastDelta.dReqNom * 100 : 0;

  const showGuideZone = !compact || mobilePane === 'guide';
  const showCompareZone = !compact || mobilePane === 'compare';

  return (
    <div className={`space-y-4 ${compareIds.length > 0 ? 'pb-16' : ''}`}>
      {/* Sticky Context & Inline Quick-Edit Bar (Eliminates top<->bottom scroll ping-pong) */}
      <div
        className={`sticky z-20 space-y-2 rounded-2xl border border-blue-200/80 bg-white/95 p-2.5 sm:px-4 sm:py-2.5 shadow-sm backdrop-blur dark:border-sky-900/70 dark:bg-slate-900/95 ${
          compact ? 'top-[53px]' : 'top-[58px]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 tabular">
            <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
              현 <b>{fmtAxisMan(state.initWealth)}</b> · 월 <b>{fmtAxisMan(state.monthlySave)}</b> ·{' '}
              <b>
                {state.years}년{endAgeText}
              </b>{' '}
              → 목표 <b className="text-emerald-600 dark:text-emerald-400">{fmtAxisMan(state.targetReal)}</b>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-extrabold text-blue-700 dark:bg-sky-950 dark:text-sky-300">
              <span>
                필요{' '}
                {goalReq.alreadyAchievable
                  ? '0% 이하'
                  : fmtPct(goalReq.reqNominalCagr, 1)}
              </span>
              {Math.abs(dReqPct) >= 0.1 && (
                <span
                  className={
                    dReqPct <= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  ({dReqPct >= 0 ? '+' : ''}
                  {dReqPct.toFixed(1)}%p)
                </span>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!compact && (
              <div className="hidden xl:flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('planner-step-1')}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  ① 목표진단
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('planner-step-2')}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  ② 기대수익
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('planner-step-3')}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  ③ 16전략
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setStickyTunerOpen((v) => !v)}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                stickyTunerOpen
                  ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                  : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>빠른 조절</span>
              {stickyTunerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>

            {canUndo && (
              <button
                type="button"
                onClick={undo}
                title="직전 설정으로 되돌리기 (Ctrl+Z)"
                aria-label="직전 설정으로 되돌리기"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Undo2 className="h-3 w-3" />
                {!compact && <span>되돌리기</span>}
              </button>
            )}

            {!compact && onGoToLab && (
              <button
                type="button"
                onClick={onGoToLab}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <span>실험실</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {stickyTunerOpen && <InlineQuickTuner mode="planner" compact={compact} />}
      </div>

      {/* Mobile 2-Pane Switcher */}
      {compact && (
        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMobilePane('guide')}
            className={`min-h-[40px] rounded-xl transition ${
              mobilePane === 'guide'
                ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-sky-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            목표 · 기대수익
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('compare')}
            className={`min-h-[40px] rounded-xl transition ${
              mobilePane === 'compare'
                ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-sky-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            16전략 비교 {compareIds.length > 0 ? `(비교함 ${compareIds.length})` : ''}
          </button>
        </div>
      )}

      {/* Zone 1: STEP 1 — Familiar Goal Inputs & Reverse Diagnosis */}
      {showGuideZone && (
        <>
          <section
            id="planner-step-1"
            className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white dark:bg-sky-500 dark:text-slate-950">
                    STEP 1
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    내 목표에 필요한 수익률·위험 진단
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  키보드 없이 ± 버튼만으로 빠르게 조절하고, 내 나이에 맞춰 목표 시점을 바로 확인하세요.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex items-center gap-1">
                  <select
                    value={finderEngine}
                    aria-label="전략 비교 수익률 엔진"
                    onChange={(e) => setFinderEngine(e.target.value as EngineMode)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="fat_tail">모드 C · 실증상관·Student-t (권장)</option>
                    <option value="parametric">모드 A · 정규분포</option>
                    <option value="bootstrap">모드 B · 역사 부트스트랩</option>
                  </select>
                  {onOpenEngineHelp && (
                    <button
                      type="button"
                      aria-label="수익률 엔진 도움말"
                      onClick={(e) => onOpenEngineHelp(e.currentTarget)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIncludeEvents((v) => !v)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                    includeEvents
                      ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  생애 이벤트 {includeEvents ? `반영 (${activeEventsCount}건)` : '제외 (순수 저축)'}
                </button>
              </div>
            </div>

            {/* Quick Persona Chips + Current Age Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-xs">
              <span className="shrink-0 font-bold text-slate-500 dark:text-slate-400">빠른 예시:</span>
              {(Object.entries(PERSONAS) as Array<[PersonaKey, (typeof PERSONAS)[PersonaKey]]>).map(
                ([k, p]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyPersona(k)}
                    className="min-h-[32px] shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
                  >
                    {p.label}
                  </button>
                ),
              )}
            </div>

            <CurrentAgeBar compact={compact} />

            {/* Inline Goal & Savings Quick Controls + Keyboard-Free Steppers */}
            <div className={`grid gap-3 text-xs ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'}`}>
              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-500 dark:text-slate-400">목표 순자산 (현재가치)</span>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                    <CommaNumberInput
                      value={state.targetReal}
                      ariaLabel="목표 순자산"
                      onValueChange={(v) => updateState({ targetReal: v })}
                      className="w-full bg-transparent text-right font-bold tabular outline-none"
                    />
                    <span className="ml-1 shrink-0 text-slate-400">만</span>
                  </div>
                  <span className="block text-[10px] font-medium text-emerald-600 dark:text-emerald-400 tabular">
                    {fmtMan(state.targetReal)}
                  </span>
                </label>
                <QuickStepChips
                  steps={TARGET_STEPS}
                  currentValue={state.targetReal}
                  min={0}
                  max={999999999}
                  compact={compact}
                  onStep={(v) => updateState({ targetReal: v })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-500 dark:text-slate-400">현재 보유자산</span>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                    <CommaNumberInput
                      value={state.initWealth}
                      ariaLabel="현재 보유자산"
                      onValueChange={(v) => updateState({ initWealth: v })}
                      className="w-full bg-transparent text-right font-bold tabular outline-none"
                    />
                    <span className="ml-1 shrink-0 text-slate-400">만</span>
                  </div>
                  <span className="block text-[10px] font-medium text-blue-600 dark:text-sky-400 tabular">
                    {fmtMan(state.initWealth)}
                  </span>
                </label>
                <QuickStepChips
                  steps={INIT_STEPS}
                  currentValue={state.initWealth}
                  min={0}
                  max={999999999}
                  compact={compact}
                  onStep={(v) => updateState({ initWealth: v })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-500 dark:text-slate-400">월 저축액</span>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                    <CommaNumberInput
                      value={state.monthlySave}
                      ariaLabel="월 저축액"
                      onValueChange={(v) => updateState({ monthlySave: v })}
                      className="w-full bg-transparent text-right font-bold tabular outline-none"
                    />
                    <span className="ml-1 shrink-0 text-slate-400">만</span>
                  </div>
                  <span className="block text-[10px] font-medium text-blue-600 dark:text-sky-400 tabular">
                    연 {fmtMan(state.monthlySave * 12)}
                  </span>
                </label>
                <QuickStepChips
                  steps={SAVE_STEPS}
                  currentValue={state.monthlySave}
                  min={0}
                  max={999999999}
                  compact={compact}
                  onStep={(v) => updateState({ monthlySave: v })}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-500 dark:text-slate-400">투자 기간</span>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                    <DecimalNumberInput
                      ariaLabel="투자 기간 (년)"
                      value={state.years}
                      min={3}
                      max={50}
                      integer
                      onValueChange={(v) => updateState({ years: v })}
                      className="w-full bg-transparent text-right font-bold tabular outline-none"
                    />
                    <span className="ml-1 shrink-0 text-slate-400">년</span>
                  </div>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 tabular">
                    {hasAge
                      ? `${Math.round(state.currentAge!)}세 → ${Math.round(state.currentAge!) + state.years}세 달성`
                      : `총 ${state.years * 12}개월 적립`}
                  </span>
                </label>
                <QuickStepChips
                  steps={YEAR_STEPS}
                  currentValue={state.years}
                  min={3}
                  max={50}
                  compact={compact}
                  onStep={(v) => updateState({ years: v })}
                />
              </div>

              <div className={`space-y-1.5 ${compact ? 'col-span-2' : ''}`}>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-500 dark:text-slate-400">연 저축 증가율</span>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
                    <DecimalNumberInput
                      ariaLabel="연 저축 증가율 (%)"
                      value={+(state.saveGrowth * 100).toFixed(2)}
                      min={-5}
                      max={25}
                      decimals={2}
                      onValueChange={(v) => updateState({ saveGrowth: v / 100 })}
                      className="w-full bg-transparent text-right font-bold tabular outline-none"
                    />
                    <span className="ml-1 shrink-0 text-slate-400">%</span>
                  </div>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 tabular">
                    물가 가정 {(state.inflation * 100).toFixed(1)}%
                  </span>
                </label>
              </div>
            </div>

            {stressSet.size > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200">
                현재 전략 실험실의 스트레스 테스트 조건({stressSet.size}개)이 달성 확률 계산에도 반영 중입니다.
              </div>
            )}
          </section>

          {/* 4 Reverse Diagnosis Hero Cards */}
          <div className={`grid gap-2.5 sm:gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}`}>
            {/* Card 1: Required Return */}
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate font-medium">
                  {compact ? '필요 연수익률' : '필요 연평균 수익률'}
                </span>
                <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${feasibility.cls}`}>
                  {feasibility.label}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 tabular">
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-blue-600 dark:text-sky-400">
                  {goalReq.alreadyAchievable
                    ? '0% 이하'
                    : `명목 ${fmtPct(goalReq.reqNominalCagr, 1)}`}
                </span>
                {Math.abs(dReqPct) >= 0.1 && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      dReqPct <= 0
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {dReqPct >= 0 ? '+' : ''}
                    {dReqPct.toFixed(1)}%p
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400 tabular">
                {goalReq.alreadyAchievable
                  ? '원금 적립만으로 목표 달성권'
                  : `실질 ${fmtPct(goalReq.reqRealCagr, 1)} · 원금 ${principalRatioPct}% / 수익 ${gainRatioPct}%`}
                {goalReq.unrealistic && (
                  <span className="block font-semibold text-rose-600 dark:text-rose-400">
                    초고수익 필요 — 목표 완화 권장
                  </span>
                )}
              </div>
            </div>

            {/* Card 2: Tolerable Volatility & MDD */}
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                감내 변동성(σ) · 낙폭(MDD)
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-extrabold tracking-tight text-slate-900 tabular dark:text-slate-100 leading-snug">
                {riskSummary.mode === 'achievable'
                  ? riskSummary.minSigma === riskSummary.maxSigma
                    ? `σ ${fmtPct(riskSummary.minSigma, 1)}`
                    : `σ ${fmtPct(riskSummary.minSigma, 0)} ~ ${fmtPct(riskSummary.maxSigma, 0)}`
                  : `최소 σ ${fmtPct(riskSummary.minSigma, 1)}+`}
              </div>
              <div className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400 tabular">
                {riskSummary.mode === 'pending'
                  ? '달성 확률 시뮬레이션 산출 중…'
                  : riskSummary.mode === 'achievable'
                    ? `역사 MDD ${fmtPct(riskSummary.minHistMdd, 0)} ~ ${fmtPct(riskSummary.maxHistMdd, 0)} · 달성권 ${riskSummary.achieverCount}개`
                    : `50%+ 달성 전략 없음 · 최선 MDD ${fmtPct(riskSummary.minHistMdd, 0)}`}
              </div>
            </div>

            {/* Card 3: Recommended Strategy */}
            <div className="min-w-0 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3.5 shadow-sm dark:border-sky-900/70 dark:bg-sky-950/25">
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-blue-700 dark:text-sky-300">
                <span className="inline-flex items-center gap-1 truncate">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>{riskSummary.mode === 'stretch' ? '최고 확률 전략' : '최적 추천 (저변동)'}</span>
                </span>
              </div>
              {riskSummary.recommended ? (
                <>
                  <div className="mt-1.5 truncate text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {riskSummary.recommended.preset.name}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1.5">
                    <span className={`text-[11px] font-bold tabular ${PROB_TEXT_COLOR(riskSummary.recommended.pTarget)}`}>
                      {riskSummary.recommended.mcReady && riskSummary.recommended.pTarget !== null
                        ? `달성 ${fmtPct(riskSummary.recommended.pTarget, 1)}`
                        : `σ ${fmtPct(riskSummary.recommended.expectedSigma, 1)}`}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleCompareStrategy(riskSummary.recommended!.preset.id)}
                        className="rounded-md border border-blue-200 bg-white px-1.5 py-1 text-[10px] font-bold text-blue-700 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
                      >
                        {compareIds.includes(riskSummary.recommended.preset.id) ? '✓비교' : '+비교'}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAndGo(riskSummary.recommended!)}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950"
                      >
                        실험
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="mt-2 text-xs text-slate-400">분석 중…</div>
              )}
            </div>

            {/* Card 4: Relief Levers */}
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                목표 부담 완화 레버
              </div>
              <div className="mt-1.5 space-y-1.5 text-[11px] tabular">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-600 dark:text-slate-300">
                    저축 +20% → <b>{fmtPct(Math.max(0, goalReq.savingsPlus20ReqNom), 1)}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      updateState({ monthlySave: boostedSaveAmt }, true);
                      showToast(`월 저축액을 ${fmtMan(boostedSaveAmt)}으로 조정했습니다.`);
                    }}
                    className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
                  >
                    적용
                  </button>
                </div>
                {goalReq.horizonPlus5ReqNom !== null ? (
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-600 dark:text-slate-300">
                      기간 +5년 → <b>{fmtPct(Math.max(0, goalReq.horizonPlus5ReqNom), 1)}</b>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextYears = Math.min(50, state.years + 5);
                        updateState({ years: nextYears }, true);
                        showToast(`투자 기간을 ${nextYears}년으로 조정했습니다.`);
                      }}
                      className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300"
                    >
                      적용
                    </button>
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-400">최대 투자 기간(50년) 도달</div>
                )}
              </div>
            </div>
          </div>

          {/* Zone 2: STEP 2 — Expected Return Action Playbook */}
          <ExpectedReturnGuide
            compact={compact}
            includeEvents={includeEvents}
            evals={evals}
            reqNominalCagr={goalReq.reqNominalCagr}
            finderEngine={finderEngine}
            onSelectStrategy={openDetail}
            onApplyStrategy={applyAndGo}
            onJumpAllStrategies={jumpAllStrategies}
          />
        </>
      )}

      {/* Zone 3: STEP 3 — Frontier Chart & 16 Preset Strategies Explorer */}
      {showCompareZone && (
        <div id="planner-step-3" className="space-y-4">
          {/* Frontier Chart Card */}
          <section className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white dark:bg-slate-200 dark:text-slate-900">
                    STEP 3
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    전략별 위험–{yMode === 'return' ? '수익률' : '목표 달성확률'} 프런티어
                  </h3>
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 tabular dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                    {isEvaluating
                      ? `평가 중 ${progress.done.toLocaleString()}/${progress.total.toLocaleString()}회…`
                      : `${completedN.toLocaleString()}회 · ${formatPrecisionBadge(completedN)}`}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  공통난수(CRN) 공유 경로로 16개 전략을 공정 비교합니다. 후보 전략을 최대 3개 담아 탭 이동 없이 나란히 대조해 보세요.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={autoCompareTop3}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  <span>상위 3개 바로 비교</span>
                </button>

                <button
                  type="button"
                  disabled={isEvaluating && evalTargetN === 5000}
                  onClick={() => setEvalTargetN(5000)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <Target className="h-3.5 w-3.5" />
                  <span className="tabular">
                    {completedN >= 5000 && !isEvaluating
                      ? '5,000회 정밀 완료'
                      : '5,000회 정밀 비교 (±1.4%p)'}
                  </span>
                </button>

                <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setYMode('return')}
                    className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                      yMode === 'return'
                        ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    수익률 vs 변동성
                  </button>
                  <button
                    type="button"
                    onClick={() => setYMode('prob')}
                    className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                      yMode === 'prob'
                        ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    달성확률 vs 변동성
                  </button>
                </div>
              </div>
            </div>

            {/* Color Legend */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                달성 70%+
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600 dark:bg-sky-400" />
                50~69%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                30~49%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                30% 미만
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <span className="text-amber-500">★</span>
                현재 내 포트폴리오
              </span>
              {yMode === 'return' && (
                <>
                  <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
                    <span className="inline-block w-3 border-t-2 border-dashed border-orange-500" />
                    필요 수익률
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-sky-400">
                    <span className="inline-block w-3 border-t-2 border-dashed border-blue-600 dark:border-sky-400" />
                    내 기대수익률
                  </span>
                </>
              )}
            </div>

            <StrategyFrontierChart
              evals={evals}
              reqNominalCagr={goalReq.reqNominalCagr}
              userExpectedReturn={userExpectedReturn}
              compareIds={compareIds}
              yMode={yMode}
              selectedId={selectedId}
              onSelectStrategy={(id) => {
                const found = evals.find((e) => e.preset.id === id);
                if (found) openDetail(found);
              }}
              compact={compact}
            />
          </section>

          {/* 16 Preset Strategies Explorer */}
          <section className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {/* Filter & Sort Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex max-w-full gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    ['all', `전체 (${STRATEGY_PRESETS.length})`],
                    ['simple', `${STRATEGY_TIER_META.simple.label} (${STRATEGY_TIER_META.simple.count})`],
                    ['classic', `${STRATEGY_TIER_META.classic.label} (${STRATEGY_TIER_META.classic.count})`],
                    ['focused', `${STRATEGY_TIER_META.focused.label} (${STRATEGY_TIER_META.focused.count})`],
                    ['complex', `${STRATEGY_TIER_META.complex.label} (${STRATEGY_TIER_META.complex.count})`],
                  ] as Array<[TierFilter, string]>
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTierFilter(k)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      tierFilter === k
                        ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={onlyAchievable}
                    onChange={(e) => setOnlyAchievable(e.target.checked)}
                    className="accent-blue-600 dark:accent-sky-400"
                  />
                  <span>50%+만 보기</span>
                </label>

                <select
                  value={sortBy}
                  aria-label="전략 정렬 기준"
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="prob">달성 확률 높은순</option>
                  <option value="vol">변동성 낮은순</option>
                  <option value="return">기대수익 높은순</option>
                  <option value="mdd">MDD 방어순</option>
                  <option value="tier">난이도(단순→복합)</option>
                </select>

                {!compact && (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setListMode('cards')}
                      aria-label="카드 보기"
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${
                        listMode === 'cards'
                          ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                          : 'text-slate-500'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>카드</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setListMode('table')}
                      aria-label="비교표 보기"
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${
                        listMode === 'table'
                          ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                          : 'text-slate-500'
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" />
                      <span>비교표</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Cards View */}
            {(compact || listMode === 'cards') && (
              <>
                {filteredStrategies.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400 dark:border-slate-800">
                    조건에 맞는 전략이 없습니다. <b>50%+만 보기</b>를 해제하거나 상단 빠른 조절로 목표·저축액을 완화해 보세요.
                  </div>
                ) : (
                  <div
                    className={`grid gap-3 ${
                      compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                    }`}
                  >
                    {filteredStrategies.map((item) => {
                      const p = item.preset;
                      const p50 = isReal ? item.p50Real : item.p50Nom;
                      const probPct = item.mcReady && item.pTarget !== null ? item.pTarget * 100 : null;
                      const isRec = riskSummary.recommended?.preset.id === p.id;
                      const cmpIdx = compareIds.indexOf(p.id);
                      const isCompared = cmpIdx !== -1;

                      return (
                        <article
                          key={p.id}
                          className={`flex flex-col justify-between space-y-3 rounded-2xl border p-3.5 transition ${
                            isCompared
                              ? 'border-emerald-400 bg-emerald-50/20 shadow-sm dark:border-emerald-700 dark:bg-emerald-950/15'
                              : isRec
                                ? 'border-blue-300 bg-blue-50/20 shadow-sm dark:border-sky-700 dark:bg-sky-950/15'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="space-y-2.5">
                            {/* Top row */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {p.tierLabel}
                                  </span>
                                  {isRec && (
                                    <span className="rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-sky-500 dark:text-slate-950">
                                      추천
                                    </span>
                                  )}
                                  {isCompared && (
                                    <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                      비교 {cmpIdx + 1}
                                    </span>
                                  )}
                                </div>
                                <h4 className="mt-1 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                                  {p.name}
                                </h4>
                              </div>
                              <div className="shrink-0 text-right tabular">
                                <div className="text-[10px] text-slate-400">달성 확률</div>
                                <div className={`text-base font-extrabold ${PROB_TEXT_COLOR(item.pTarget)}`}>
                                  {probPct === null ? '…' : `${probPct.toFixed(1)}%`}
                                </div>
                              </div>
                            </div>

                            {/* Probability bar */}
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-1.5 transition-all ${PROB_BAR_COLOR(item.pTarget)}`}
                                style={{ width: `${Math.min(100, probPct ?? 0)}%` }}
                              />
                            </div>

                            <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                              {p.tagline}
                            </p>

                            {/* Allocation bar */}
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              {TOP_GROUPS.map((g, i) => (
                                <div
                                  key={g.id}
                                  style={{ width: `${p.topWeights[i]}%`, backgroundColor: g.color }}
                                />
                              ))}
                            </div>

                            {/* 4 KPI mini grid */}
                            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 p-2 text-center text-[11px] tabular dark:bg-slate-800/60">
                              <div>
                                <div className="text-[9px] text-slate-400">기대수익</div>
                                <div className="font-bold text-blue-600 dark:text-sky-400">
                                  {fmtPct(item.expectedMu, 1)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">변동성 σ</div>
                                <div className="font-bold">{fmtPct(item.expectedSigma, 1)}</div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">역사 MDD</div>
                                <div className="font-bold text-rose-600 dark:text-rose-400">
                                  {fmtPct(item.histMdd, 0)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[9px] text-slate-400">중앙값</div>
                                <div className="truncate font-bold">
                                  {p50 === null ? '-' : fmtMan(p50, false).replace(/\s.*$/, '')}
                                </div>
                              </div>
                            </div>

                            {/* Concise Strong/Weak */}
                            <div className="space-y-1 text-[11px] leading-snug">
                              <div className="truncate text-emerald-700 dark:text-emerald-400">
                                <b>강세:</b> {p.strongWhen[0]}
                              </div>
                              <div className="truncate text-rose-700 dark:text-rose-400">
                                <b>약세:</b> {p.weakWhen[0]}
                              </div>
                            </div>
                          </div>

                          {/* 3 Ergonomic Actions: Compare in place / Detail / Go Lab */}
                          <div className="grid grid-cols-3 gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => toggleCompareStrategy(p.id)}
                              className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border text-xs font-bold transition ${
                                isCompared
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {isCompared ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                              <span>{isCompared ? '비교중' : '비교'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDetail(item)}
                              className="min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              상세
                            </button>
                            <button
                              type="button"
                              onClick={() => applyAndGo(item)}
                              className="min-h-[38px] rounded-xl bg-blue-600 text-xs font-bold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                            >
                              실험실
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* Desktop Side-by-Side Comparison Table */}
            {!compact && listMode === 'table' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs tabular border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-left whitespace-nowrap dark:bg-slate-800">
                        전략명
                      </th>
                      <th className="px-2 py-2 text-center whitespace-nowrap">난이도</th>
                      <th className="px-2 py-2 text-right whitespace-nowrap font-bold text-blue-600 dark:text-sky-400">
                        목표 달성률
                      </th>
                      <th className="px-2 py-2 text-right whitespace-nowrap">기대수익(μ)</th>
                      <th className="px-2 py-2 text-right whitespace-nowrap">변동성(σ)</th>
                      <th className="px-2 py-2 text-right whitespace-nowrap">역사 MDD</th>
                      <th className="px-2 py-2 text-right whitespace-nowrap">중앙값</th>
                      <th className="px-2 py-2 text-right whitespace-nowrap">하위 10%</th>
                      <th className="px-2.5 py-2 text-left">강세 / 약세 요약</th>
                      <th className="px-2 py-2 text-center whitespace-nowrap">작업</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...(currentEval ? [currentEval] : []), ...filteredStrategies].map((item) => {
                      const p = item.preset;
                      const p50 = isReal ? item.p50Real : item.p50Nom;
                      const p10 = isReal ? item.p10Real : item.p10Nom;
                      const isCompared = compareIds.includes(p.id);
                      return (
                        <tr
                          key={p.id}
                          className={`border-b border-slate-100 transition dark:border-slate-800 ${
                            item.isCurrentPortfolio
                              ? 'bg-amber-50/70 font-semibold dark:bg-amber-950/25'
                              : isCompared
                                ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 px-2.5 py-2 whitespace-nowrap font-bold ${
                              item.isCurrentPortfolio
                                ? 'bg-amber-50/90 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {item.isCurrentPortfolio ? `★ ${p.name}` : (
                              <button
                                type="button"
                                onClick={() => openDetail(item)}
                                className="hover:text-blue-600 hover:underline dark:hover:text-sky-400"
                              >
                                {p.name}
                              </button>
                            )}
                          </td>
                          <td className="px-2 py-2 text-center whitespace-nowrap text-[11px] text-slate-500">
                            {p.tierLabel}
                          </td>
                          <td className={`px-2 py-2 text-right whitespace-nowrap font-extrabold ${PROB_TEXT_COLOR(item.pTarget)}`}>
                            {item.mcReady && item.pTarget !== null ? fmtPct(item.pTarget, 1) : '…'}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">{fmtPct(item.expectedMu, 1)}</td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">{fmtPct(item.expectedSigma, 1)}</td>
                          <td className="px-2 py-2 text-right whitespace-nowrap text-rose-600 dark:text-rose-400">
                            {fmtPct(item.histMdd, 0)}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap font-semibold">
                            {p50 === null ? '-' : fmtMan(p50, false)}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            {p10 === null ? '-' : fmtMan(p10, false)}
                          </td>
                          <td className="max-w-[260px] px-2.5 py-2 text-[11px]">
                            <div className="truncate text-emerald-700 dark:text-emerald-400">
                              + {p.strongWhen[0]}
                            </div>
                            <div className="truncate text-rose-700 dark:text-rose-400">
                              - {p.weakWhen[0]}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center whitespace-nowrap">
                            {item.isCurrentPortfolio ? (
                              <span className="text-[11px] text-slate-400">현재</span>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => toggleCompareStrategy(p.id)}
                                  className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                                    isCompared
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {isCompared ? '✓비교' : '+비교'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyAndGo(item)}
                                  className="rounded-md bg-blue-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950"
                                >
                                  실험실
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Floating Strategy Compare Dock (Up to 3 shortlisted strategies) */}
      {comparedItems.length > 0 && !compareOpen && (
        <div
          className={`fixed z-30 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/80 bg-white/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur dark:border-emerald-700 dark:bg-slate-900/95 ${
            compact
              ? 'bottom-[68px] left-3 right-3'
              : 'bottom-4 left-1/2 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="inline-flex shrink-0 items-center gap-1 font-extrabold text-emerald-700 dark:text-emerald-400">
              <GitCompareArrows className="h-3.5 w-3.5" />
              <span>비교함 ({comparedItems.length}/3)</span>
            </span>
            {comparedItems.map((it) => (
              <span
                key={it.preset.id}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span>{it.preset.shortName}</span>
                <button
                  type="button"
                  aria-label={`${it.preset.name} 비교함에서 제거`}
                  onClick={() => toggleCompareStrategy(it.preset.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={clearCompareStrategies}
              className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              비우기
            </button>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
            >
              <span>나란히 비교</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Desktop Detail Modal */}
      {!compact && selectedEval && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedEval.preset.name}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="모달 닫기"
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              aria-label="닫기"
              onClick={() => setSelectedId(null)}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
            <StrategyDetailContent
              item={selectedEval}
              engine={finderEngine}
              isCompared={compareIds.includes(selectedEval.preset.id)}
              onToggleCompare={() => toggleCompareStrategy(selectedEval.preset.id)}
              onApplyStay={() => applyInPlace(selectedEval)}
              onApply={() => applyAndGo(selectedEval)}
            />
          </div>
        </div>
      )}

      {/* Desktop Side-by-Side 3-Strategy Compare Modal */}
      {!compact && compareOpen && comparedItems.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="후보 전략 나란히 비교"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="비교 모달 닫기"
            onClick={() => setCompareOpen(false)}
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              aria-label="닫기"
              onClick={() => setCompareOpen(false)}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
            <StrategyCompareContent
              items={comparedItems}
              currentEval={currentEval}
              engine={finderEngine}
              includeEvents={includeEvents}
              onRemoveId={(id) => {
                toggleCompareStrategy(id);
                if (comparedItems.length <= 1) setCompareOpen(false);
              }}
              onClearAll={() => {
                clearCompareStrategies();
                setCompareOpen(false);
              }}
              onApplyInPlace={(it) => applyInPlace(it)}
              onApplyAndGoLab={(it) => applyAndGo(it)}
            />
          </div>
        </div>
      )}

      {/* Mobile Side-by-Side Compare BottomSheet */}
      {compact && (
        <BottomSheet
          open={compareOpen && comparedItems.length > 0}
          title="후보 전략 나란히 비교"
          onClose={() => setCompareOpen(false)}
        >
          <StrategyCompareContent
            compact
            items={comparedItems}
            currentEval={currentEval}
            engine={finderEngine}
            includeEvents={includeEvents}
            onRemoveId={(id) => {
              toggleCompareStrategy(id);
              if (comparedItems.length <= 1) setCompareOpen(false);
            }}
            onClearAll={() => {
              clearCompareStrategies();
              setCompareOpen(false);
            }}
            onApplyInPlace={(it) => applyInPlace(it)}
            onApplyAndGoLab={(it) => applyAndGo(it)}
          />
        </BottomSheet>
      )}
    </div>
  );
}
