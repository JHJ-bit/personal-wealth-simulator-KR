import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Link2,
  Moon,
  Pin,
  PinOff,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Target,
  Undo2,
  Upload,
} from 'lucide-react';
import { DistributionChart } from '../../components/charts/DistributionChart';
import { DividendChart } from '../../components/charts/DividendChart';
import { FanChart } from '../../components/charts/FanChart';
import { StackAssetChart } from '../../components/charts/StackAssetChart';
import { Toast } from '../../components/common/Toast';
import { UndoDeltaBar } from '../../components/common/UndoDeltaBar';
import { AdvancedSettingsPanel } from '../../components/controls/AdvancedSettingsPanel';
import { GoalSavingsForm } from '../../components/controls/GoalSavingsForm';
import { InlineQuickTuner } from '../../components/controls/InlineQuickTuner';
import { LifeEventsEditor } from '../../components/controls/LifeEventsEditor';
import { PortfolioEditor } from '../../components/controls/PortfolioEditor';
import { EventTimeline } from '../../components/results/EventTimeline';
import { GoalStrategyFinder } from '../../components/results/GoalStrategyFinder';
import { KpiCards } from '../../components/results/KpiCards';
import { RawDataSheet } from '../../components/results/RawDataSheet';
import { StressTestBar } from '../../components/results/StressTestBar';
import { WhatIfPanels } from '../../components/results/WhatIfPanels';
import { YearlyQuantileTable } from '../../components/results/YearlyQuantileTable';
import { PERSONAS } from '../../data/presets';
import { STRATEGY_PRESETS, STRATEGY_TIER_META } from '../../data/strategies';
import {
  formatEngineLabel,
  formatPrecisionBadge,
  useSimulator,
} from '../../state/SimulatorContext';
import type {
  HelpKey,
  MetricId,
  PersonaKey,
  SheetId,
  StrategyTier,
  SubTabId,
} from '../../types/simulator';
import { fmtMan } from '../../utils/format';
import { FloatingPopover, type FloatingOverlay } from './FloatingPopover';

const TIER_KEYS: StrategyTier[] = ['simple', 'classic', 'focused', 'complex'];
type LeftSectionFilter = 'all' | 'goal' | 'portfolio' | 'events';

export function DesktopShell() {
  const {
    state,
    compareIds,
    canUndo,
    undo,
    lastSim,
    viewMode,
    setViewMode,
    darkMode,
    toggleDarkMode,
    setShellMode,
    pinnedSnap,
    pinCurrentStrategy,
    clearPin,
    applyPersona,
    applyStrategyPreset,
    runPrecision,
    isRefining,
    refinePct,
    isRunning5k,
    progPct,
    copyShareUrl,
    exportJson,
    importJsonFile,
    resetAll,
  } = useSimulator();

  const [sheet, setSheet] = useState<SheetId>('planner');
  const [subTab, setSubTab] = useState<SubTabId>('alloc');
  const [leftSection, setLeftSection] = useState<LeftSectionFilter>('all');
  const [showLabTuner, setShowLabTuner] = useState<boolean>(true);
  const [overlay, setOverlay] = useState<FloatingOverlay | null>(null);
  const pinnedRef = useRef<HTMLElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const cancelHide = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    if (pinnedRef.current) return;
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => setOverlay(null), 120);
  }, [cancelHide]);

  const handleOpenMetric = useCallback(
    (id: MetricId, anchor: HTMLElement | null) => {
      if (!anchor) return;
      cancelHide();
      if (pinnedRef.current === anchor) {
        pinnedRef.current = null;
        setOverlay(null);
      } else {
        pinnedRef.current = anchor;
        setOverlay({ kind: 'metric', id, anchor });
      }
    },
    [cancelHide],
  );

  const handleHoverMetric = useCallback(
    (id: MetricId, anchor: HTMLElement) => {
      cancelHide();
      setOverlay({ kind: 'metric', id, anchor });
    },
    [cancelHide],
  );

  const handleOpenHelp = useCallback(
    (key: HelpKey, anchor: HTMLElement | null) => {
      if (!anchor) return;
      cancelHide();
      if (pinnedRef.current === anchor) {
        pinnedRef.current = null;
        setOverlay(null);
      } else {
        pinnedRef.current = anchor;
        setOverlay({ kind: 'help', key, anchor });
      }
    },
    [cancelHide],
  );

  const handleHoverHelp = useCallback(
    (key: HelpKey, anchor: HTMLElement) => {
      cancelHide();
      setOverlay({ kind: 'help', key, anchor });
    },
    [cancelHide],
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target?.closest('[data-metric-btn]') &&
        !target?.closest('[data-help-key]') &&
        !target?.closest('[data-floating-card]')
      ) {
        pinnedRef.current = null;
        setOverlay(null);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('click', onDocClick);
      cancelHide();
    };
  }, [cancelHide]);

  const engineLabel = lastSim
    ? isRefining
      ? `1,000→5,000회 보정 중 (${refinePct}%)`
      : `${formatEngineLabel(state.engine, lastSim.N, false)} · ${formatPrecisionBadge(lastSim.N)}`
    : '계산 중…';

  const precisionBtnLabel = isRunning5k
    ? '초정밀 계산 중…'
    : lastSim && lastSim.N >= 5000
      ? '10,000회 초정밀'
      : '5,000회 즉시 실행';

  const isReal = viewMode === 'real';
  const T = lastSim?.T ?? 0;
  const inflEnd = lastSim?.M.inflF[T] ?? 1;
  const p50 = lastSim ? lastSim.pct.p50[T] * (isReal ? 1 / inflEnd : 1) : 0;
  const pinMatches = pinnedSnap && lastSim && pinnedSnap.T === T;
  const pinDiffMed = pinMatches ? p50 - (isReal ? pinnedSnap.p50Real[T] : pinnedSnap.p50Nom[T]) : 0;
  const pinDiffP10 = pinMatches && lastSim ? lastSim.pct.p10[T] / inflEnd - pinnedSnap.p10Real : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="./icons/icon.svg"
              alt="Personal Wealth Simulation"
              className="h-9 w-9 shrink-0 rounded-xl shadow-sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight">Personal Wealth Simulation</h1>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular ${
                    isRefining
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-blue-50 text-blue-700 dark:bg-sky-950 dark:text-sky-300'
                  }`}
                >
                  {isRefining && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                  )}
                  <span>{engineLabel}</span>
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 dark:text-slate-400 md:block">
                ① 목표·기대수익 진단 → ② 전략 실험실 · 스트레스 테스트 → ③ 역사 데이터
              </p>
            </div>
          </div>

          {/* Main Sheet Switcher */}
          <nav
            className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
            role="tablist"
            aria-label="메인 시트 전환"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sheet === 'planner'}
              onClick={() => setSheet('planner')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                sheet === 'planner'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-sky-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              ① 목표·기대수익 진단
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sheet === 'lab'}
              onClick={() => setSheet('lab')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                sheet === 'lab'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-sky-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              ② 전략 실험실
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sheet === 'data'}
              onClick={() => setSheet('data')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                sheet === 'data'
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-sky-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              ③ 역사 데이터
            </button>
          </nav>

          {/* Utility Actions */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="직전 변경 되돌리기 (Ctrl+Z)"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>되돌리기</span>
            </button>
            <button
              type="button"
              onClick={() => setShellMode('mobile')}
              title="모바일 전용 화면으로 전환"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>모바일 뷰</span>
            </button>
            <button
              type="button"
              onClick={() => void copyShareUrl()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>링크 공유</span>
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>저장</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
              <Upload className="h-3.5 w-3.5" />
              <span>불러오기</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importJsonFile(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>초기화</span>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="다크 / 라이트 테마 전환"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 p-4 sm:p-5">
        {sheet === 'planner' ? (
          <GoalStrategyFinder
            onAppliedStrategy={() => {
              setSheet('lab');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onGoToLab={() => {
              setSheet('lab');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onOpenEngineHelp={(el) => handleOpenHelp('engine', el)}
          />
        ) : sheet === 'lab' ? (
          <>
            {/* Top Strategy Lab Toolbar: Personas + 16-Strategy Quick Loader + Pin + Precision */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 font-bold text-slate-700 dark:text-slate-200">빠른 시나리오:</span>
                {(Object.entries(PERSONAS) as Array<[PersonaKey, (typeof PERSONAS)[PersonaKey]]>).map(
                  ([k, p]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => applyPersona(k)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {p.label}
                    </button>
                  ),
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="16개 전략 빠른 불러오기"
                  value=""
                  onChange={(e) => {
                    const picked = STRATEGY_PRESETS.find((p) => p.id === e.target.value);
                    if (picked) applyStrategyPreset(picked);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">16개 전략 불러오기…</option>
                  {TIER_KEYS.map((tier) => (
                    <optgroup key={tier} label={STRATEGY_TIER_META[tier].label}>
                      {STRATEGY_PRESETS.filter((p) => p.tier === tier).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={pinCurrentStrategy}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1 font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                >
                  <Pin className="h-3.5 w-3.5" />
                  <span>비교 기준선 고정</span>
                </button>
                {pinnedSnap && (
                  <button
                    type="button"
                    onClick={clearPin}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <PinOff className="h-3.5 w-3.5" />
                    <span>해제</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isRunning5k}
                  title="숫자를 변경하면 5,000회(±1.4%p)까지 자동 보정됩니다. 클릭하면 10,000회(±1.0%p) 초정밀 검증을 실행합니다."
                  onClick={() => void runPrecision()}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  <Target className="h-3.5 w-3.5" />
                  <span>{precisionBtnLabel}</span>
                </button>
              </div>
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-12">
              {/* LEFT PANEL — Sticky independent scroll + quick section filter so right chart stays in view */}
              <aside className="min-w-0 space-y-3.5 lg:sticky lg:top-[68px] lg:col-span-5 lg:max-h-[calc(100vh-84px)] lg:overflow-y-auto lg:pr-1 xl:col-span-4">
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold dark:border-slate-800 dark:bg-slate-900">
                  {(
                    [
                      ['all', '전체'],
                      ['goal', '① 목표'],
                      ['portfolio', '② 비중'],
                      ['events', '③ 이벤트'],
                    ] as Array<[LeftSectionFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLeftSection(id)}
                      className={`rounded-lg py-1.5 transition ${
                        leftSection === id
                          ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {(leftSection === 'all' || leftSection === 'goal') && <GoalSavingsForm />}

                {(leftSection === 'all' || leftSection === 'portfolio') && (
                  <PortfolioEditor
                    onOpenMetric={handleOpenMetric}
                    onHoverMetric={handleHoverMetric}
                    onLeaveMetric={scheduleHide}
                    advancedSlot={
                      <AdvancedSettingsPanel
                        onOpenHelp={handleOpenHelp}
                        onHoverHelp={handleHoverHelp}
                        onLeaveHelp={scheduleHide}
                      />
                    }
                  />
                )}

                {leftSection === 'events' && (
                  <AdvancedSettingsPanel
                    standaloneCard
                    onOpenHelp={handleOpenHelp}
                    onHoverHelp={handleHoverHelp}
                    onLeaveHelp={scheduleHide}
                  />
                )}

                {(leftSection === 'all' || leftSection === 'events') && <LifeEventsEditor />}
              </aside>

              {/* RIGHT PANEL */}
              <section className="min-w-0 space-y-4 lg:col-span-7 xl:col-span-8">
                {isRunning5k && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs dark:border-sky-900 dark:bg-sky-950/60">
                    <div className="flex items-center justify-between font-semibold text-blue-700 dark:text-sky-300">
                      <span>초정밀 시뮬레이션 계산 중…</span>
                      <span className="tabular">{progPct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-sky-900">
                      <div
                        className="h-1.5 bg-blue-600 transition-all dark:bg-sky-400"
                        style={{ width: `${progPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <KpiCards />

                {pinMatches && (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 tabular">
                    <b>비교 기준선({pinnedSnap.label}) 대비:</b> 최종 순자산 중앙값{' '}
                    <b>
                      {pinDiffMed >= 0 ? '+' : ''}
                      {fmtMan(pinDiffMed)}
                    </b>{' '}
                    · 하위 10% 방어선(현재가치){' '}
                    <b>
                      {pinDiffP10 >= 0 ? '+' : ''}
                      {fmtMan(pinDiffP10)}
                    </b>
                  </div>
                )}

                {/* Main Fan Chart Card + Inline Quick Tuner */}
                <div className="min-w-0 space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold">순자산 몬테카를로 팬 차트</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        10–90% 및 25–75% 확률 밴드 · 실선: 중앙값(50%) · 주황 점선: 대한민국 가구 평균 순자산(4.98억)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowLabTuner((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                          showLabTuner
                            ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>인라인 튜너</span>
                        {showLabTuner ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </button>

                      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setViewMode('real')}
                          className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                            viewMode === 'real'
                              ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          실질 (현재가치)
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('nominal')}
                          className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                            viewMode === 'nominal'
                              ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          명목 금액
                        </button>
                      </div>
                    </div>
                  </div>

                  <StressTestBar />
                  <FanChart />
                  {showLabTuner && <InlineQuickTuner mode="lab" />}
                  <EventTimeline />
                </div>

                {/* Secondary Analysis Sub-Tabs */}
                <div className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div className="flex max-w-full gap-1.5 overflow-x-auto no-scrollbar">
                      {(
                        [
                          ['alloc', '자산군별 축적 추이 (중앙값)'],
                          ['table', '연도별 분위수 상세표'],
                          ['dist', '최종 순자산 확률 분포'],
                        ] as Array<[SubTabId, string]>
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSubTab(id)}
                          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            subTab === id
                              ? 'bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950'
                              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {lastSim && (
                      <span className="text-xs text-slate-400 tabular">
                        {lastSim.N.toLocaleString()}회 ({formatPrecisionBadge(lastSim.N)}) × {lastSim.T}개월 · 물가{' '}
                        {(lastSim.M.inf * 100).toFixed(1)}% ·{' '}
                        {lastSim.M.divReinvest ? '배당재투자' : '배당미재투자'}(
                        {lastSim.M.divTax ? '세후15.4%' : '세전'}) · {lastSim.elapsedMs.toFixed(0)}ms
                      </span>
                    )}
                  </div>

                  {subTab === 'alloc' && (
                    <div className="space-y-4">
                      <StackAssetChart />
                      <DividendChart />
                    </div>
                  )}
                  {subTab === 'table' && <YearlyQuantileTable />}
                  {subTab === 'dist' && <DistributionChart />}
                </div>

                <WhatIfPanels />
              </section>
            </div>
          </>
        ) : (
          <RawDataSheet />
        )}
      </main>

      <FloatingPopover
        overlay={overlay}
        onMouseEnter={cancelHide}
        onMouseLeave={scheduleHide}
      />
      <UndoDeltaBar raisedForDock={sheet === 'planner' && compareIds.length > 0} />
      <Toast />
    </div>
  );
}
