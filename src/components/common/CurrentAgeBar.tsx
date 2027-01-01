import { useRef } from 'react';
import { UserCheck } from 'lucide-react';
import { useSimulator } from '../../state/SimulatorContext';
import { DecimalNumberInput } from './DecimalNumberInput';

export function CurrentAgeBar({ compact = false }: { compact?: boolean }) {
  const { state, updateState } = useSimulator();
  const lastAgeRef = useRef<number>(
    typeof state.currentAge === 'number' && state.currentAge > 0 ? state.currentAge : 35,
  );

  const hasAge = typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;
  if (hasAge) lastAgeRef.current = Math.round(state.currentAge!);
  const age = hasAge ? Math.round(state.currentAge!) : lastAgeRef.current;
  const endAge = age + state.years;

  const stepAge = (delta: number) => {
    const next = Math.max(15, Math.min(90, age + delta));
    updateState({ currentAge: next });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => updateState({ currentAge: hasAge ? null : lastAgeRef.current })}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
            hasAge
              ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
              : 'border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          <span>{hasAge ? '나이 표시 ON' : '연차만 표시'}</span>
        </button>

        {hasAge ? (
          <span className="font-semibold text-slate-700 tabular dark:text-slate-200">
            현재 <b className="text-blue-600 dark:text-sky-400">{age}세</b> → 목표{' '}
            <b className="text-emerald-600 dark:text-emerald-400">{endAge}세</b>
            {!compact && <span className="ml-1 text-slate-400">({state.years}년 후)</span>}
          </span>
        ) : (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            켜면 차트·이벤트에 내 나이가 자동 병기됩니다
          </span>
        )}
      </div>

      {hasAge && (
        <div className="flex items-center gap-1 tabular">
          <button
            type="button"
            onClick={() => stepAge(-5)}
            className="min-h-[30px] rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            -5세
          </button>
          <button
            type="button"
            onClick={() => stepAge(-1)}
            className="min-h-[30px] rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            -1
          </button>
          <div className="flex w-16 items-center rounded-md border border-slate-300 bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-900">
            <DecimalNumberInput
              ariaLabel="현재 나이 (세)"
              value={age}
              min={15}
              max={90}
              integer
              onValueChange={(v) => updateState({ currentAge: v })}
              className="w-full bg-transparent text-right text-xs font-bold tabular outline-none"
            />
            <span className="ml-0.5 text-[11px] text-slate-400">세</span>
          </div>
          <button
            type="button"
            onClick={() => stepAge(1)}
            className="min-h-[30px] rounded-md border border-blue-200 bg-blue-50/70 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300"
          >
            +1
          </button>
          <button
            type="button"
            onClick={() => stepAge(5)}
            className="min-h-[30px] rounded-md border border-blue-200 bg-blue-50/70 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300"
          >
            +5세
          </button>
        </div>
      )}
    </div>
  );
}
