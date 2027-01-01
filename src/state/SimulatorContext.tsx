import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildHistoricalDB, calcSeriesStats } from '../data/historicalDb';
import { EVENT_TEMPLATES, PERSONAS, TOP_PRESETS, US_PRESETS } from '../data/presets';
import { solveRequiredReturn } from '../engine/goalSolver';
import { prepareSimModel } from '../engine/model';
import {
  calcMaxCi95Pct,
  executeMonteCarloAsyncCancellable,
  executeMonteCarloSync,
} from '../engine/monteCarlo';
import { scaleTotalEquityWeight } from '../engine/rebalance';
import { runWhatIfComparisons } from '../engine/whatIf';
import type {
  ChangeDeltaSummary,
  DivCompRow,
  DivViewMode,
  EngineMode,
  EventTemplateKey,
  HistoricalDB,
  LifeEvent,
  PersonaKey,
  PinnedSnap,
  SavingsSensRow,
  SeriesStats,
  ShellMode,
  SimKpiSnapshot,
  SimResult,
  SimState,
  StrategyPreset,
  StressKey,
  TopPresetKey,
  UsPresetKey,
  ViewMode,
} from '../types/simulator';
import { buildAnnualCSV, buildMonthlyCSV, downloadBlob, parseCustomCSVText } from '../utils/csv';
import { fmtMan } from '../utils/format';
import {
  clearStateStorage,
  decodeStateFromHash,
  encodeStateToHash,
  loadShellMode,
  loadStateFromStorage,
  loadThemeMode,
  sanitizeState,
  saveShellMode,
  saveStateToStorage,
  saveThemeMode,
} from '../utils/persistence';
import { makeDefaultAssetParams, makeDefaultState } from './defaults';

export function formatEngineLabel(engine: EngineMode, n: number, compact = false): string {
  const name =
    engine === 'bootstrap'
      ? compact
        ? '역사'
        : '역사 데이터'
      : engine === 'fat_tail'
        ? compact
          ? '실증·t'
          : '실증상관·t'
        : compact
          ? '정규'
          : '정규분포';
  return `${name} ${n.toLocaleString()}회`;
}

export function formatPrecisionBadge(n: number): string {
  return `±${calcMaxCi95Pct(n).toFixed(1)}%p`;
}

function cloneSimState(s: SimState): SimState {
  const assetParams = {} as SimState['assetParams'];
  for (const k of Object.keys(s.assetParams) as Array<keyof SimState['assetParams']>) {
    assetParams[k] = { ...s.assetParams[k] };
  }
  return {
    ...s,
    topWeights: s.topWeights.slice() as SimState['topWeights'],
    topLocks: s.topLocks.slice() as SimState['topLocks'],
    usWeights: s.usWeights.slice() as SimState['usWeights'],
    usLocks: s.usLocks.slice() as SimState['usLocks'],
    assetParams,
    events: s.events.map((e) => ({ ...e })),
  };
}

function extractKpiSnapshot(s: SimState, sim: SimResult | null): SimKpiSnapshot | null {
  if (!sim) return null;
  const T = sim.T;
  const inflEnd = sim.M.inflF[T] || 1;
  const req = solveRequiredReturn(s, true);
  return {
    p50Real: sim.pct.p50[T] / inflEnd,
    p50Nom: sim.pct.p50[T],
    p10Real: sim.pct.p10[T] / inflEnd,
    pTarget: sim.pTarget,
    reqNom: req.reqNominalCagr,
  };
}

const PATCH_LABELS: Partial<Record<keyof SimState, string>> = {
  targetReal: '목표 순자산',
  initWealth: '현재 보유자산',
  monthlySave: '월 저축액',
  years: '투자 기간',
  saveGrowth: '저축 증가율',
  currentAge: '현재 나이',
  engine: '수익률 엔진',
  inflation: '물가상승률',
  rebal: '리밸런싱',
  divReinvest: '배당 재투자',
  divTax: '배당세',
  taxRate: '세제혜택',
};

function inferPatchGesture(patch: Partial<SimState>): { key: string; label: string } {
  const keys = Object.keys(patch) as Array<keyof SimState>;
  if (keys.length === 1) {
    const k = keys[0];
    return { key: `patch:${k}`, label: PATCH_LABELS[k] ?? '설정 변경' };
  }
  return { key: `patch:${keys.sort().join(',')}`, label: '설정 변경' };
}

interface UndoEntry {
  state: SimState;
  kpi: SimKpiSnapshot | null;
  label: string;
}

interface SimulatorContextValue {
  state: SimState;
  userExpectedReturn: number;
  compareIds: string[];
  canUndo: boolean;
  undoCount: number;
  lastUndoLabel: string | null;
  lastDelta: ChangeDeltaSummary | null;
  builtinDB: HistoricalDB;
  builtinStats: Record<string, SeriesStats>;
  activeDB: HistoricalDB;
  customDB: HistoricalDB | null;
  viewMode: ViewMode;
  divViewMode: DivViewMode;
  darkMode: boolean;
  shellMode: ShellMode;
  stressSet: Set<StressKey>;
  pinnedSnap: PinnedSnap | null;
  lastSim: SimResult | null;
  lastBaseSim: SimResult | null;
  sensRows: SavingsSensRow[] | null;
  divCompRows: DivCompRow[] | null;
  sensStatus: string;
  divCompStatus: string;
  isRefining: boolean;
  refinePct: number;
  isRunning5k: boolean;
  progPct: number;
  toast: string | null;

  setUserExpectedReturn: (val: number) => void;
  toggleCompareStrategy: (id: string) => void;
  setCompareStrategies: (ids: string[]) => void;
  clearCompareStrategies: () => void;
  undo: () => void;
  dismissDelta: () => void;
  updateState: (patch: Partial<SimState>, immediate?: boolean, labelOverride?: string) => void;
  setTotalEquityPct: (pct: number) => void;
  updateAssetParam: (key: keyof SimState['assetParams'], field: 'muTotal' | 'sigma', val: number) => void;
  resetAssetParams: () => void;
  setWeightsGroup: (group: 'top' | 'us', nextWeights: number[]) => void;
  toggleLock: (group: 'top' | 'us', idx: number) => void;
  toggleUsOpen: () => void;
  applyTopPreset: (key: TopPresetKey) => void;
  applyUsPreset: (key: UsPresetKey) => void;
  applyPersona: (key: PersonaKey) => void;
  applyStrategyPreset: (preset: StrategyPreset, engineOverride?: EngineMode) => void;
  addEvent: (tplKey: EventTemplateKey) => void;
  updateEvent: (idx: number, patch: Partial<LifeEvent>, immediate?: boolean) => void;
  deleteEvent: (idx: number) => void;
  toggleStress: (key: StressKey) => void;
  clearStress: () => void;
  pinCurrentStrategy: () => void;
  clearPin: () => void;
  runPrecision: (targetN?: number) => Promise<void>;
  runPrecision5000: () => Promise<void>;
  setViewMode: (mode: ViewMode) => void;
  setDivViewMode: (mode: DivViewMode) => void;
  toggleDarkMode: () => void;
  setShellMode: (mode: ShellMode) => void;
  copyShareUrl: () => Promise<void>;
  exportJson: () => void;
  importJsonFile: (file: File) => Promise<void>;
  resetAll: () => void;
  downloadMonthlyCsv: () => void;
  downloadAnnualCsv: () => void;
  uploadCustomCsv: (file: File) => Promise<void>;
  revertBuiltinDB: () => void;
  showToast: (msg: string) => void;
}

const SimulatorContext = createContext<SimulatorContextValue | null>(null);

export function SimulatorProvider({ children }: { children: React.ReactNode }) {
  const builtinDB = useMemo(() => buildHistoricalDB(), []);
  const builtinStats = useMemo(() => {
    const map: Record<string, SeriesStats> = {};
    for (const k of Object.keys(builtinDB.series)) {
      map[k] = calcSeriesStats(builtinDB.series[k], builtinDB.dates);
    }
    return map;
  }, [builtinDB]);

  const [state, setState] = useState<SimState>(() => {
    const fromHash = typeof window !== 'undefined' ? decodeStateFromHash(window.location.hash) : null;
    if (fromHash) return fromHash;
    const fromStorage = typeof window !== 'undefined' ? loadStateFromStorage() : null;
    if (fromStorage) return fromStorage;
    return makeDefaultState();
  });

  const [userExpectedReturn, setUserExpectedReturnState] = useState<number>(0.08);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [undoCount, setUndoCount] = useState<number>(0);
  const [lastUndoLabel, setLastUndoLabel] = useState<string | null>(null);
  const [baselineSnap, setBaselineSnap] = useState<{
    kpi: SimKpiSnapshot;
    label: string;
    at: number;
  } | null>(null);

  const [customDB, setCustomDB] = useState<HistoricalDB | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('real');
  const [divViewMode, setDivViewMode] = useState<DivViewMode>('annual');
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? loadThemeMode() : false,
  );
  const [shellMode, setShellModeState] = useState<ShellMode>(() =>
    typeof window !== 'undefined' ? loadShellMode() : 'auto',
  );
  const [stressSet, setStressSet] = useState<Set<StressKey>>(() => new Set());
  const [pinnedSnap, setPinnedSnap] = useState<PinnedSnap | null>(null);
  const [lastSim, setLastSim] = useState<SimResult | null>(null);
  const [lastBaseSim, setLastBaseSim] = useState<SimResult | null>(null);
  const [sensRows, setSensRows] = useState<SavingsSensRow[] | null>(null);
  const [divCompRows, setDivCompRows] = useState<DivCompRow[] | null>(null);
  const [sensStatus, setSensStatus] = useState('');
  const [divCompStatus, setDivCompStatus] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refinePct, setRefinePct] = useState(0);
  const [isRunning5k, setIsRunning5k] = useState(false);
  const [progPct, setProgPct] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const refineTimerRef = useRef<number | null>(null);
  const deltaTimerRef = useRef<number | null>(null);
  const simTokenRef = useRef(0);
  const compTokenRef = useRef(0);
  const undoStackRef = useRef<UndoEntry[]>([]);
  const lastGestureRef = useRef<{ key: string; ts: number } | null>(null);
  const stateRef = useRef(state);
  const dbRef = useRef<HistoricalDB>(customDB || builtinDB);
  const stressRef = useRef(stressSet);
  const lastSimRef = useRef<SimResult | null>(lastSim);

  stateRef.current = state;
  const activeDB = customDB || builtinDB;
  dbRef.current = activeDB;
  stressRef.current = stressSet;
  lastSimRef.current = lastSim;

  const setUserExpectedReturn = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(0.25, Number.isFinite(val) ? val : 0.08));
    setUserExpectedReturnState(clamped);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const toggleCompareStrategy = useCallback(
    (id: string) => {
      if (!id || id === '__current__') return;
      setCompareIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 3) {
          showToast('비교함에는 최대 3개 전략까지 담을 수 있습니다. (가장 먼저 담은 전략 교체)');
          return [...prev.slice(1), id];
        }
        return [...prev, id];
      });
    },
    [showToast],
  );

  const setCompareStrategies = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids.filter((id) => id && id !== '__current__'))).slice(0, 3);
    setCompareIds(unique);
  }, []);

  const clearCompareStrategies = useCallback(() => {
    setCompareIds([]);
  }, []);

  const dismissDelta = useCallback(() => {
    if (deltaTimerRef.current) {
      window.clearTimeout(deltaTimerRef.current);
      deltaTimerRef.current = null;
    }
    setBaselineSnap(null);
  }, []);

  const armDeltaAutoHide = useCallback(() => {
    if (deltaTimerRef.current) window.clearTimeout(deltaTimerRef.current);
    deltaTimerRef.current = window.setTimeout(() => {
      setBaselineSnap(null);
    }, 14000);
  }, []);

  const recordUndoBeforeEdit = useCallback(
    (gestureKey: string, label: string) => {
      const now = Date.now();
      const last = lastGestureRef.current;
      if (last && last.key === gestureKey && now - last.ts < 1500 && undoStackRef.current.length > 0) {
        lastGestureRef.current = { key: gestureKey, ts: now };
        setBaselineSnap((prev) => (prev ? { ...prev, label, at: now } : prev));
        armDeltaAutoHide();
        return;
      }

      const snapState = cloneSimState(stateRef.current);
      const snapKpi = extractKpiSnapshot(stateRef.current, lastSimRef.current);
      undoStackRef.current.push({ state: snapState, kpi: snapKpi, label });
      if (undoStackRef.current.length > 25) {
        undoStackRef.current.shift();
      }
      lastGestureRef.current = { key: gestureKey, ts: now };
      setUndoCount(undoStackRef.current.length);
      setLastUndoLabel(label);
      if (snapKpi) {
        setBaselineSnap({ kpi: snapKpi, label, at: now });
        armDeltaAutoHide();
      }
    },
    [armDeltaAutoHide],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    saveThemeMode(darkMode);
  }, [darkMode]);

  const triggerWhatIf = useCallback(
    (s: SimState, db: HistoricalDB, baseResult: SimResult, stress: Set<StressKey>) => {
      const token = ++compTokenRef.current;
      setSensStatus('계산 중…');
      setDivCompStatus('계산 중…');
      void runWhatIfComparisons(
        s,
        db,
        baseResult,
        {
          crash: stress.has('crash'),
          inflOverride: stress.has('highInfl') ? 0.045 : null,
          pause: stress.has('pause'),
        },
        {
          isCancelled: () => token !== compTokenRef.current,
          onSavingsReady: (rows, baseN) => {
            setSensRows(rows);
            setSensStatus(`${baseN.toLocaleString()}회 기준`);
          },
          onDividendReady: (rows, baseN) => {
            setDivCompRows(rows);
            setDivCompStatus(`${baseN.toLocaleString()}회 기준`);
          },
        },
      );
    },
    [],
  );

  const runProgressiveSim = useCallback(
    (s: SimState, db: HistoricalDB, stress: Set<StressKey>) => {
      const token = ++simTokenRef.current;
      compTokenRef.current++;
      if (refineTimerRef.current) {
        window.clearTimeout(refineTimerRef.current);
        refineTimerRef.current = null;
      }
      setIsRunning5k(false);
      setProgPct(0);

      const hasStress = stress.size > 0;
      const baseFast = executeMonteCarloSync(prepareSimModel(s, db, { N: 1000 }));
      let fastFinal: SimResult;
      if (hasStress) {
        const stressedFast = executeMonteCarloSync(
          prepareSimModel(s, db, {
            N: 1000,
            crash: stress.has('crash'),
            inflOverride: stress.has('highInfl') ? 0.045 : null,
            pause: stress.has('pause'),
          }),
        );
        setLastBaseSim(baseFast);
        fastFinal = stressedFast;
      } else {
        setLastBaseSim(null);
        fastFinal = baseFast;
      }

      setLastSim(fastFinal);
      lastSimRef.current = fastFinal;
      saveStateToStorage(s);
      setIsRefining(true);
      setRefinePct(20);
      setSensStatus('보정 대기…');
      setDivCompStatus('보정 대기…');

      refineTimerRef.current = window.setTimeout(() => {
        if (token !== simTokenRef.current) return;
        const isCancelled = () => token !== simTokenRef.current;

        void (async () => {
          let preciseFinal: SimResult | null = null;
          if (hasStress) {
            const basePrecise = await executeMonteCarloAsyncCancellable(
              prepareSimModel(s, db, { N: 5000 }),
              (f) => {
                if (!isCancelled()) setRefinePct(Math.round(20 + f * 40));
              },
              isCancelled,
            );
            if (!basePrecise || isCancelled()) return;

            const stressedPrecise = await executeMonteCarloAsyncCancellable(
              prepareSimModel(s, db, {
                N: 5000,
                crash: stress.has('crash'),
                inflOverride: stress.has('highInfl') ? 0.045 : null,
                pause: stress.has('pause'),
              }),
              (f) => {
                if (!isCancelled()) setRefinePct(Math.round(60 + f * 40));
              },
              isCancelled,
            );
            if (!stressedPrecise || isCancelled()) return;
            setLastBaseSim(basePrecise);
            preciseFinal = stressedPrecise;
          } else {
            preciseFinal = await executeMonteCarloAsyncCancellable(
              prepareSimModel(s, db, { N: 5000 }),
              (f) => {
                if (!isCancelled()) setRefinePct(Math.round(20 + f * 80));
              },
              isCancelled,
            );
            if (!preciseFinal || isCancelled()) return;
            setLastBaseSim(null);
          }

          if (isCancelled()) return;
          setLastSim(preciseFinal);
          lastSimRef.current = preciseFinal;
          setIsRefining(false);
          setRefinePct(100);
          triggerWhatIf(s, db, preciseFinal, stress);
        })();
      }, 260);
    },
    [triggerWhatIf],
  );

  const scheduleSim = useCallback(
    (s: SimState, immediate = false) => {
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      if (immediate) {
        runProgressiveSim(s, dbRef.current, stressRef.current);
      } else {
        simTimerRef.current = window.setTimeout(() => {
          runProgressiveSim(stateRef.current, dbRef.current, stressRef.current);
        }, 70);
      }
    },
    [runProgressiveSim],
  );

  // Initial simulation run on mount
  useEffect(() => {
    runProgressiveSim(stateRef.current, dbRef.current, stressRef.current);
    return () => {
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      if (refineTimerRef.current) window.clearTimeout(refineTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (deltaTimerRef.current) window.clearTimeout(deltaTimerRef.current);
      simTokenRef.current++;
      compTokenRef.current++;
    };
  }, [runProgressiveSim]);

  const undo = useCallback(() => {
    const entry = undoStackRef.current.pop();
    if (!entry) return;
    lastGestureRef.current = null;
    setUndoCount(undoStackRef.current.length);
    setLastUndoLabel(
      undoStackRef.current.length > 0
        ? undoStackRef.current[undoStackRef.current.length - 1].label
        : null,
    );
    dismissDelta();
    setState(entry.state);
    stateRef.current = entry.state;
    runProgressiveSim(entry.state, dbRef.current, stressRef.current);
    showToast(`↩ "${entry.label}" 변경 전으로 되돌렸습니다.`);
  }, [dismissDelta, runProgressiveSim, showToast]);

  // Global Ctrl+Z / Cmd+Z undo shortcut when not typing in a text field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const el = document.activeElement;
        const tag = el?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          const type = (el as HTMLInputElement).type;
          if (type !== 'range' && type !== 'checkbox') return;
        }
        if (undoStackRef.current.length > 0) {
          e.preventDefault();
          undo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo]);

  const updateState = useCallback(
    (patch: Partial<SimState>, immediate = false, labelOverride?: string) => {
      const { key, label } = inferPatchGesture(patch);
      const onlyAgeChange =
        Object.keys(patch).length === 1 && Object.prototype.hasOwnProperty.call(patch, 'currentAge');
      if (!onlyAgeChange) {
        recordUndoBeforeEdit(key, labelOverride ?? label);
      }
      setState((prev) => {
        const next = { ...prev, ...patch };
        stateRef.current = next;
        if (onlyAgeChange) {
          saveStateToStorage(next);
        } else {
          scheduleSim(next, immediate);
        }
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const setTotalEquityPct = useCallback(
    (pct: number) => {
      recordUndoBeforeEdit('weights:totalEquity', '주식 비중 조절');
      setState((prev) => {
        const { weights, locksReleased } = scaleTotalEquityWeight(
          prev.topWeights,
          pct,
          prev.topLocks,
        );
        const next: SimState = {
          ...prev,
          topWeights: weights,
          topLocks: locksReleased ? [false, false, false, false, false] : prev.topLocks,
        };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const updateAssetParam = useCallback(
    (key: keyof SimState['assetParams'], field: 'muTotal' | 'sigma', val: number) => {
      recordUndoBeforeEdit(`asset:${key}:${field}`, `${key} 가정 수정`);
      setState((prev) => {
        const clamped =
          field === 'muTotal'
            ? Math.max(-0.5, Math.min(0.6, val))
            : Math.max(0, Math.min(1.2, val));
        const next: SimState = {
          ...prev,
          assetParams: {
            ...prev.assetParams,
            [key]: { ...prev.assetParams[key], [field]: clamped },
          },
        };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const resetAssetParams = useCallback(() => {
    updateState({ assetParams: makeDefaultAssetParams() }, false, '기대수익 가정 초기화');
  }, [updateState]);

  const setWeightsGroup = useCallback(
    (group: 'top' | 'us', nextWeights: number[]) => {
      recordUndoBeforeEdit(
        `weights:${group}`,
        group === 'top' ? '자산군 비중 조절' : '미국 ETF 비중 조절',
      );
      setState((prev) => {
        const next: SimState =
          group === 'top'
            ? { ...prev, topWeights: nextWeights.slice() as SimState['topWeights'] }
            : { ...prev, usWeights: nextWeights.slice() as SimState['usWeights'] };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const toggleLock = useCallback((group: 'top' | 'us', idx: number) => {
    setState((prev) => {
      if (group === 'top') {
        const locks = prev.topLocks.slice() as SimState['topLocks'];
        locks[idx] = !locks[idx];
        const next = { ...prev, topLocks: locks };
        saveStateToStorage(next);
        return next;
      }
      const locks = prev.usLocks.slice() as SimState['usLocks'];
      locks[idx] = !locks[idx];
      const next = { ...prev, usLocks: locks };
      saveStateToStorage(next);
      return next;
    });
  }, []);

  const toggleUsOpen = useCallback(() => {
    setState((prev) => ({ ...prev, usOpen: !prev.usOpen }));
  }, []);

  const applyTopPreset = useCallback(
    (key: TopPresetKey) => {
      const p = TOP_PRESETS[key];
      updateState(
        {
          topWeights: p.w.slice() as SimState['topWeights'],
          topLocks: p.locks.slice() as SimState['topLocks'],
        },
        false,
        `${p.label} 비중 프리셋`,
      );
    },
    [updateState],
  );

  const applyUsPreset = useCallback(
    (key: UsPresetKey) => {
      const p = US_PRESETS[key];
      updateState(
        { usWeights: p.w.slice() as SimState['usWeights'], usLocks: [false, false, false, false] },
        false,
        `미국 ${p.label}`,
      );
    },
    [updateState],
  );

  const applyPersona = useCallback(
    (key: PersonaKey) => {
      const p = PERSONAS[key];
      lastGestureRef.current = null;
      updateState(
        {
          currentAge: stateRef.current.currentAge === null ? null : p.currentAge,
          years: p.years,
          initWealth: p.initWealth,
          monthlySave: p.monthlySave,
          saveGrowth: p.saveGrowth,
          targetReal: p.targetReal,
          topWeights: TOP_PRESETS[p.topPreset].w.slice() as SimState['topWeights'],
          topLocks: TOP_PRESETS[p.topPreset].locks.slice() as SimState['topLocks'],
          usWeights: US_PRESETS[p.usPreset].w.slice() as SimState['usWeights'],
          usLocks: [false, false, false, false],
          events: p.events.map((e) => ({ ...e })),
        },
        true,
        `${p.label} 시나리오`,
      );
      showToast('시나리오 프리셋이 적용되었습니다.');
    },
    [updateState, showToast],
  );

  const applyStrategyPreset = useCallback(
    (preset: StrategyPreset, engineOverride?: EngineMode) => {
      lastGestureRef.current = null;
      updateState(
        {
          topWeights: preset.topWeights.slice() as SimState['topWeights'],
          topLocks: [false, false, false, false, false],
          usWeights: preset.usWeights.slice() as SimState['usWeights'],
          usLocks: [false, false, false, false],
          rebal: preset.rebal,
          ...(engineOverride ? { engine: engineOverride } : {}),
        },
        true,
        `${preset.shortName} 전략 적용`,
      );
      showToast(`"${preset.name}" 전략이 시뮬레이터에 적용되었습니다.`);
    },
    [updateState, showToast],
  );

  const addEvent = useCallback(
    (tplKey: EventTemplateKey) => {
      const tpl = EVENT_TEMPLATES[tplKey];
      lastGestureRef.current = null;
      recordUndoBeforeEdit(`event:add:${tplKey}`, `${tpl.name} 추가`);
      setState((prev) => {
        const next = { ...prev, events: [...prev.events, { ...tpl }] };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const updateEvent = useCallback(
    (idx: number, patch: Partial<LifeEvent>, immediate = false) => {
      recordUndoBeforeEdit(`event:edit:${idx}`, '생애 이벤트 수정');
      setState((prev) => {
        const events = prev.events.slice();
        const cur = events[idx];
        if (!cur) return prev;
        const merged: LifeEvent = { ...cur, ...patch };
        if (merged.mode !== 'once' && merged.endYear < merged.year) {
          merged.endYear = patch.mode ? Math.min(50, merged.year + 5) : merged.year;
        }
        if (merged.mode === 'once') merged.endYear = merged.year;
        events[idx] = merged;
        const next = { ...prev, events };
        stateRef.current = next;
        scheduleSim(next, immediate);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const deleteEvent = useCallback(
    (idx: number) => {
      lastGestureRef.current = null;
      recordUndoBeforeEdit(`event:del:${idx}`, '생애 이벤트 삭제');
      setState((prev) => {
        const events = prev.events.slice();
        events.splice(idx, 1);
        const next = { ...prev, events };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [recordUndoBeforeEdit, scheduleSim],
  );

  const toggleStress = useCallback(
    (key: StressKey) => {
      setStressSet((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        stressRef.current = next;
        runProgressiveSim(stateRef.current, dbRef.current, next);
        return next;
      });
    },
    [runProgressiveSim],
  );

  const clearStress = useCallback(() => {
    const empty = new Set<StressKey>();
    setStressSet(empty);
    stressRef.current = empty;
    runProgressiveSim(stateRef.current, dbRef.current, empty);
  }, [runProgressiveSim]);

  const pinCurrentStrategy = useCallback(() => {
    const R = lastSimRef.current;
    if (!R) return;
    const T = R.T;
    const p50Nom = Float64Array.from(R.pct.p50);
    const p50Real = Float64Array.from({ length: T + 1 }, (_, t) => R.pct.p50[t] / R.M.inflF[t]);
    const eq = stateRef.current.topWeights[0] + stateRef.current.topWeights[1];
    setPinnedSnap({
      label: `주식 ${eq}% · 월 ${fmtMan(stateRef.current.monthlySave, false)}`,
      T,
      p50Nom,
      p50Real,
      p10Real: R.pct.p10[T] / R.M.inflF[T],
    });
    saveStateToStorage(stateRef.current);
    showToast('현재 전략이 비교 기준선(녹색 점선)으로 고정되었습니다.');
  }, [showToast]);

  const clearPin = useCallback(() => {
    setPinnedSnap(null);
    saveStateToStorage(stateRef.current);
  }, []);

  const runPrecision = useCallback(
    async (explicitN?: number) => {
      const currentN = lastSimRef.current?.N ?? 0;
      const targetN = explicitN ?? (currentN >= 5000 ? 10000 : 5000);

      if (simTimerRef.current) {
        window.clearTimeout(simTimerRef.current);
        simTimerRef.current = null;
      }
      if (refineTimerRef.current) {
        window.clearTimeout(refineTimerRef.current);
        refineTimerRef.current = null;
      }

      const token = ++simTokenRef.current;
      const isCancelled = () => token !== simTokenRef.current;
      setIsRefining(false);
      setIsRunning5k(true);
      setProgPct(0);

      const s = stateRef.current;
      const db = dbRef.current;
      const stress = stressRef.current;
      const hasStress = stress.size > 0;

      try {
        let finalRes: SimResult | null = null;
        if (hasStress) {
          const baseRes = await executeMonteCarloAsyncCancellable(
            prepareSimModel(s, db, { N: targetN }),
            (f) => {
              if (!isCancelled()) setProgPct(Math.round(f * 50));
            },
            isCancelled,
          );
          if (!baseRes || isCancelled()) return;
          const stressedRes = await executeMonteCarloAsyncCancellable(
            prepareSimModel(s, db, {
              N: targetN,
              crash: stress.has('crash'),
              inflOverride: stress.has('highInfl') ? 0.045 : null,
              pause: stress.has('pause'),
            }),
            (f) => {
              if (!isCancelled()) setProgPct(Math.round(50 + f * 50));
            },
            isCancelled,
          );
          if (!stressedRes || isCancelled()) return;
          setLastBaseSim(baseRes);
          finalRes = stressedRes;
        } else {
          finalRes = await executeMonteCarloAsyncCancellable(
            prepareSimModel(s, db, { N: targetN }),
            (f) => {
              if (!isCancelled()) setProgPct(Math.round(f * 100));
            },
            isCancelled,
          );
          if (!finalRes || isCancelled()) return;
          setLastBaseSim(null);
        }

        if (isCancelled()) return;
        setLastSim(finalRes);
        lastSimRef.current = finalRes;
        saveStateToStorage(s);
        triggerWhatIf(s, db, finalRes, stress);
        showToast(
          `${targetN.toLocaleString()}회 정밀 시뮬레이션 완료 (${formatPrecisionBadge(targetN)}, ${(finalRes.elapsedMs / 1000).toFixed(2)}초)`,
        );
      } finally {
        if (token === simTokenRef.current) {
          setIsRunning5k(false);
        }
      }
    },
    [triggerWhatIf, showToast],
  );

  const runPrecision5000 = useCallback(() => runPrecision(), [runPrecision]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((d) => !d);
  }, []);

  const setShellMode = useCallback((mode: ShellMode) => {
    setShellModeState(mode);
    saveShellMode(mode);
  }, []);

  const copyShareUrl = useCallback(async () => {
    const hash = `#s=${encodeStateToHash(stateRef.current)}`;
    try {
      window.history.replaceState(null, '', hash);
    } catch {
      try {
        window.location.hash = hash;
      } catch {
        // Ignore
      }
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('현재 설정이 담긴 공유 URL이 클립보드에 복사되었습니다!');
    } catch {
      showToast('주소창 URL에 현재 설정이 저장되었습니다. 복사해서 공유하세요!');
    }
  }, [showToast]);

  const exportJson = useCallback(() => {
    const date = new Date().toISOString().slice(0, 10);
    downloadBlob(
      `personal-wealth-sim-${date}.json`,
      JSON.stringify(stateRef.current, null, 2),
      'application/json',
    );
  }, []);

  const importJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const next = sanitizeState(JSON.parse(text));
        lastGestureRef.current = null;
        recordUndoBeforeEdit('import:json', 'JSON 불러오기');
        setState(next);
        stateRef.current = next;
        runProgressiveSim(next, dbRef.current, stressRef.current);
        showToast('설정 JSON을 불러왔습니다.');
      } catch (err) {
        showToast(`JSON 오류: ${(err as Error).message}`);
      }
    },
    [recordUndoBeforeEdit, runProgressiveSim, showToast],
  );

  const resetAll = useCallback(() => {
    const next = makeDefaultState();
    const emptyStress = new Set<StressKey>();
    lastGestureRef.current = null;
    recordUndoBeforeEdit('reset:all', '기본값 초기화');
    setState(next);
    stateRef.current = next;
    setUserExpectedReturnState(0.08);
    setCompareIds([]);
    setStressSet(emptyStress);
    stressRef.current = emptyStress;
    setPinnedSnap(null);
    dismissDelta();
    clearStateStorage();
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      try {
        window.location.hash = '';
      } catch {
        // Ignore
      }
    }
    runProgressiveSim(next, dbRef.current, emptyStress);
    showToast('기본 설정으로 초기화되었습니다. (되돌리기 가능)');
  }, [dismissDelta, recordUndoBeforeEdit, runProgressiveSim, showToast]);

  const downloadMonthlyCsv = useCallback(() => {
    const db = dbRef.current;
    downloadBlob(
      `historical-monthly-returns-${db.id}.csv`,
      buildMonthlyCSV(db, stateRef.current),
      'text/csv;charset=utf-8',
    );
  }, []);

  const downloadAnnualCsv = useCallback(() => {
    const db = dbRef.current;
    downloadBlob(
      `historical-annual-returns-${db.id}.csv`,
      buildAnnualCSV(db, stateRef.current),
      'text/csv;charset=utf-8',
    );
  }, []);

  const uploadCustomCsv = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const { db, rowCount } = parseCustomCSVText(text, file.name, builtinDB);
        setCustomDB(db);
        dbRef.current = db;
        const nextState: SimState = { ...stateRef.current, engine: 'bootstrap' };
        setState(nextState);
        stateRef.current = nextState;
        runProgressiveSim(nextState, db, stressRef.current);
        showToast(`CSV ${rowCount}개월 로드 완료 (부트스트랩 모드 적용)`);
      } catch (err) {
        showToast(`CSV 오류: ${(err as Error).message}`);
      }
    },
    [builtinDB, runProgressiveSim, showToast],
  );

  const revertBuiltinDB = useCallback(() => {
    setCustomDB(null);
    dbRef.current = builtinDB;
    runProgressiveSim(stateRef.current, builtinDB, stressRef.current);
    showToast('내장 역사적 데이터셋으로 복귀했습니다.');
  }, [builtinDB, runProgressiveSim, showToast]);

  const lastDelta = useMemo<ChangeDeltaSummary | null>(() => {
    if (!baselineSnap || !lastSim) return null;
    const cur = extractKpiSnapshot(state, lastSim);
    if (!cur) return null;
    const dP50Real = cur.p50Real - baselineSnap.kpi.p50Real;
    const dP50Nom = cur.p50Nom - baselineSnap.kpi.p50Nom;
    const dP10Real = cur.p10Real - baselineSnap.kpi.p10Real;
    const dPTarget = cur.pTarget - baselineSnap.kpi.pTarget;
    const dReqNom = cur.reqNom - baselineSnap.kpi.reqNom;
    if (
      Math.abs(dP50Real) < 1 &&
      Math.abs(dPTarget) < 0.0005 &&
      Math.abs(dReqNom) < 0.0005
    ) {
      return null;
    }
    return {
      label: baselineSnap.label,
      dP50Real,
      dP50Nom,
      dP10Real,
      dPTarget,
      dReqNom,
      at: baselineSnap.at,
    };
  }, [baselineSnap, lastSim, state]);

  const canUndo = undoCount > 0;

  const value = useMemo<SimulatorContextValue>(
    () => ({
      state,
      userExpectedReturn,
      compareIds,
      canUndo,
      undoCount,
      lastUndoLabel,
      lastDelta,
      builtinDB,
      builtinStats,
      activeDB,
      customDB,
      viewMode,
      divViewMode,
      darkMode,
      shellMode,
      stressSet,
      pinnedSnap,
      lastSim,
      lastBaseSim,
      sensRows,
      divCompRows,
      sensStatus,
      divCompStatus,
      isRefining,
      refinePct,
      isRunning5k,
      progPct,
      toast,
      setUserExpectedReturn,
      toggleCompareStrategy,
      setCompareStrategies,
      clearCompareStrategies,
      undo,
      dismissDelta,
      updateState,
      setTotalEquityPct,
      updateAssetParam,
      resetAssetParams,
      setWeightsGroup,
      toggleLock,
      toggleUsOpen,
      applyTopPreset,
      applyUsPreset,
      applyPersona,
      applyStrategyPreset,
      addEvent,
      updateEvent,
      deleteEvent,
      toggleStress,
      clearStress,
      pinCurrentStrategy,
      clearPin,
      runPrecision,
      runPrecision5000,
      setViewMode,
      setDivViewMode,
      toggleDarkMode,
      setShellMode,
      copyShareUrl,
      exportJson,
      importJsonFile,
      resetAll,
      downloadMonthlyCsv,
      downloadAnnualCsv,
      uploadCustomCsv,
      revertBuiltinDB,
      showToast,
    }),
    [
      state,
      userExpectedReturn,
      compareIds,
      canUndo,
      undoCount,
      lastUndoLabel,
      lastDelta,
      builtinDB,
      builtinStats,
      activeDB,
      customDB,
      viewMode,
      divViewMode,
      darkMode,
      shellMode,
      stressSet,
      pinnedSnap,
      lastSim,
      lastBaseSim,
      sensRows,
      divCompRows,
      sensStatus,
      divCompStatus,
      isRefining,
      refinePct,
      isRunning5k,
      progPct,
      toast,
      setUserExpectedReturn,
      toggleCompareStrategy,
      setCompareStrategies,
      clearCompareStrategies,
      undo,
      dismissDelta,
      updateState,
      setTotalEquityPct,
      updateAssetParam,
      resetAssetParams,
      setWeightsGroup,
      toggleLock,
      toggleUsOpen,
      applyTopPreset,
      applyUsPreset,
      applyPersona,
      applyStrategyPreset,
      addEvent,
      updateEvent,
      deleteEvent,
      toggleStress,
      clearStress,
      pinCurrentStrategy,
      clearPin,
      runPrecision,
      runPrecision5000,
      toggleDarkMode,
      setShellMode,
      copyShareUrl,
      exportJson,
      importJsonFile,
      resetAll,
      downloadMonthlyCsv,
      downloadAnnualCsv,
      uploadCustomCsv,
      revertBuiltinDB,
      showToast,
    ],
  );

  return <SimulatorContext.Provider value={value}>{children}</SimulatorContext.Provider>;
}

export function useSimulator(): SimulatorContextValue {
  const ctx = useContext(SimulatorContext);
  if (!ctx) throw new Error('useSimulator must be used inside SimulatorProvider');
  return ctx;
}
