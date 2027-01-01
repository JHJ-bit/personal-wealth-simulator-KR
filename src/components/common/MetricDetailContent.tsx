import { getSingleAssetMetrics, getUsCompositeMetrics } from '../../engine/metrics';
import { useSimulator } from '../../state/SimulatorContext';
import type { MetricId } from '../../types/simulator';
import { fmtPct } from '../../utils/format';

export function MetricDetailContent({ metricId }: { metricId: MetricId }) {
  const { state, activeDB, builtinStats } = useSimulator();
  const m =
    metricId === 'GROUP_US'
      ? getUsCompositeMetrics(state, activeDB, builtinStats)
      : getSingleAssetMetrics(metricId, state, activeDB, builtinStats);

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
        <span className="font-bold text-slate-900 dark:text-slate-100">{m.title}</span>
        <span className="shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-sky-950/70 dark:text-sky-300">
          지표 요약
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 tabular">
        <span className="text-slate-500 dark:text-slate-400">기대 연 총수익(μ)</span>
        <span className="text-right font-bold text-blue-600 dark:text-sky-400">
          {fmtPct(m.muTotal, 1, true)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">└ 자본수익 / 배당</span>
        <span className="text-right font-medium text-slate-800 dark:text-slate-200">
          {fmtPct(m.cap, 1, true)} / {fmtPct(m.div, 1)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">연 변동성(σ)</span>
        <span className="text-right font-semibold text-slate-800 dark:text-slate-200">
          {fmtPct(m.sigma, 1)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">역사 연복리(CAGR)</span>
        <span className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
          {fmtPct(m.cagr, 1, true)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">역사 최대낙폭(MDD)</span>
        <span className="text-right font-semibold text-rose-600 dark:text-rose-400">
          {fmtPct(m.mdd, 1)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">최악의 1개월 / 연도</span>
        <span className="text-right font-medium text-rose-600 dark:text-rose-400">
          {fmtPct(m.worstM, 1)} / {fmtPct(m.worstY, 1)}
        </span>
        <span className="text-slate-500 dark:text-slate-400">월간 상승 승률</span>
        <span className="text-right font-medium text-slate-800 dark:text-slate-200">
          {fmtPct(m.winRate, 0)}
        </span>
      </div>
      <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
        <b>수치 설정 근거:</b> {m.rationale}
      </div>
      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{m.role}</p>
    </div>
  );
}
