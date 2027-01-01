import { Undo2, X } from 'lucide-react';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan } from '../../utils/format';

interface UndoDeltaBarProps {
  mobile?: boolean;
  raisedForDock?: boolean;
}

/**
 * Non-intrusive floating delta + one-tap Undo pill shown after parameter edits.
 * Displays exact before->after KPI impact right in view without forcing scroll or memory recall.
 */
export function UndoDeltaBar({ mobile = false, raisedForDock = false }: UndoDeltaBarProps) {
  const { lastDelta, canUndo, undo, dismissDelta, viewMode } = useSimulator();
  if (!lastDelta || !canUndo) return null;

  const dMed = viewMode === 'real' ? lastDelta.dP50Real : lastDelta.dP50Nom;
  const dProbPct = lastDelta.dPTarget * 100;
  const dReqPct = lastDelta.dReqNom * 100;

  const posClass = mobile
    ? raisedForDock
      ? 'bottom-[138px] left-3 right-3'
      : 'bottom-[72px] left-3 right-3'
    : raisedForDock
      ? 'bottom-[82px] right-5 max-w-md'
      : 'bottom-5 right-5 max-w-md';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed z-40 flex items-center justify-between gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-3.5 py-2 text-xs text-slate-100 shadow-xl backdrop-blur transition-all dark:border-slate-700 dark:bg-slate-900/95 ${posClass}`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 tabular">
        <span className="truncate font-bold text-slate-300">{lastDelta.label}:</span>
        {Math.abs(dMed) >= 5 && (
          <span
            className={`font-extrabold ${
              dMed >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            중앙값 {dMed >= 0 ? '+' : ''}
            {fmtAxisMan(dMed)}
          </span>
        )}
        {Math.abs(dProbPct) >= 0.1 ? (
          <span
            className={`font-extrabold ${
              dProbPct >= 0 ? 'text-sky-400' : 'text-rose-400'
            }`}
          >
            달성 {dProbPct >= 0 ? '+' : ''}
            {dProbPct.toFixed(1)}%p
          </span>
        ) : Math.abs(dReqPct) >= 0.1 ? (
          <span
            className={`font-extrabold ${
              dReqPct <= 0 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            필요수익 {dReqPct >= 0 ? '+' : ''}
            {dReqPct.toFixed(1)}%p
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={undo}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span>되돌리기</span>
        </button>
        <button
          type="button"
          aria-label="변화량 알림 닫기"
          onClick={dismissDelta}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
