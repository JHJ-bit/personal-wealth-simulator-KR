import { useState } from 'react';
import {
  Download,
  Link2,
  Menu,
  Monitor,
  Moon,
  Pin,
  PinOff,
  RotateCcw,
  Sun,
  Target,
  Undo2,
  Upload,
} from 'lucide-react';
import { DistributionChart } from '../../components/charts/DistributionChart';
import { DividendChart } from '../../components/charts/DividendChart';
import { FanChart } from '../../components/charts/FanChart';
import { StackAssetChart } from '../../components/charts/StackAssetChart';
import { HelpDetailContent } from '../../components/common/HelpDetailContent';
import { MetricDetailContent } from '../../components/common/MetricDetailContent';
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
import { StrategyDetailContent } from '../../components/results/StrategyDetailContent';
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
  EngineMode,
  HelpKey,
  MetricId,
  MobileSubTabId,
  MobileTabId,
  PersonaKey,
  StrategyEvalResult,
  StrategyTier,
} from '../../types/simulator';
import { fmtMan } from '../../utils/format';
import { BottomNavBar } from './BottomNavBar';
import { BottomSheet } from './BottomSheet';
import { MiniKpiStrip } from './MiniKpiStrip';

type SheetState =
  | { kind: 'metric'; id: MetricId }
  | { kind: 'help'; key: HelpKey }
  | { kind: 'strategy'; item: StrategyEvalResult; engine: EngineMode }
  | { kind: 'menu' }
  | null;

const TIER_KEYS: StrategyTier[] = ['simple', 'classic', 'focused', 'complex'];

export function MobileShell() {
  const {
    state,
    compareIds,
    toggleCompareStrategy,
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
    isRunning5k,
    progPct,
    copyShareUrl,
    exportJson,
    importJsonFile,
    resetAll,
  } = useSimulator();

  const [tab, setTab] = useState<MobileTabId>('planner');
  const [subTab, setSubTab] = useState<MobileSubTabId>('alloc');
  const [sheet, setSheet] = useState<SheetState>(null);

  const engineShort = lastSim
    ? isRefining
      ? `보정 중 · ${formatEngineLabel(state.engine, lastSim.N, true)}`
      : `${formatEngineLabel(state.engine, lastSim.N, true)} · ${formatPrecisionBadge(lastSim.N)}`
    : '계산 중';

  const precisionBtnLabel = isRunning5k
    ? '계산 중…'
    : lastSim && lastSim.N >= 5000
      ? '10,000회 초정밀'
      : '5,000회 즉시';

  const isReal = viewMode === 'real';
  const T = lastSim?.T ?? 0;
  const inflEnd = lastSim?.M.inflF[T] ?? 1;
  const p50 = lastSim ? lastSim.pct.p50[T] * (isReal ? 1 / inflEnd : 1) : 0;
  const pinMatches = pinnedSnap && lastSim && pinnedSnap.T === T;
  const pinDiffMed = pinMatches ? p50 - (isReal ? pinnedSnap.p50Real[T] : pinnedSnap.p50Nom[T]) : 0;
  const pinDiffP10 = pinMatches && lastSim ? lastSim.pct.p10[T] / inflEnd - pinnedSnap.p10Real : 0;

  const showMiniStrip = tab === 'portfolio' || tab === 'events';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Compact Sticky Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur pt-safe dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex h-[52px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="./icons/icon.svg"
              alt="자산 시뮬레이터"
              className="h-8 w-8 shrink-0 rounded-lg shadow-xs"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold leading-tight tracking-tight">
                자산 시뮬레이터
              </h1>
              <span
                className={`inline-flex items-center gap-1 truncate text-[10px] font-semibold tabular ${
                  isRefining
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-blue-600 dark:text-sky-400'
                }`}
              >
                {isRefining && (
                  <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-amber-500" />
                )}
                <span className="truncate">{engineShort}</span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {canUndo && (
              <button
                type="button"
                onClick={undo}
                aria-label="직전 변경 되돌리기"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
              >
                <Undo2 className="h-4 w-4" />
              </button>
            )}
            {/* Quick Real/Nominal Pill */}
            <button
              type="button"
              onClick={() => setViewMode(isReal ? 'nominal' : 'real')}
              className="min-h-[34px] rounded-full border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-bold text-blue-700 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
            >
              {isReal ? '실질' : '명목'}
            </button>
            <button
              type="button"
              onClick={() => void copyShareUrl()}
              aria-label="공유 링크 복사"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Link2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSheet({ kind: 'menu' })}
              aria-label="더보기 메뉴 열기"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Live Sticky Mini KPI Strip on Edit Tabs */}
      {showMiniStrip && <MiniKpiStrip onJumpSummary={() => setTab('lab')} />}

      {/* Tab Body */}
      <main className="mx-auto max-w-lg space-y-3.5 px-3 py-3 pb-24">
        {tab === 'planner' && (
          <GoalStrategyFinder
            compact
            onAppliedStrategy={() => {
              setTab('lab');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onGoToLab={() => {
              setTab('lab');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onOpenStrategySheet={(item, engine) => setSheet({ kind: 'strategy', item, engine })}
            onOpenEngineHelp={() => setSheet({ kind: 'help', key: 'engine' })}
          />
        )}

        {tab === 'lab' && (
          <>
            {/* Scrollable Persona Chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(Object.entries(PERSONAS) as Array<[PersonaKey, (typeof PERSONAS)[PersonaKey]]>).map(
                ([k, p]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyPersona(k)}
                    className="min-h-[36px] shrink-0 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 active:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {p.label}
                  </button>
                ),
              )}
            </div>

            {/* 16-Strategy Quick Loader */}
            <select
              aria-label="16개 전략 빠른 불러오기"
              value=""
              onChange={(e) => {
                const picked = STRATEGY_PRESETS.find((p) => p.id === e.target.value);
                if (picked) applyStrategyPreset(picked);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">16개 대표 전략 빠른 불러오기…</option>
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

            {/* Compact Strategy Actions */}
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={pinCurrentStrategy}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 font-semibold text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
              >
                <Pin className="h-3.5 w-3.5" />
                <span>기준선 고정</span>
              </button>
              {pinnedSnap && (
                <button
                  type="button"
                  onClick={clearPin}
                  aria-label="기준선 해제"
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <PinOff className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                disabled={isRunning5k}
                onClick={() => void runPrecision()}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 font-semibold text-white disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
              >
                <Target className="h-3.5 w-3.5" />
                <span>{precisionBtnLabel}</span>
              </button>
            </div>

            {isRunning5k && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs dark:border-sky-900 dark:bg-sky-950/60">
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

            {/* 2×2 Compact KPI Hero Grid */}
            <KpiCards compact />

            {pinMatches && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 tabular">
                <b>기준선({pinnedSnap.label}) 대비:</b> 중앙값{' '}
                <b>
                  {pinDiffMed >= 0 ? '+' : ''}
                  {fmtMan(pinDiffMed, false)}
                </b>{' '}
                · 하위 10%{' '}
                <b>
                  {pinDiffP10 >= 0 ? '+' : ''}
                  {fmtMan(pinDiffP10, false)}
                </b>
              </div>
            )}

            {/* Main Fan Chart Card + Inline 1-Thumb Quick Tuner */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold">순자산 몬테카를로 팬 차트</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isReal ? '실질 (현재가치)' : '명목 금액'} · 차트 아래 슬라이더로 즉시 조작
                  </p>
                </div>
              </div>

              <StressTestBar scrollable />
              <FanChart compact />
              <InlineQuickTuner mode="lab" compact />
              <EventTimeline />
            </section>

            {/* Segmented Sub-Tabs for Deep Analytics & What-If */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-semibold dark:bg-slate-800">
                {(
                  [
                    ['alloc', '자산·배당'],
                    ['table', '연도별 표'],
                    ['dist', '확률 분포'],
                    ['whatif', '비교'],
                  ] as Array<[MobileSubTabId, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSubTab(id)}
                    className={`min-h-[34px] rounded-lg transition ${
                      subTab === id
                        ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-sky-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {subTab === 'alloc' && (
                <div className="space-y-4">
                  <StackAssetChart compact />
                  <DividendChart compact />
                </div>
              )}
              {subTab === 'table' && <YearlyQuantileTable />}
              {subTab === 'dist' && <DistributionChart compact />}
              {subTab === 'whatif' && <WhatIfPanels stacked />}
            </section>
          </>
        )}

        {tab === 'portfolio' && (
          <>
            <GoalSavingsForm compact />
            <PortfolioEditor
              compact
              onOpenMetric={(id) => setSheet({ kind: 'metric', id })}
            />
          </>
        )}

        {tab === 'events' && (
          <>
            <LifeEventsEditor compact />
            <AdvancedSettingsPanel
              standaloneCard
              onOpenHelp={(key) => setSheet({ kind: 'help', key })}
            />
          </>
        )}

        {tab === 'data' && <RawDataSheet compact />}
      </main>

      <BottomNavBar
        active={tab}
        onChange={(next) => {
          setTab(next);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />

      {/* Unified Slide-up BottomSheet for Metrics, Help, Strategy Detail, and Utility Menu */}
      <BottomSheet
        open={sheet !== null}
        title={
          sheet?.kind === 'metric'
            ? '자산 지표 상세'
            : sheet?.kind === 'help'
              ? '설정 도움말'
              : sheet?.kind === 'strategy'
                ? '전략 상세 분석'
                : '메뉴 및 도구'
        }
        onClose={() => setSheet(null)}
      >
        {sheet?.kind === 'metric' && <MetricDetailContent metricId={sheet.id} />}
        {sheet?.kind === 'help' && <HelpDetailContent helpKey={sheet.key} />}
        {sheet?.kind === 'strategy' && (
          <StrategyDetailContent
            item={sheet.item}
            engine={sheet.engine}
            isCompared={compareIds.includes(sheet.item.preset.id)}
            onToggleCompare={() => toggleCompareStrategy(sheet.item.preset.id)}
            onApplyStay={() => {
              applyStrategyPreset(sheet.item.preset, sheet.engine);
              setSheet(null);
            }}
            onApply={() => {
              applyStrategyPreset(sheet.item.preset, sheet.engine);
              setSheet(null);
              setTab('lab');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
          />
        )}
        {sheet?.kind === 'menu' && (
          <div className="space-y-2 text-sm">
            <button
              type="button"
              onClick={() => {
                setSheet(null);
                setShellMode('desktop');
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 font-semibold text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
            >
              <Monitor className="h-4 w-4" />
              <span>데스크탑 버전으로 전환</span>
            </button>

            {canUndo && (
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  undo();
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <Undo2 className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <span>직전 설정으로 되돌리기</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                toggleDarkMode();
              }}
              className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <span className="flex items-center gap-3">
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>테마 전환</span>
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {darkMode ? '다크 모드' : '라이트 모드'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSheet(null);
                void runPrecision();
              }}
              disabled={isRunning5k}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 font-medium disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
            >
              <Target className="h-4 w-4 text-blue-600 dark:text-sky-400" />
              <span>
                {lastSim && lastSim.N >= 5000
                  ? '10,000회 초정밀 검증 실행'
                  : '5,000회 즉시 정밀 실행'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSheet(null);
                pinCurrentStrategy();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <Pin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>현재 전략을 비교 기준선으로 고정</span>
            </button>

            {pinnedSnap && (
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  clearPin();
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <PinOff className="h-4 w-4 text-slate-500" />
                <span>비교 기준선 해제</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  exportJson();
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                <span>JSON 저장</span>
              </button>
              <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white font-medium dark:border-slate-700 dark:bg-slate-800">
                <Upload className="h-4 w-4" />
                <span>JSON 열기</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importJsonFile(f);
                    e.target.value = '';
                    setSheet(null);
                  }}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                setSheet(null);
                resetAll();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 font-semibold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <RotateCcw className="h-4 w-4" />
              <span>기본 설정으로 초기화</span>
            </button>
          </div>
        )}
      </BottomSheet>

      <UndoDeltaBar mobile raisedForDock={tab === 'planner' && compareIds.length > 0} />
      <Toast bottomOffset="bottom-20" />
    </div>
  );
}
