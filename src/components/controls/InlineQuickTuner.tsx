import { useState } from 'react';
import { SlidersHorizontal, Undo2 } from 'lucide-react';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtMan } from '../../utils/format';
import { QuickStepChips, type StepOption } from '../common/QuickStepChips';

export type QuickTuneParam =
  | 'monthlySave'
  | 'years'
  | 'targetReal'
  | 'initWealth'
  | 'equity'
  | 'expectedReturn';

interface InlineQuickTunerProps {
  mode?: 'lab' | 'planner';
  compact?: boolean;
  defaultParam?: QuickTuneParam;
}

const SAVE_STEPS: readonly StepOption[] = [
  { label: '-50만', delta: -50 },
  { label: '-10만', delta: -10 },
  { label: '+10만', delta: 10 },
  { label: '+50만', delta: 50 },
];

const YEAR_STEPS: readonly StepOption[] = [
  { label: '-5년', delta: -5 },
  { label: '-1년', delta: -1 },
  { label: '+1년', delta: 1 },
  { label: '+5년', delta: 5 },
];

const TARGET_STEPS: readonly StepOption[] = [
  { label: '-5억', delta: -50000 },
  { label: '-1억', delta: -10000 },
  { label: '+1억', delta: 10000 },
  { label: '+5억', delta: 50000 },
];

const INIT_STEPS: readonly StepOption[] = [
  { label: '-5천만', delta: -5000 },
  { label: '-1천만', delta: -1000 },
  { label: '+1천만', delta: 1000 },
  { label: '+5천만', delta: 5000 },
];

const EQUITY_STEPS: readonly StepOption[] = [
  { label: '-10%p', delta: -10 },
  { label: '-5%p', delta: -5 },
  { label: '+5%p', delta: 5 },
  { label: '+10%p', delta: 10 },
];

const EXP_RET_STEPS: readonly StepOption[] = [
  { label: '-2%p', delta: -2 },
  { label: '-0.5%p', delta: -0.5 },
  { label: '+0.5%p', delta: 0.5 },
  { label: '+2%p', delta: 2 },
];

/**
 * Thumb-friendly inline scrubber placed right beneath charts or inside sticky bars
 * so users can adjust key levers while keeping their eyes fixed on live curves & probabilities.
 */
export function InlineQuickTuner({
  mode = 'lab',
  compact = false,
  defaultParam,
}: InlineQuickTunerProps) {
  const {
    state,
    userExpectedReturn,
    setUserExpectedReturn,
    updateState,
    setTotalEquityPct,
    canUndo,
    undo,
  } = useSimulator();

  const [active, setActive] = useState<QuickTuneParam>(
    defaultParam ?? (mode === 'planner' ? 'targetReal' : 'monthlySave'),
  );

  const eqPct = state.topWeights[0] + state.topWeights[1];
  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;
  const endAgeLabel = hasAge ? `·${Math.round(state.currentAge!) + state.years}세` : '';

  const pills: Array<{ id: QuickTuneParam; label: string; shortVal: string }> =
    mode === 'planner'
      ? [
          { id: 'targetReal', label: '목표액', shortVal: fmtAxisMan(state.targetReal) },
          { id: 'monthlySave', label: '월저축', shortVal: fmtAxisMan(state.monthlySave) },
          { id: 'years', label: '기간', shortVal: `${state.years}년${endAgeLabel}` },
          { id: 'initWealth', label: '현자산', shortVal: fmtAxisMan(state.initWealth) },
          {
            id: 'expectedReturn',
            label: '기대수익',
            shortVal: `${(userExpectedReturn * 100).toFixed(1)}%`,
          },
        ]
      : [
          { id: 'monthlySave', label: '월저축', shortVal: fmtAxisMan(state.monthlySave) },
          { id: 'years', label: '기간', shortVal: `${state.years}년${endAgeLabel}` },
          { id: 'equity', label: '주식비중', shortVal: `${eqPct}%` },
          { id: 'targetReal', label: '목표액', shortVal: fmtAxisMan(state.targetReal) },
          { id: 'initWealth', label: '현자산', shortVal: fmtAxisMan(state.initWealth) },
        ];

  const renderActiveControl = () => {
    if (active === 'monthlySave') {
      const sliderMax = Math.max(1200, Math.ceil(state.monthlySave / 200) * 200 + 200);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              월 저축액 바로 조절
            </span>
            <b className="text-blue-600 dark:text-sky-400">
              월 {fmtMan(state.monthlySave)} (연 {fmtMan(state.monthlySave * 12, false)})
            </b>
          </div>
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={5}
            aria-label="월 저축액 빠른 슬라이더"
            value={state.monthlySave}
            onChange={(e) => updateState({ monthlySave: Number(e.target.value) })}
            className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
          />
          <QuickStepChips
            steps={SAVE_STEPS}
            currentValue={state.monthlySave}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ monthlySave: v })}
          />
        </div>
      );
    }

    if (active === 'years') {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              투자 기간 바로 조절
            </span>
            <b className="text-blue-600 dark:text-sky-400">
              {state.years}년{hasAge ? ` (${Math.round(state.currentAge!)}세 → ${Math.round(state.currentAge!) + state.years}세)` : ''}
            </b>
          </div>
          <input
            type="range"
            min={3}
            max={50}
            step={1}
            aria-label="투자 기간 빠른 슬라이더"
            value={state.years}
            onChange={(e) => updateState({ years: Number(e.target.value) })}
            className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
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
      );
    }

    if (active === 'targetReal') {
      const sliderMax = Math.max(600000, Math.ceil(state.targetReal / 100000) * 100000 + 100000);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              목표 순자산(현재가치) 바로 조절
            </span>
            <b className="text-emerald-600 dark:text-emerald-400">{fmtMan(state.targetReal)}</b>
          </div>
          <input
            type="range"
            min={5000}
            max={sliderMax}
            step={5000}
            aria-label="목표 순자산 빠른 슬라이더"
            value={state.targetReal}
            onChange={(e) => updateState({ targetReal: Number(e.target.value) })}
            className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
          />
          <QuickStepChips
            steps={TARGET_STEPS}
            currentValue={state.targetReal}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ targetReal: v })}
          />
        </div>
      );
    }

    if (active === 'initWealth') {
      const sliderMax = Math.max(200000, Math.ceil(state.initWealth / 50000) * 50000 + 50000);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              현재 보유자산 바로 조절
            </span>
            <b className="text-blue-600 dark:text-sky-400">{fmtMan(state.initWealth)}</b>
          </div>
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={1000}
            aria-label="현재 보유자산 빠른 슬라이더"
            value={state.initWealth}
            onChange={(e) => updateState({ initWealth: Number(e.target.value) })}
            className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
          />
          <QuickStepChips
            steps={INIT_STEPS}
            currentValue={state.initWealth}
            min={0}
            max={999999999}
            compact={compact}
            onStep={(v) => updateState({ initWealth: v })}
          />
        </div>
      );
    }

    if (active === 'expectedReturn') {
      const curPct = +(userExpectedReturn * 100).toFixed(1);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs tabular">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              내 기대 연수익률(명목) 바로 조절
            </span>
            <b className="text-blue-600 dark:text-sky-400">{curPct.toFixed(1)}%</b>
          </div>
          <input
            type="range"
            min={1}
            max={20}
            step={0.5}
            aria-label="기대 연수익률 빠른 슬라이더"
            value={Math.max(1, Math.min(20, curPct))}
            onChange={(e) => setUserExpectedReturn(Number(e.target.value) / 100)}
            className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
          />
          <QuickStepChips
            steps={EXP_RET_STEPS}
            currentValue={curPct}
            min={0}
            max={25}
            compact={compact}
            onStep={(v) => setUserExpectedReturn(v / 100)}
          />
        </div>
      );
    }

    // equity
    const bondCashPct = 100 - eqPct;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs tabular">
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            총 주식 vs 채권·현금 비중
          </span>
          <b className="text-blue-600 dark:text-sky-400">
            주식 {eqPct}% · 안전자산 {bondCashPct}%
          </b>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label="총 주식 비중 빠른 슬라이더"
          value={eqPct}
          onChange={(e) => setTotalEquityPct(Number(e.target.value))}
          className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''}`}
        />
        <QuickStepChips
          steps={EQUITY_STEPS}
          currentValue={eqPct}
          min={0}
          max={100}
          compact={compact}
          onStep={(v) => setTotalEquityPct(v)}
        />
      </div>
    );
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-blue-200/70 bg-slate-50/90 p-3 dark:border-sky-900/60 dark:bg-slate-800/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
          <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            {!compact && <span>퀵 튜너</span>}
          </span>
          {pills.map((p) => {
            const on = active === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActive(p.id)}
                className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-bold transition tabular ${
                  on
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {p.label} <span className={on ? 'opacity-95' : 'text-blue-600 dark:text-sky-400'}>{p.shortVal}</span>
              </button>
            );
          })}
        </div>

        {canUndo && (
          <button
            type="button"
            onClick={undo}
            title="직전 설정으로 되돌리기 (Ctrl+Z)"
            className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            <Undo2 className="h-3 w-3" />
            <span>되돌리기</span>
          </button>
        )}
      </div>

      {renderActiveControl()}
    </div>
  );
}
