export interface StepOption {
  label: string;
  delta: number;
}

interface QuickStepChipsProps {
  steps: readonly StepOption[];
  currentValue: number;
  min?: number;
  max?: number;
  onStep: (nextValue: number) => void;
  compact?: boolean;
}

/**
 * Keyboard-free one-tap ± increment/decrement chips.
 * Placed outside <label> elements so tapping never opens the mobile virtual keyboard.
 */
export function QuickStepChips({
  steps,
  currentValue,
  min = 0,
  max = 999999999,
  onStep,
  compact = false,
}: QuickStepChipsProps) {
  return (
    <div
      className="grid gap-0.5 sm:gap-1 tabular"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((st) => {
        const next = Math.max(min, Math.min(max, currentValue + st.delta));
        const disabled = Math.abs(next - currentValue) < 1e-9;
        const isPos = st.delta > 0;
        return (
          <button
            key={st.label}
            type="button"
            disabled={disabled}
            onClick={() => onStep(next)}
            className={`whitespace-nowrap rounded-md border px-0.5 text-center leading-none tracking-tight font-semibold transition select-none ${
              compact ? 'min-h-[32px] text-[10.5px] sm:text-[11px]' : 'min-h-[26px] text-[10px]'
            } ${
              disabled
                ? 'cursor-not-allowed border-slate-200/60 bg-slate-50/50 text-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-600'
                : isPos
                  ? 'border-blue-200/80 bg-blue-50/60 text-blue-700 hover:bg-blue-100 active:scale-[0.98] dark:border-sky-900/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {st.label}
          </button>
        );
      })}
    </div>
  );
}
