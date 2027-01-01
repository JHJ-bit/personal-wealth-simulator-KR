import { useSimulator } from '../../state/SimulatorContext';
import { fmtMan } from '../../utils/format';
import { CommaNumberInput } from '../common/CommaNumberInput';

export function GoalSavingsForm({ compact = false }: { compact?: boolean }) {
  const { state, updateState } = useSimulator();
  const lastMonthSave = state.monthlySave * Math.pow(1 + state.saveGrowth, Math.max(0, state.years - 1));

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">① 나의 목표 &amp; 저축 계획</h2>
        <span className="text-[11px] text-slate-400">자동 계산</span>
      </div>

      {/* Horizon Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-300">투자 기간</span>
          <div className="flex items-center gap-1">
            <input
              id={compact ? 'm-inYearsNum' : 'inYearsNum'}
              type="number"
              min={3}
              max={50}
              step={1}
              value={state.years}
              onChange={(e) => {
                const v = Math.max(3, Math.min(50, parseInt(e.target.value, 10) || 20));
                updateState({ years: v });
              }}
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
      </div>

      <div className={`grid gap-3 text-xs ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'}`}>
        {/* Initial Wealth */}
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

        {/* Monthly Savings */}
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

        {/* Savings Growth Rate */}
        <label className="block space-y-1">
          <span className="font-medium text-slate-600 dark:text-slate-300">연 저축 증가율</span>
          <div className={`flex items-center rounded-lg border border-slate-300 bg-slate-50 px-2.5 ${compact ? 'py-2.5' : 'py-1.5'} focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800`}>
            <input
              id={compact ? 'm-inGrow' : 'inGrow'}
              type="number"
              step={0.5}
              min={-5}
              max={20}
              value={+(state.saveGrowth * 100).toFixed(2)}
              onChange={(e) => {
                const v = Math.max(-0.05, Math.min(0.25, (parseFloat(e.target.value) || 0) / 100));
                updateState({ saveGrowth: v });
              }}
              className="w-full bg-transparent text-right font-bold tabular outline-none"
            />
            <span className="ml-1 shrink-0 text-slate-500 dark:text-slate-400">%</span>
          </div>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular">
            {state.years}년차 월 {fmtMan(lastMonthSave, false)}
          </span>
        </label>

        {/* Target Net Worth */}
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
      </div>
    </section>
  );
}
