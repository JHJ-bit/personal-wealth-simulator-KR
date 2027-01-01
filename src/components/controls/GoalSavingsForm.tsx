import { useSimulator } from '../../state/SimulatorContext';
import { fmtMan, fmtYearWithAge } from '../../utils/format';
import { CommaNumberInput } from '../common/CommaNumberInput';
import { CurrentAgeBar } from '../common/CurrentAgeBar';
import { DecimalNumberInput } from '../common/DecimalNumberInput';
import { QuickStepChips, type StepOption } from '../common/QuickStepChips';

const YEAR_STEPS: readonly StepOption[] = [
  { label: '-5년', delta: -5 },
  { label: '-1년', delta: -1 },
  { label: '+1년', delta: 1 },
  { label: '+5년', delta: 5 },
];

const INIT_STEPS: readonly StepOption[] = [
  { label: '-5천', delta: -5000 },
  { label: '-1천', delta: -1000 },
  { label: '+1천', delta: 1000 },
  { label: '+5천', delta: 5000 },
];

const SAVE_STEPS: readonly StepOption[] = [
  { label: '-50만', delta: -50 },
  { label: '-10만', delta: -10 },
  { label: '+10만', delta: 10 },
  { label: '+50만', delta: 50 },
];

const TARGET_STEPS: readonly StepOption[] = [
  { label: '-5억', delta: -50000 },
  { label: '-1억', delta: -10000 },
  { label: '+1억', delta: 10000 },
  { label: '+5억', delta: 50000 },
];

export function GoalSavingsForm({ compact = false }: { compact?: boolean }) {
  const { state, updateState } = useSimulator();
  const lastMonthSave = state.monthlySave * Math.pow(1 + state.saveGrowth, Math.max(0, state.years - 1));
  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">① 나의 목표 &amp; 저축 계획</h2>
        <span className="text-[11px] text-slate-400">자동 5,000회 보정</span>
      </div>

      <CurrentAgeBar compact={compact} />

      {/* Horizon Slider + Steppers */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-300">
            투자 기간
            {hasAge && (
              <span className="ml-1.5 font-bold text-blue-600 tabular dark:text-sky-400">
                ({Math.round(state.currentAge!)}세 → {Math.round(state.currentAge!) + state.years}세)
              </span>
            )}
          </span>
          <div className="flex items-center gap-1">
            <DecimalNumberInput
              id={compact ? 'm-inYearsNum' : 'inYearsNum'}
              ariaLabel="투자 기간 (년)"
              value={state.years}
              min={3}
              max={50}
              integer
              onValueChange={(v) => updateState({ years: v })}
              className="w-16 rounded-md border border-slate-300 bg-slate-50 px-1.5 py-1 text-right text-xs font-bold tabular dark:border-slate-700 dark:bg-slate-800"
            />
            <span className="text-xs font-semibold">년</span>
          </div>
        </div>
        <input
          id={compact ? 'm-inYearsRange' : 'inYearsRange'}
          type="range"
          min={3}
          max={50}
          step={1}
          value={state.years}
          onChange={(e) => updateState({ years: parseInt(e.target.value, 10) || 20 })}
          className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-8' : ''}`}
        />
        <QuickStepChips
          steps={YEAR_STEPS}
          currentValue={state.years}
          min={3}
          max={50}
          compact={compact}
          onStep={(v) => updateState({ years: v })}
        />
      </div>

      <div className={`grid gap-3 text-xs ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'}`}>
        {/* Initial Wealth */}
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">현재 보유자산</span>
            <div className={`flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 ${compact ? 'py-2.5' : 'py-1.5'} focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:border-slate-700 dark:bg-slate-800`}>
              <CommaNumberInput
                id={compact ? 'm-inInit' : 'inInit'}
                value={state.initWealth}
                onValueChange={(v) => updateState({ initWealth: v })}
                className="w-full bg-transparent text-right font-bold tabular outline-none"
              />
              <span className="ml-1.5 shrink-0 text-slate-500 dark:text-slate-400">만원</span>
            </div>
            <span className="block text-[11px] font-medium text-blue-600 dark:text-sky-400 tabular">
              {fmtMan(state.initWealth)}
            </span>
          </label>
          <QuickStepChips
            steps={INIT_STEPS}
            currentValue={state.initWealth}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ initWealth: v })}
          />
        </div>

        {/* Monthly Savings */}
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">월 저축액</span>
            <div className={`flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 ${compact ? 'py-2.5' : 'py-1.5'} focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:border-slate-700 dark:bg-slate-800`}>
              <CommaNumberInput
                id={compact ? 'm-inSave' : 'inSave'}
                value={state.monthlySave}
                onValueChange={(v) => updateState({ monthlySave: v })}
                className="w-full bg-transparent text-right font-bold tabular outline-none"
              />
              <span className="ml-1.5 shrink-0 text-slate-500 dark:text-slate-400">만원</span>
            </div>
            <span className="block text-[11px] font-medium text-blue-600 dark:text-sky-400 tabular">
              연 {fmtMan(state.monthlySave * 12)}
            </span>
          </label>
          <QuickStepChips
            steps={SAVE_STEPS}
            currentValue={state.monthlySave}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ monthlySave: v })}
          />
        </div>

        {/* Savings Growth Rate */}
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">연 저축 증가율</span>
            <div className={`flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 ${compact ? 'py-2.5' : 'py-1.5'} focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800`}>
              <DecimalNumberInput
                id={compact ? 'm-inGrow' : 'inGrow'}
                ariaLabel="연 저축 증가율 (%)"
                value={+(state.saveGrowth * 100).toFixed(2)}
                min={-5}
                max={25}
                decimals={2}
                onValueChange={(v) => updateState({ saveGrowth: v / 100 })}
                className="w-full bg-transparent text-right font-bold tabular outline-none"
              />
              <span className="ml-1 shrink-0 text-slate-500 dark:text-slate-400">%</span>
            </div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular">
              {fmtYearWithAge(state.years, state.currentAge, true)} 월 {fmtMan(lastMonthSave, false)}
            </span>
          </label>
        </div>

        {/* Target Net Worth */}
        <div className="space-y-1.5">
          <label className="block space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">목표 순자산 (현재가치)</span>
            <div className={`flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 ${compact ? 'py-2.5' : 'py-1.5'} focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800`}>
              <CommaNumberInput
                id={compact ? 'm-inTarget' : 'inTarget'}
                value={state.targetReal}
                onValueChange={(v) => updateState({ targetReal: v })}
                className="w-full bg-transparent text-right font-bold tabular outline-none"
              />
              <span className="ml-1.5 shrink-0 text-slate-500 dark:text-slate-400">만원</span>
            </div>
            <span className="block text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular">
              {fmtMan(state.targetReal)}
            </span>
          </label>
          <QuickStepChips
            steps={TARGET_STEPS}
            currentValue={state.targetReal}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ targetReal: v })}
          />
        </div>
      </div>
    </section>
  );
}
