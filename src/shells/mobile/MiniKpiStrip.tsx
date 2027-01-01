import { ArrowRight, Undo2 } from 'lucide-react';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtMan, fmtPct } from '../../utils/format';

export function MiniKpiStrip({ onJumpSummary }: { onJumpSummary: () => void }) {
  const { lastSim, viewMode, isRefining, lastDelta, canUndo, undo } = useSimulator();
  if (!lastSim) return null;
  const T = lastSim.T;
  const isReal = viewMode === 'real';
  const scale = isReal ? 1 / lastSim.M.inflF[T] : 1;
  const p50 = lastSim.pct.p50[T] * scale;
  const monthly = Math.max(0, (p50 * 0.04) / 12);

  const dMed = lastDelta ? (isReal ? lastDelta.dP50Real : lastDelta.dP50Nom) : 0;
  const dProbPct = lastDelta ? lastDelta.dPTarget * 100 : 0;

  return (
    <div className="sticky top-[53px] z-20 flex w-full items-center justify-between gap-1.5 border-b border-blue-200/80 bg-blue-50/95 px-3 py-2 backdrop-blur dark:border-sky-900/70 dark:bg-slate-900/95">
      <button
        type="button"
        onClick={onJumpSummary}
        className="grid min-w-0 flex-1 grid-cols-3 gap-1.5 text-left tabular"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">중앙값({isReal ? '실질' : '명목'})</span>
            {Math.abs(dMed) >= 5 && (
              <span
                className={`shrink-0 font-bold ${
                  dMed >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {dMed >= 0 ? '+' : ''}
                {fmtAxisMan(dMed)}
              </span>
            )}
            {isRefining && (
              <span
                className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-blue-600 dark:bg-sky-400"
                title="5,000회 자동 보정 중"
              />
            )}
          </div>
          <div className="truncate text-xs font-extrabold text-blue-700 dark:text-sky-400">
            {fmtMan(p50, false)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">4% 월인출</div>
          <div className="truncate text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
            월 {fmtMan(monthly, false)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">목표달성</span>
            {Math.abs(dProbPct) >= 0.1 && (
              <span
                className={`shrink-0 font-bold ${
                  dProbPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {dProbPct >= 0 ? '+' : ''}
                {dProbPct.toFixed(1)}%p
              </span>
            )}
          </div>
          <div className="truncate text-xs font-extrabold text-slate-900 dark:text-slate-100">
            {fmtPct(lastSim.pTarget, 1)}
          </div>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        {canUndo && (
          <button
            type="button"
            onClick={undo}
            aria-label="직전 변경 되돌리기"
            title="되돌리기"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onJumpSummary}
          className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-1 text-[10px] font-bold text-blue-700 shadow-xs dark:bg-sky-950 dark:text-sky-300"
        >
          결과
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
