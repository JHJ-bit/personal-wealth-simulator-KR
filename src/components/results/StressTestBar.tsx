import { useSimulator } from '../../state/SimulatorContext';
import type { StressKey } from '../../types/simulator';

const STRESS_ITEMS: Array<{ key: StressKey; label: string }> = [
  { key: 'crash', label: '초기 3년 주식 -30% 폭락' },
  { key: 'highInfl', label: '고물가 4.5% 장기화' },
  { key: 'pause', label: '4~5년차 2년 저축 중단' },
];

export function StressTestBar({ scrollable = false }: { scrollable?: boolean }) {
  const { stressSet, toggleStress, clearStress } = useSimulator();

  return (
    <div
      className={`flex items-center gap-2 text-xs ${
        scrollable ? 'overflow-x-auto no-scrollbar pb-0.5' : 'flex-wrap'
      }`}
    >
      <span className="shrink-0 font-semibold text-slate-600 dark:text-slate-300">스트레스 테스트:</span>
      {STRESS_ITEMS.map((item) => {
        const on = stressSet.has(item.key);
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => toggleStress(item.key)}
            className={`shrink-0 rounded-full border px-3 ${scrollable ? 'min-h-[34px]' : 'py-1'} font-medium transition ${
              on
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        );
      })}
      {stressSet.size > 0 && (
        <button
          type="button"
          onClick={clearStress}
          className="shrink-0 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
        >
          초기화
        </button>
      )}
    </div>
  );
}
