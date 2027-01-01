import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { TOP_GROUPS } from '../../data/assets';
import { analyzeExpectedReturnPlaybook } from '../../engine/goalSolver';
import { useSimulator } from '../../state/SimulatorContext';
import type {
  EngineMode,
  ExpectedReturnReality,
  StrategyEvalResult,
} from '../../types/simulator';
import { fmtMan, fmtPct } from '../../utils/format';
import { DecimalNumberInput } from '../common/DecimalNumberInput';

const QUICK_BENCHMARKS = [
  { label: '예금·안전 3.5%', val: 0.035 },
  { label: '균형 6.5%', val: 0.065 },
  { label: 'S&P500급 8.5%', val: 0.085 },
  { label: '성장주 11%', val: 0.11 },
  { label: '초공격 14%', val: 0.14 },
];

const REALITY_META: Record<
  ExpectedReturnReality,
  { label: string; cls: string; note: string }
> = {
  conservative: {
    label: '안정권',
    cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    note: '예금·단기채 중심의 낮은 변동성으로 접근 가능한 구간',
  },
  realistic: {
    label: '현실적 장기투자',
    cls: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    note: '글로벌 분산·주식 비중 확대로 장기 기대 가능한 현실 구간',
  },
  aggressive: {
    label: '고변동 공격투자',
    cls: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    note: '성장·섹터 집중과 큰 폭의 낙폭(MDD)을 견뎌야 하는 구간',
  },
  overoptimistic: {
    label: '현실 괴리 주의',
    cls: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    note: '일반 ETF 장기 분산만으로는 달성 가능성이 낮은 초고수익 가정',
  },
};

const PROB_TEXT_COLOR = (p: number | null) => {
  if (p === null) return 'text-slate-400';
  if (p >= 0.7) return 'text-emerald-600 dark:text-emerald-400';
  if (p >= 0.5) return 'text-blue-600 dark:text-sky-400';
  if (p >= 0.3) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
};

interface ExpectedReturnGuideProps {
  compact?: boolean;
  includeEvents: boolean;
  evals: readonly StrategyEvalResult[];
  reqNominalCagr: number;
  finderEngine: EngineMode;
  onSelectStrategy: (item: StrategyEvalResult) => void;
  onApplyStrategy: (item: StrategyEvalResult) => void;
  onJumpAllStrategies: () => void;
}

export function ExpectedReturnGuide({
  compact = false,
  includeEvents,
  evals,
  reqNominalCagr,
  finderEngine,
  onSelectStrategy,
  onApplyStrategy,
  onJumpAllStrategies,
}: ExpectedReturnGuideProps) {
  const {
    state,
    userExpectedReturn,
    setUserExpectedReturn,
    compareIds,
    toggleCompareStrategy,
    updateState,
    showToast,
  } = useSimulator();

  const guide = useMemo(
    () => analyzeExpectedReturnPlaybook(state, userExpectedReturn, includeEvents, evals),
    [state, userExpectedReturn, includeEvents, evals],
  );

  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;

  const reality = REALITY_META[guide.realityTier];
  const progressPct = Math.max(0, Math.min(100, guide.achievementRatio * 100));
  const clampedReqForBtn = Math.max(0, Math.min(0.25, reqNominalCagr));
  const engineShort =
    finderEngine === 'fat_tail'
      ? '실증상관·t'
      : finderEngine === 'bootstrap'
        ? '역사 데이터'
        : '정규분포';

  return (
    <section
      id="planner-step-2"
      className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white dark:bg-sky-500 dark:text-slate-950">
              STEP 2
            </span>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              막연히 기대하는 연 수익률을 넣어보면?
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            생각해 둔 기대 수익률을 입력하면 목표 대비 과부족을 진단하고, 저축·기간·목표 조정 처방전과 현실 매칭 전략을 제시합니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUserExpectedReturn(clampedReqForBtn);
            showToast(`기대 수익률을 필요 수익률(${fmtPct(clampedReqForBtn, 1)})에 맞췄습니다.`);
          }}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
        >
          <TrendingUp className="h-3.5 w-3.5" />
          <span className="tabular">필요 수익률({fmtPct(clampedReqForBtn, 1)})로 맞추기</span>
        </button>
      </div>

      {/* Expected Return Input Bar */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              내가 기대하는 연 수익률 (명목)
            </span>
            <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-blue-600 tabular dark:text-sky-400">
              {(userExpectedReturn * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] font-medium text-slate-500 tabular dark:text-slate-400">
              실질 {fmtPct(guide.expectedRealReturn, 1)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400">직접 입력</span>
            <div className="flex w-24 items-center rounded-lg border border-slate-300 bg-white px-2 py-1.5 focus-within:border-blue-500 dark:border-slate-600 dark:bg-slate-900">
              <DecimalNumberInput
                id={compact ? 'm-inExpRet' : 'inExpRet'}
                ariaLabel="기대 연 수익률 (%)"
                value={+(userExpectedReturn * 100).toFixed(1)}
                min={0}
                max={25}
                decimals={1}
                onValueChange={(v) => setUserExpectedReturn(v / 100)}
                className="w-full bg-transparent text-right font-bold tabular outline-none"
              />
              <span className="ml-1 text-slate-400">%</span>
            </div>
          </div>
        </div>

        <input
          type="range"
          min={1}
          max={20}
          step={0.5}
          aria-label="기대 연 수익률 슬라이더"
          value={Math.max(1, Math.min(20, +(userExpectedReturn * 100).toFixed(1)))}
          onChange={(e) => setUserExpectedReturn((parseFloat(e.target.value) || 8) / 100)}
          className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-8' : ''}`}
        />

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_BENCHMARKS.map((b) => {
            const active = Math.abs(userExpectedReturn - b.val) < 0.001;
            return (
              <button
                key={b.label}
                type="button"
                onClick={() => setUserExpectedReturn(b.val)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition tabular ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-Column Action Area */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Outcome Summary & 3 Actionable Prescriptions */}
        <div className="min-w-0 space-y-3 lg:col-span-6">
          {/* Outcome Summary */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                현재 저축·기간 + 연 {(userExpectedReturn * 100).toFixed(1)}% 가정 시
              </span>
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${reality.cls}`}>
                {reality.label}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2 tabular">
              <div>
                <div className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                  {fmtMan(guide.projectedReal)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  실질(현재가치) · 명목 {fmtMan(guide.projectedNom, false)}
                </div>
              </div>
              <div
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  guide.meetsTarget
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {guide.meetsTarget ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {guide.meetsTarget
                    ? `목표 대비 +${fmtMan(Math.max(0, guide.gapReal), false)} 초과`
                    : `목표까지 ${fmtMan(Math.abs(guide.gapReal), false)} 부족`}
                </span>
              </div>
            </div>

            {/* Progress Bar vs target */}
            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-2 transition-all ${
                    guide.meetsTarget ? 'bg-emerald-500' : 'bg-blue-600 dark:bg-sky-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 tabular dark:text-slate-400">
                <span>달성률 {Math.round(guide.achievementRatio * 100)}%</span>
                <span>목표 {fmtMan(state.targetReal, false)}</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{reality.note}</p>
          </div>

          {/* 3 Actionable Prescriptions */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
              어떻게 해야 하나요? 3가지 역산 처방전
            </h3>

            {/* 1. Monthly Savings Adjustment */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ① 월 저축액 조정
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 tabular">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    월 {fmtMan(guide.reqMonthlySave, false)}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      guide.deltaMonthlySave > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : guide.deltaMonthlySave < 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {guide.deltaMonthlySave === 0
                      ? '(유지)'
                      : `(${guide.deltaMonthlySave > 0 ? '+' : ''}${fmtMan(guide.deltaMonthlySave, false)})`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateState({ monthlySave: guide.reqMonthlySave }, true);
                  showToast(`월 저축액을 ${fmtMan(guide.reqMonthlySave, false)}으로 적용했습니다.`);
                }}
                className="min-h-[36px] shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
              >
                적용
              </button>
            </div>

            {/* 2. Horizon Adjustment */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ② 투자 기간 조정
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 tabular">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {guide.reqYears !== null
                      ? `${guide.reqYears.toFixed(1)}년${
                          hasAge
                            ? ` (약 ${Math.round(state.currentAge! + guide.reqYears)}세)`
                            : ''
                        }`
                      : '50년 초과'}
                  </span>
                  {guide.deltaYears !== null && (
                    <span
                      className={`text-[11px] font-semibold ${
                        guide.deltaYears > 0.05
                          ? 'text-rose-600 dark:text-rose-400'
                          : guide.deltaYears < -0.05
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {Math.abs(guide.deltaYears) < 0.05
                        ? '(유지)'
                        : `(${guide.deltaYears > 0 ? '+' : ''}${guide.deltaYears.toFixed(1)}년)`}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={guide.applyYears === null}
                onClick={() => {
                  if (guide.applyYears === null) return;
                  updateState({ years: guide.applyYears }, true);
                  showToast(`투자 기간을 ${guide.applyYears}년으로 적용했습니다.`);
                }}
                className="min-h-[36px] shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
              >
                적용
              </button>
            </div>

            {/* 3. Realistic Target */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ③ 목표 금액 현실화 (현재 저축·기간 유지 시 예상치)
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 tabular">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    {fmtMan(guide.realisticTargetReal)}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    현재가치 기준
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateState({ targetReal: guide.realisticTargetReal }, true);
                  showToast(`목표 순자산을 ${fmtMan(guide.realisticTargetReal, false)}으로 조정했습니다.`);
                }}
                className="min-h-[36px] shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                목표 조정
              </button>
            </div>
          </div>
        </div>

        {/* Right: Matching Strategies */}
        <div className="min-w-0 flex flex-col justify-between space-y-3 lg:col-span-6">
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
              연 {(userExpectedReturn * 100).toFixed(1)}%를 실제로 내려면 어떤 전략이 필요한가요?
            </h3>

            {guide.noStrategyReachesReturn ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs leading-relaxed text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/35 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  분산 ETF 전략의 장기 기대수익 상한은 약{' '}
                  <b className="tabular">{fmtPct(guide.maxPresetExpectedMu, 1)}</b> 수준입니다.
                  저축액·기간 처방과 함께 아래의 최상위 기대수익 전략을 검토해 보세요.
                </div>
              </div>
            ) : guide.matchedStrategies.length > 0 ? (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 px-3 py-2.5 text-xs text-blue-900 tabular dark:border-sky-900/70 dark:bg-sky-950/30 dark:text-sky-200">
                이 수익률을 노리는 유사 전략의 예상 변동성은{' '}
                <b>
                  σ {fmtPct(guide.matchedSigmaMin, 0)}~{fmtPct(guide.matchedSigmaMax, 0)}
                </b>
                이며, 과거 최악 하락장에서는 최대{' '}
                <b className="text-rose-600 dark:text-rose-400">
                  {fmtPct(guide.matchedWorstMdd, 0)}
                </b>{' '}
                낙폭을 견뎌야 했습니다. ({engineShort} 평가)
              </div>
            ) : null}

            {/* Top 3 Matched Strategy Mini-Cards */}
            <div className="space-y-2">
              {guide.matchedStrategies.map((item) => {
                const p = item.preset;
                const isCompared = compareIds.includes(p.id);
                const probText =
                  item.mcReady && item.pTarget !== null ? `${(item.pTarget * 100).toFixed(1)}%` : '…';
                return (
                  <div
                    key={p.id}
                    className={`space-y-2 rounded-xl border p-3 transition ${
                      isCompared
                        ? 'border-emerald-300 bg-emerald-50/20 dark:border-emerald-800 dark:bg-emerald-950/15'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {p.tierLabel}
                          </span>
                          <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {p.name}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular">
                        <span className="block text-[10px] text-slate-400">달성 확률</span>
                        <span className={`text-sm font-extrabold ${PROB_TEXT_COLOR(item.pTarget)}`}>
                          {probText}
                        </span>
                      </div>
                    </div>

                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      {TOP_GROUPS.map((g, i) => (
                        <div
                          key={g.id}
                          style={{ width: `${p.topWeights[i]}%`, backgroundColor: g.color }}
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular">
                      <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                        <span>
                          μ <b className="text-blue-600 dark:text-sky-400">{fmtPct(item.expectedMu, 1)}</b>
                        </span>
                        <span>
                          σ <b>{fmtPct(item.expectedSigma, 1)}</b>
                        </span>
                        <span>
                          MDD <b className="text-rose-600 dark:text-rose-400">{fmtPct(item.histMdd, 0)}</b>
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleCompareStrategy(p.id)}
                          className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                            isCompared
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {isCompared ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                          <span>비교</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectStrategy(item)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          상세
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyStrategy(item)}
                          className="inline-flex items-center gap-0.5 rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                        >
                          <span>실험실</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onJumpAllStrategies}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Compass className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            <span>16개 전체 전략 프런티어·비교표 보기</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
