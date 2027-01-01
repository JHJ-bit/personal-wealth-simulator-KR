import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildHistoricalDB, calcSeriesStats } from '../data/historicalDb';
import { EVENT_TEMPLATES, PERSONAS, TOP_PRESETS, US_PRESETS } from '../data/presets';
import { prepareSimModel } from '../engine/model';
import { executeMonteCarloAsync, executeMonteCarloSync } from '../engine/monteCarlo';
import { runWhatIfComparisons } from '../engine/whatIf';
import type {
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

interface SimulatorContextValue {
  state: SimState;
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
  isRunning5k: boolean;
  progPct: number;
  toast: string | null;

  updateState: (patch: Partial<SimState>, immediate?: boolean) => void;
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
  const [isRunning5k, setIsRunning5k] = useState(false);
  const [progPct, setProgPct] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const compTokenRef = useRef(0);
  const stateRef = useRef(state);
  const dbRef = useRef<HistoricalDB>(customDB || builtinDB);
  const stressRef = useRef(stressSet);

  stateRef.current = state;
  const activeDB = customDB || builtinDB;
  dbRef.current = activeDB;
  stressRef.current = stressSet;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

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

  const runFastSimWith = useCallback(
    (s: SimState, db: HistoricalDB, stress: Set<StressKey>) => {
      const hasStress = stress.size > 0;
      const baseRes = executeMonteCarloSync(prepareSimModel(s, db, { N: 1000 }));
      let finalRes: SimResult;
      if (hasStress) {
        const stressedRes = executeMonteCarloSync(
          prepareSimModel(s, db, {
            N: 1000,
            crash: stress.has('crash'),
            inflOverride: stress.has('highInfl') ? 0.045 : null,
            pause: stress.has('pause'),
          }),
        );
        setLastBaseSim(baseRes);
        finalRes = stressedRes;
      } else {
        setLastBaseSim(null);
        finalRes = baseRes;
      }
      setLastSim(finalRes);
      saveStateToStorage(s);
      triggerWhatIf(s, db, finalRes, stress);
    },
    [triggerWhatIf],
  );

  const scheduleSim = useCallback(
    (s: SimState, immediate = false) => {
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      if (immediate) {
        runFastSimWith(s, dbRef.current, stressRef.current);
      } else {
        simTimerRef.current = window.setTimeout(() => {
          runFastSimWith(stateRef.current, dbRef.current, stressRef.current);
        }, 70);
      }
    },
    [runFastSimWith],
  );

  // Initial simulation run on mount
  useEffect(() => {
    runFastSimWith(stateRef.current, dbRef.current, stressRef.current);
    return () => {
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      compTokenRef.current++;
    };
  }, [runFastSimWith]);

  const updateState = useCallback(
    (patch: Partial<SimState>, immediate = false) => {
      setState((prev) => {
        const next = { ...prev, ...patch };
        stateRef.current = next;
        scheduleSim(next, immediate);
        return next;
      });
    },
    [scheduleSim],
  );

  const updateAssetParam = useCallback(
    (key: keyof SimState['assetParams'], field: 'muTotal' | 'sigma', val: number) => {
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
    [scheduleSim],
  );

  const resetAssetParams = useCallback(() => {
    updateState({ assetParams: makeDefaultAssetParams() }, false);
  }, [updateState]);

  const setWeightsGroup = useCallback(
    (group: 'top' | 'us', nextWeights: number[]) => {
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
    [scheduleSim],
  );

  const toggleLock = useCallback((group: 'top' | 'us', idx: number) => {
    setState((prev) => {
      if (group === 'top') {
        const locks = prev.topLocks.slice() as SimState['topLocks'];
        locks[idx] = !locks[idx];
        return { ...prev, topLocks: locks };
      }
      const locks = prev.usLocks.slice() as SimState['usLocks'];
      locks[idx] = !locks[idx];
      return { ...prev, usLocks: locks };
    });
  }, []);

  const toggleUsOpen = useCallback(() => {
    setState((prev) => ({ ...prev, usOpen: !prev.usOpen }));
  }, []);

  const applyTopPreset = useCallback(
    (key: TopPresetKey) => {
      const p = TOP_PRESETS[key];
      updateState({ topWeights: p.w.slice() as SimState['topWeights'], topLocks: p.locks.slice() as SimState['topLocks'] }, false);
    },
    [updateState],
  );

  const applyUsPreset = useCallback(
    (key: UsPresetKey) => {
      const p = US_PRESETS[key];
      updateState({ usWeights: p.w.slice() as SimState['usWeights'], usLocks: [false, false, false, false] }, false);
    },
    [updateState],
  );

  const applyPersona = useCallback(
    (key: PersonaKey) => {
      const p = PERSONAS[key];
      updateState(
        {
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
      );
      showToast('시나리오 프리셋이 적용되었습니다.');
    },
    [updateState, showToast],
  );

  const applyStrategyPreset = useCallback(
    (preset: StrategyPreset, engineOverride?: EngineMode) => {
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
      );
      showToast(`"${preset.name}" 전략이 시뮬레이터에 적용되었습니다.`);
    },
    [updateState, showToast],
  );

  const addEvent = useCallback(
    (tplKey: EventTemplateKey) => {
      setState((prev) => {
        const next = { ...prev, events: [...prev.events, { ...EVENT_TEMPLATES[tplKey] }] };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [scheduleSim],
  );

  const updateEvent = useCallback(
    (idx: number, patch: Partial<LifeEvent>, immediate = false) => {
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
    [scheduleSim],
  );

  const deleteEvent = useCallback(
    (idx: number) => {
      setState((prev) => {
        const events = prev.events.slice();
        events.splice(idx, 1);
        const next = { ...prev, events };
        stateRef.current = next;
        scheduleSim(next, false);
        return next;
      });
    },
    [scheduleSim],
  );

  const toggleStress = useCallback(
    (key: StressKey) => {
      setStressSet((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        stressRef.current = next;
        runFastSimWith(stateRef.current, dbRef.current, next);
        return next;
      });
    },
    [runFastSimWith],
  );

  const clearStress = useCallback(() => {
    const empty = new Set<StressKey>();
    setStressSet(empty);
    stressRef.current = empty;
    runFastSimWith(stateRef.current, dbRef.current, empty);
  }, [runFastSimWith]);

  const pinCurrentStrategy = useCallback(() => {
    if (!lastSim) return;
    const R = lastSim;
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
  }, [lastSim, showToast]);

  const clearPin = useCallback(() => {
    setPinnedSnap(null);
    saveStateToStorage(stateRef.current);
  }, []);

  const runPrecision5000 = useCallback(async () => {
    if (isRunning5k) return;
    setIsRunning5k(true);
    setProgPct(0);
    const s = stateRef.current;
    const db = dbRef.current;
    const stress = stressRef.current;
    const hasStress = stress.size > 0;
    try {
      let finalRes: SimResult;
      if (hasStress) {
        const baseRes = await executeMonteCarloAsync(prepareSimModel(s, db, { N: 5000 }), (f) =>
          setProgPct(Math.round(f * 50)),
        );
        const stressedRes = await executeMonteCarloAsync(
          prepareSimModel(s, db, {
            N: 5000,
            crash: stress.has('crash'),
            inflOverride: stress.has('highInfl') ? 0.045 : null,
            pause: stress.has('pause'),
          }),
          (f) => setProgPct(Math.round(50 + f * 50)),
        );
        setLastBaseSim(baseRes);
        finalRes = stressedRes;
      } else {
        setLastBaseSim(null);
        finalRes = await executeMonteCarloAsync(prepareSimModel(s, db, { N: 5000 }), (f) =>
          setProgPct(Math.round(f * 100)),
        );
      }
      setLastSim(finalRes);
      saveStateToStorage(s);
      triggerWhatIf(s, db, finalRes, stress);
      showToast(`5,000회 정밀 시뮬레이션 완료 (${(finalRes.elapsedMs / 1000).toFixed(2)}초)`);
    } finally {
      setIsRunning5k(false);
    }
  }, [isRunning5k, triggerWhatIf, showToast]);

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
        setState(next);
        stateRef.current = next;
        runFastSimWith(next, dbRef.current, stressRef.current);
        showToast('설정 JSON을 불러왔습니다.');
      } catch (err) {
        showToast(`JSON 오류: ${(err as Error).message}`);
      }
    },
    [runFastSimWith, showToast],
  );

  const resetAll = useCallback(() => {
    const next = makeDefaultState();
    const emptyStress = new Set<StressKey>();
    setState(next);
    stateRef.current = next;
    setStressSet(emptyStress);
    stressRef.current = emptyStress;
    setPinnedSnap(null);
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
    runFastSimWith(next, dbRef.current, emptyStress);
    showToast('기본 설정으로 초기화되었습니다.');
  }, [runFastSimWith, showToast]);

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
        runFastSimWith(nextState, db, stressRef.current);
        showToast(`CSV ${rowCount}개월 로드 완료 (부트스트랩 모드 적용)`);
      } catch (err) {
        showToast(`CSV 오류: ${(err as Error).message}`);
      }
    },
    [builtinDB, runFastSimWith, showToast],
  );

  const revertBuiltinDB = useCallback(() => {
    setCustomDB(null);
    dbRef.current = builtinDB;
    runFastSimWith(stateRef.current, builtinDB, stressRef.current);
    showToast('내장 역사적 데이터셋으로 복귀했습니다.');
  }, [builtinDB, runFastSimWith, showToast]);

  const value = useMemo<SimulatorContextValue>(
    () => ({
      state,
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
      isRunning5k,
      progPct,
      toast,
      updateState,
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
      isRunning5k,
      progPct,
      toast,
      updateState,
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
