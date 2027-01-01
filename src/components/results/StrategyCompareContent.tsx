import { useMemo, useState } from 'react';
import { ArrowRight, Check, Trash2, X } from 'lucide-react';
import { TOP_GROUPS } from '../../data/assets';
import {
  buildCurrentPortfolioPseudoPreset,
  evaluateStrategyCurvesSync,
} from '../../engine/strategyEvaluator';
import { useSimulator } from '../../state/SimulatorContext';
import type { EngineMode, StrategyEvalResult } from '../../types/simulator';
import { fmtMan, fmtPct } from '../../utils/format';
import {
  COMPARE_PALETTE_DARK,
  COMPARE_PALETTE_LIGHT,
  StrategyCompareChart,
} from '../charts/StrategyCompareChart';

interface StrategyCompareContentProps {
  items: readonly StrategyEvalResult[];
  currentEval: StrategyEvalResult | null;
  engine: EngineMode;
  includeEvents: boolean;
  compact?: boolean;
  onRemoveId: (id: string) => void;
  onClearAll: () => void;
  onApplyInPlace: (item: StrategyEvalResult) => void;
  onApplyAndGoLab: (item: StrategyEvalResult) => void;
}

const PROB_TEXT_COLOR = (p: number | null) => {
  if (p === null) return 'text-slate-400';
  if (p >= 0.7) return 'text-emerald-600 dark:text-emerald-400';
  if (p >= 0.5) return 'text-blue-600 dark:text-sky-400';
  if (p >= 0.3) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
};

export function StrategyCompareContent({
  items,
  currentEval,
  engine,
  includeEvents,
  compact = false,
  onRemoveId,
  onClearAll,
  onApplyInPlace,
  onApplyAndGoLab,
}: StrategyCompareContentProps) {
  const { state, activeDB, stressSet, viewMode, darkMode } = useSimulator();
  const [includeCurrent, setIncludeCurrent] = useState<boolean>(true);
  const [showP10, setShowP10] = useState<boolean>(false);

  const isReal = viewMode === 'real';
  const palette = darkMode ? COMPARE_PALETTE_DARK : COMPARE_PALETTE_LIGHT;

  const curves = useMemo(() => {
    const curveItems = [
      ...items.map((it) => ({ preset: it.preset, isCurrent: false })),
      ...(includeCurrent
        ? [{ preset: buildCurrentPortfolioPseudoPreset(state), isCurrent: true }]
        : []),
    ];
    return evaluateStrategyCurvesSync(curveItems, state, activeDB, {
      engine,
      includeEvents,
      N: 1000,
      stressOpts: {
        crash: stressSet.has('crash'),
        inflOverride: stressSet.has('highInfl') ? 0.045 : null,
        pause: stressSet.has('pause'),
      },
    });
  }, [items, includeCurrent, state, activeDB, engine, includeEvents, stressSet]);

  const allColumns: Array<{ item: StrategyEvalResult; color: string }> = useMemo(() => {
    const cols: Array<{ item: StrategyEvalResult; color: string }> = items.map((item, idx) => ({
      item,
      color: palette[idx % palette.length],
    }));
    if (includeCurrent && currentEval) {
      cols.push({
        item: currentEval,
        color: darkMode ? '#94a3b8' : '#475569',
      });
    }
    return cols;
  }, [items, includeCurrent, currentEval, palette, darkMode]);

  const bestProbId = useMemo(() => {
    let best: StrategyEvalResult | null = null;
    for (const { item } of allColumns) {
      if (item.pTarget !== null && (!best || item.pTarget > (best.pTarget ?? -1))) {
        best = item;
      }
    }
    return best?.preset.id ?? null;
  }, [allColumns]);

  const bestP10Id = useMemo(() => {
    let best: StrategyEvalResult | null = null;
    let bestVal = -Infinity;
    for (const { item } of allColumns) {
      const val = isReal ? item.p10Real : item.p10Nom;
      if (val !== null && val > bestVal) {
        bestVal = val;
        best = item;
      }
    }
    return best?.preset.id ?? null;
  }, [allColumns, isReal]);

  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
        비교할 전략이 없습니다. 전략 카드의 <b>+ 비교</b> 버튼을 눌러 최대 3개까지 담아보세요.
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            후보 전략 나란히 비교 ({items.length}개)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            동일한 시장 경로(공통난수 1,000회) 위에서 예상 자산 궤적과 하방 방어력을 한눈에 대조합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIncludeCurrent((v) => !v)}
            className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
              includeCurrent
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span>★ 내 포트 함께 비교</span>
          </button>

          <button
            type="button"
            onClick={() => setShowP10((v) => !v)}
            className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
              showP10
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span>하위 10% 점선</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <Trash2 className="h-3 w-3" />
            <span>비우기</span>
          </button>
        </div>
      </div>

      {/* Multi-Curve Trajectory Chart */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
        <StrategyCompareChart curves={curves} showP10={showP10} compact={compact} />
      </div>

      {/* Side-by-Side Comparison Cards / Grid */}
      <div
        className={`grid gap-2.5 ${
          compact
            ? 'grid-cols-1'
            : allColumns.length >= 4
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              : allColumns.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        {allColumns.map(({ item, color }) => {
          const p = item.preset;
          const p50 = isReal ? item.p50Real : item.p50Nom;
          const p10 = isReal ? item.p10Real : item.p10Nom;
          const eqPct = p.topWeights[0] + p.topWeights[1];
          const bondPct = p.topWeights[2] + p.topWeights[3];
          const cashPct = p.topWeights[4];
          const isBestProb = bestProbId === p.id;
          const isBestP10 = bestP10Id === p.id;

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between space-y-2.5 rounded-2xl border p-3.5 ${
                item.isCurrentPortfolio
                  ? 'border-amber-300/80 bg-amber-50/30 dark:border-amber-800/70 dark:bg-amber-950/20'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {p.tierLabel}
                      </span>
                      {isBestProb && (
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          달성 1위
                        </span>
                      )}
                      {isBestP10 && (
                        <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-sky-500 dark:text-slate-950">
                          방어 1위
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1 truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      {item.isCurrentPortfolio ? `★ ${p.name}` : p.name}
                    </h4>
                  </div>

                  {!item.isCurrentPortfolio && (
                    <button
                      type="button"
                      aria-label={`${p.name} 비교 제외`}
                      onClick={() => onRemoveId(p.id)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Key comparison rows */}
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50 p-2 text-center tabular dark:bg-slate-800/60">
                  <div>
                    <div className="text-[10px] text-slate-400">달성 확률</div>
                    <div className={`text-sm font-extrabold ${PROB_TEXT_COLOR(item.pTarget)}`}>
                      {item.mcReady && item.pTarget !== null ? fmtPct(item.pTarget, 1) : '…'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">중앙값</div>
                    <div className="truncate text-xs font-extrabold text-slate-900 dark:text-slate-100">
                      {p50 === null ? '-' : fmtMan(p50, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">하위 10%</div>
                    <div className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">
                      {p10 === null ? '-' : fmtMan(p10, false)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 tabular dark:text-slate-300">
                  <span>
                    기대 <b className="text-blue-600 dark:text-sky-400">{fmtPct(item.expectedMu, 1)}</b>
                  </span>
                  <span>
                    변동성 <b>{fmtPct(item.expectedSigma, 1)}</b>
                  </span>
                  <span>
                    MDD <b className="text-rose-600 dark:text-rose-400">{fmtPct(item.histMdd, 0)}</b>
                  </span>
                </div>

                {/* Allocation bar */}
                <div className="space-y-1">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    {TOP_GROUPS.map((g, i) => (
                      <div
                        key={g.id}
                        style={{ width: `${p.topWeights[i]}%`, backgroundColor: g.color }}
                      />
                    ))}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular dark:text-slate-400">
                    주식 {eqPct}% · 채권 {bondPct}% · 현금 {cashPct}%
                  </div>
                </div>

                <div className="space-y-0.5 text-[11px] leading-snug">
                  <div className="truncate text-emerald-700 dark:text-emerald-400">
                    <b>강세:</b> {p.strongWhen[0]}
                  </div>
                  <div className="truncate text-rose-700 dark:text-rose-400">
                    <b>약세:</b> {p.weakWhen[0]}
                  </div>
                </div>
              </div>

              {!item.isCurrentPortfolio ? (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onApplyInPlace(item)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2 text-[11px] font-bold text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                  >
                    <Check className="h-3 w-3" />
                    <span>내 포트 반영</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyAndGoLab(item)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-blue-600 px-2 text-[11px] font-bold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950"
                  >
                    <span>실험실로</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-100/60 py-2 text-center text-[11px] font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  현재 적용 중인 내 포트폴리오
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
