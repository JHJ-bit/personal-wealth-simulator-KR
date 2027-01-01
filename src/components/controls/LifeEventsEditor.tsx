import { Trash2 } from 'lucide-react';
import { useSimulator } from '../../state/SimulatorContext';
import type { EventKind, EventMode, EventTemplateKey } from '../../types/simulator';
import { fmtEventPeriodLabel, fmtMan } from '../../utils/format';
import { CommaNumberInput } from '../common/CommaNumberInput';
import { DecimalNumberInput } from '../common/DecimalNumberInput';
import { QuickStepChips, type StepOption } from '../common/QuickStepChips';

const QUICK_BUTTONS: Array<{ key: EventTemplateKey; label: string; highlight?: boolean }> = [
  { key: 'wedding', label: '+ 결혼' },
  { key: 'house', label: '+ 내집마련' },
  { key: 'child', label: '+ 양육(월별)' },
  { key: 'edu', label: '+ 교육(연도별)' },
  { key: 'inflow', label: '+ 목돈유입', highlight: true },
];

const ONCE_AMT_STEPS: readonly StepOption[] = [
  { label: '-5천만', delta: -5000 },
  { label: '-1천만', delta: -1000 },
  { label: '+1천만', delta: 1000 },
  { label: '+5천만', delta: 5000 },
];

const ANNUAL_AMT_STEPS: readonly StepOption[] = [
  { label: '-500만', delta: -500 },
  { label: '-100만', delta: -100 },
  { label: '+100만', delta: 100 },
  { label: '+500만', delta: 500 },
];

const MONTHLY_AMT_STEPS: readonly StepOption[] = [
  { label: '-50만', delta: -50 },
  { label: '-10만', delta: -10 },
  { label: '+10만', delta: 10 },
  { label: '+50만', delta: 50 },
];

export function LifeEventsEditor({ compact = false }: { compact?: boolean }) {
  const { state, addEvent, updateEvent, deleteEvent } = useSimulator();

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">③ 큰 지출 · 유입 이벤트</h2>
        <span className="text-[11px] text-slate-400">일시불 / 연도별 / 월별</span>
      </div>

      {/* Quick Add Preset Chips */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {QUICK_BUTTONS.map((btn) => (
          <button
            key={btn.key}
            type="button"
            onClick={() => addEvent(btn.key)}
            className={`rounded-lg border px-2.5 ${compact ? 'min-h-[38px]' : 'py-1'} font-medium transition ${
              btn.highlight
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {!state.events.length ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400 dark:border-slate-800">
          등록된 이벤트가 없습니다. 위 버튼으로 결혼·내집마련·양육 등을 추가해 보세요.
        </p>
      ) : (
        <div className="space-y-2.5">
          {state.events.map((ev, i) => {
            const isRange = ev.mode !== 'once';
            const yearsCount = isRange ? Math.max(1, ev.endYear - ev.year + 1) : 1;
            const totalNow =
              ev.mode === 'once'
                ? ev.amount
                : ev.mode === 'annual'
                  ? ev.amount * yearsCount
                  : ev.amount * 12 * yearsCount;
            const unitLbl = ev.mode === 'monthly' ? '만원/월' : ev.mode === 'annual' ? '만원/년' : '만원';
            const agePeriodLabel = fmtEventPeriodLabel(ev, state.years, state.currentAge);
            const amtSteps =
              ev.mode === 'once'
                ? ONCE_AMT_STEPS
                : ev.mode === 'annual'
                  ? ANNUAL_AMT_STEPS
                  : MONTHLY_AMT_STEPS;

            return (
              <div
                key={`${i}-${ev.icon}`}
                className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                  ev.on
                    ? ev.kind === 'inflow'
                      ? 'border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                    : 'border-slate-200/60 bg-slate-50/30 opacity-55 dark:border-slate-800/50'
                }`}
              >
                <div className={`flex gap-2 ${compact ? 'flex-col' : 'flex-wrap items-center justify-between gap-1.5'}`}>
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={ev.on}
                      aria-label={`${ev.name} 활성화`}
                      onChange={(e) => updateEvent(i, { on: e.target.checked })}
                      className="h-4 w-4 shrink-0 cursor-pointer accent-blue-600 dark:accent-sky-400"
                    />
                    <span className="shrink-0">{ev.icon || '📌'}</span>
                    <input
                      type="text"
                      value={ev.name}
                      aria-label="이벤트 이름"
                      onChange={(e) => updateEvent(i, { name: e.target.value })}
                      className="min-w-0 flex-1 border-b border-transparent bg-transparent font-bold outline-none focus:border-blue-500"
                    />
                    <span className="shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 tabular dark:bg-sky-950/70 dark:text-sky-300">
                      {agePeriodLabel}
                    </span>
                    {compact && (
                      <button
                        type="button"
                        onClick={() => deleteEvent(i)}
                        title="삭제"
                        aria-label={`${ev.name} 삭제`}
                        className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className={compact ? 'grid w-full grid-cols-2 gap-1.5' : 'flex shrink-0 items-center gap-1.5'}>
                    <select
                      value={ev.kind}
                      aria-label="지출/유입 구분"
                      onChange={(e) => updateEvent(i, { kind: e.target.value as EventKind })}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="outflow">지출(-)</option>
                      <option value="inflow">유입(+)</option>
                    </select>
                    <select
                      value={ev.mode}
                      aria-label="발생 주기"
                      onChange={(e) => updateEvent(i, { mode: e.target.value as EventMode })}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="once">일시불</option>
                      <option value="annual">매년 차감</option>
                      <option value="monthly">매월 차감</option>
                    </select>
                    {!compact && (
                      <button
                        type="button"
                        onClick={() => deleteEvent(i)}
                        title="삭제"
                        aria-label={`${ev.name} 삭제`}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-12">
                  <div className="flex flex-wrap items-center gap-1 sm:col-span-6">
                    <button
                      type="button"
                      disabled={ev.year <= 1}
                      onClick={() => updateEvent(i, { year: Math.max(1, ev.year - 1) })}
                      className="min-h-[30px] rounded border border-slate-200 bg-white px-1.5 text-[11px] font-bold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      -1년
                    </button>
                    <DecimalNumberInput
                      ariaLabel="시작 연차"
                      value={ev.year}
                      min={1}
                      max={50}
                      integer
                      onValueChange={(v) => updateEvent(i, { year: v })}
                      className="w-12 rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-right font-bold tabular dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={ev.year >= 50}
                      onClick={() => updateEvent(i, { year: Math.min(50, ev.year + 1) })}
                      className="min-h-[30px] rounded border border-blue-200 bg-blue-50/70 px-1.5 text-[11px] font-bold text-blue-700 disabled:opacity-40 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300"
                    >
                      +1년
                    </button>
                    <span className="text-slate-500">{isRange ? '~' : '년차'}</span>
                    {isRange && (
                      <>
                        <DecimalNumberInput
                          ariaLabel="종료 연차"
                          value={ev.endYear}
                          min={ev.year}
                          max={50}
                          integer
                          onValueChange={(v) => updateEvent(i, { endYear: Math.max(ev.year, v) })}
                          className="w-12 rounded-md border border-slate-300 bg-white px-1.5 py-1.5 text-right font-bold tabular dark:border-slate-700 dark:bg-slate-900"
                        />
                        <span className="text-slate-500">년차</span>
                      </>
                    )}
                  </div>
                  <div className="space-y-1 sm:col-span-6">
                    <div className="flex items-center rounded-md border border-slate-300 bg-white px-2 py-1.5 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-900">
                      <CommaNumberInput
                        value={ev.amount}
                        ariaLabel={`${ev.name} 금액`}
                        onValueChange={(v) => updateEvent(i, { amount: v })}
                        className="w-full bg-transparent text-right font-bold tabular outline-none"
                      />
                      <span className="ml-1 shrink-0 text-[11px] text-slate-500">{unitLbl}</span>
                    </div>
                    <QuickStepChips
                      steps={amtSteps}
                      currentValue={ev.amount}
                      min={0}
                      max={999999999}
                      compact={compact}
                      onStep={(v) => updateEvent(i, { amount: v })}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {ev.kind === 'inflow' ? '총 유입' : '총 지출'}(현재가치):{' '}
                    <b className={ev.kind === 'inflow' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'}>
                      {fmtMan(totalNow)}
                    </b>
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={ev.infl}
                      onChange={(e) => updateEvent(i, { infl: e.target.checked })}
                      className="accent-blue-600 dark:accent-sky-400"
                    />
                    <span>물가연동</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
