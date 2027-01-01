import { useSimulator } from '../../state/SimulatorContext';
import {
  fmtEventPeriodLabel,
  fmtMan,
  fmtPct,
  fmtYearWithAge,
} from '../../utils/format';

export function EventTimeline() {
  const { lastSim, state, viewMode } = useSimulator();
  if (!lastSim) return null;
  const R = lastSim;
  const M = R.M;
  const T = R.T;
  const endVal = viewMode === 'real' ? R.pct.p50[T] / M.inflF[T] : R.pct.p50[T];

  return (
    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-700 dark:text-slate-200">
          생애 이벤트 &amp; 자금 여력 타임라인
        </span>
        <span className="font-medium">
          {R.pShortfall > 0.005 ? (
            <span className="text-rose-600 dark:text-rose-400">
              ⚠ 전체 시나리오 중 <b>{fmtPct(R.pShortfall, 1)}</b>에서 이벤트 지출 시 일시적 자금 부족 발생
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400">
              ✓ 시나리오의 99.5%+ 구간에서 현금 부족 없이 모든 지출 소화
            </span>
          )}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs tabular">
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800">
          {fmtYearWithAge(0, state.currentAge, true)} <b>{fmtMan(state.initWealth, false)}</b>
        </span>
        {M.activeEvents.map((ae, idx) => {
          const pFail = R.evtShortProbs[idx] || 0;
          const warn = pFail >= 0.05;
          const periodLabel = fmtEventPeriodLabel(ae.ev, M.Y, state.currentAge);
          return (
            <span
              key={`${idx}-${ae.yLabel}`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                warn
                  ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                  : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
              }`}
            >
              <span>{ae.ev.icon || '📌'}</span>
              <b>{periodLabel}</b>
              <span>{ae.ev.name}</span>
              {warn ? (
                <b className="ml-0.5 text-rose-600 dark:text-rose-300">(부족위험 {fmtPct(pFail, 0)})</b>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400">✓</span>
              )}
            </span>
          );
        })}
        <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
          {fmtYearWithAge(M.Y, state.currentAge, true)} 중앙값 {fmtMan(endVal, false)}
        </span>
      </div>
    </div>
  );
}
