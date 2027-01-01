import { useRef } from 'react';
import { ChevronDown, ChevronRight, Info, Lock, Unlock } from 'lucide-react';
import { TOP_GROUPS, US_ETFS } from '../../data/assets';
import { TOP_PRESETS, US_PRESETS } from '../../data/presets';
import { getPortfolioSummaryMetrics, getSingleAssetMetrics, getUsCompositeMetrics } from '../../engine/metrics';
import { rebalanceLocked } from '../../engine/rebalance';
import { useSimulator } from '../../state/SimulatorContext';
import type { MetricId, TopPresetKey, UsPresetKey } from '../../types/simulator';
import { fmtPct } from '../../utils/format';

interface PortfolioEditorProps {
  compact?: boolean;
  onOpenMetric: (metricId: MetricId, anchorEl: HTMLElement | null) => void;
  onHoverMetric?: (metricId: MetricId, anchorEl: HTMLElement) => void;
  onLeaveMetric?: () => void;
  advancedSlot?: React.ReactNode;
}

export function PortfolioEditor({
  compact = false,
  onOpenMetric,
  onHoverMetric,
  onLeaveMetric,
  advancedSlot,
}: PortfolioEditorProps) {
  const {
    state,
    activeDB,
    builtinStats,
    setWeightsGroup,
    toggleLock,
    toggleUsOpen,
    applyTopPreset,
    applyUsPreset,
  } = useSimulator();

  const topSnapRef = useRef<number[] | null>(null);
  const usSnapRef = useRef<number[] | null>(null);

  const summary = getPortfolioSummaryMetrics(state);
  const usTotal = state.topWeights[0];
  const topLockedSum = state.topWeights.reduce((s, w, i) => s + (state.topLocks[i] ? w : 0), 0);
  const topUnlockedCnt = state.topLocks.filter((l) => !l).length;
  const usLockedSum = state.usWeights.reduce((s, w, i) => s + (state.usLocks[i] ? w : 0), 0);
  const usUnlockedCnt = state.usLocks.filter((l) => !l).length;

  const handleWeightMove = (group: 'top' | 'us', idx: number, rawVal: number) => {
    const snapRef = group === 'top' ? topSnapRef : usSnapRef;
    const base = group === 'top' ? state.topWeights : state.usWeights;
    const locks = group === 'top' ? state.topLocks : state.usLocks;
    if (!snapRef.current) snapRef.current = base.slice();
    const next = base.slice();
    rebalanceLocked(next, locks, snapRef.current, idx, rawVal);
    setWeightsGroup(group, next);
  };

  const clearSnap = (group: 'top' | 'us') => {
    if (group === 'top') topSnapRef.current = null;
    else usSnapRef.current = null;
  };

  const renderRow = (
    group: 'top' | 'us',
    idx: number,
    title: string,
    color: string,
    weight: number,
    locked: boolean,
    maxAllowed: number,
    canMove: boolean,
    metricId: MetricId,
    opts?: { expandBtn?: React.ReactNode; rightNote?: React.ReactNode },
  ) => {
    const m =
      metricId === 'GROUP_US'
        ? getUsCompositeMetrics(state, activeDB, builtinStats)
        : getSingleAssetMetrics(metricId, state, activeDB, builtinStats);
    const disabled = locked || !canMove;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold min-w-0">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <span className="truncate text-slate-800 dark:text-slate-100">{title}</span>
            {opts?.expandBtn}
            <button
              type="button"
              data-metric-btn={metricId}
              aria-label={`${title} 상세 지표`}
              onMouseEnter={(e) => onHoverMetric?.(metricId, e.currentTarget)}
              onMouseLeave={() => onLeaveMetric?.()}
              onClick={(e) => {
                e.stopPropagation();
                onOpenMetric(metricId, e.currentTarget);
              }}
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border border-slate-200 bg-white px-2 ${compact ? 'min-h-[30px] text-[11px]' : 'py-0.5 text-[11px]'} font-medium text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-400 dark:hover:text-sky-300`}
            >
              <Info className="h-3 w-3" />
              <span>상세</span>
            </button>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearSnap(group);
                toggleLock(group, idx);
              }}
              aria-label={locked ? `${title} 잠금 해제` : `${title} 비중 잠금`}
              title={locked ? '잠금 해제 (클릭)' : '현재 비중으로 고정 (클릭)'}
              className={`inline-flex items-center justify-center rounded-md border transition ${
                compact ? 'h-9 w-9' : 'h-7 w-7'
              } ${
                locked
                  ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200 text-slate-400 hover:text-slate-700 dark:border-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>
            <input
              type="number"
              min={0}
              max={maxAllowed}
              step={1}
              value={weight}
              disabled={disabled}
              aria-label={`${title} 비중 (%)`}
              onFocus={() => {
                const snapRef = group === 'top' ? topSnapRef : usSnapRef;
                snapRef.current = (group === 'top' ? state.topWeights : state.usWeights).slice();
              }}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (isFinite(parsed)) handleWeightMove(group, idx, parsed);
              }}
              onBlur={() => clearSnap(group)}
              className={`rounded-md border px-1.5 ${compact ? 'w-[68px] py-1.5' : 'w-16 py-0.5'} text-right font-bold tabular outline-none ${
                disabled
                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800'
                  : 'border-slate-300 bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900'
              }`}
            />
            <span className="text-slate-400">%</span>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular">
          <span>
            연 기대 {fmtPct(m.muTotal, 1, true)} · 변동성 {fmtPct(m.sigma, 1)} · MDD {fmtPct(m.mdd, 0)}
          </span>
          {opts?.rightNote}
        </div>
        <input
          type="range"
          min={0}
          max={maxAllowed}
          step={1}
          value={weight}
          disabled={disabled}
          aria-label={`${title} 슬라이더`}
          onPointerDown={() => {
            const snapRef = group === 'top' ? topSnapRef : usSnapRef;
            if (!snapRef.current) {
              snapRef.current = (group === 'top' ? state.topWeights : state.usWeights).slice();
            }
          }}
          onChange={(e) => handleWeightMove(group, idx, Number(e.target.value))}
          onPointerUp={() => clearSnap(group)}
          onBlur={() => clearSnap(group)}
          className={`w-full accent-blue-600 dark:accent-sky-400 ${compact ? 'h-7' : ''} ${disabled ? 'opacity-35' : ''}`}
        />
      </div>
    );
  };

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">② 포트폴리오 비율</h2>
        <div className="flex gap-1">
          {(Object.entries(TOP_PRESETS) as Array<[TopPresetKey, (typeof TOP_PRESETS)[TopPresetKey]]>).map(
            ([k, p]) => {
              const active = p.w.every((v, i) => v === state.topWeights[i]);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    clearSnap('top');
                    applyTopPreset(k);
                  }}
                  className={`rounded-lg border px-2.5 ${compact ? 'min-h-[36px]' : 'py-1'} text-xs font-semibold transition ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Stacked Allocation Bar + Summary */}
      <div className="space-y-1.5">
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {TOP_GROUPS.map((g, i) => (
            <div
              key={g.id}
              style={{ width: `${state.topWeights[i]}%`, backgroundColor: g.color }}
              title={`${g.name} ${state.topWeights[i]}%`}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs tabular">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            주식 {summary.eqPct}% · 채권 {summary.bondPct}% · 현금 {summary.cashPct}%
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            기대 연수익 {fmtPct(summary.mu, 1, true)} (배당 {fmtPct(summary.divW, 1)}) · 예상 σ{' '}
            {fmtPct(summary.sigma, 1)}
          </span>
        </div>
      </div>

      <div className="rounded-xl bg-slate-100/80 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
        {topUnlockedCnt === 1 ? (
          <>
            ⚠️ 현재 풀린 자산이 1개뿐이라 비중이 고정되어 있습니다. 조절하려면 다른 자산의 <b>잠금</b>을
            1개 이상 풀어주세요.
          </>
        ) : (
          <>
            잠긴 자산은 고정되며, 풀린 자산끼리만 현재 비율을 유지한 채 1% 단위로 함께 움직입니다.{' '}
            <b>상세</b> 버튼을 {compact ? '탭하면' : '누르거나 마우스를 올리면'} 지표 카드가 열립니다.
          </>
        )}
      </div>

      {/* Dynamic Asset Rows */}
      <div className="space-y-2.5">
        {TOP_GROUPS.map((g, idx) => {
          const w = state.topWeights[idx];
          const locked = state.topLocks[idx];
          const maxAllowed = locked ? w : Math.max(0, 100 - topLockedSum);
          const canMove = !locked && topUnlockedCnt >= 2;

          if (!g.expandable) {
            return (
              <div
                key={g.id}
                className={`rounded-xl border border-slate-200 p-2.5 transition dark:border-slate-800 ${
                  locked ? 'bg-slate-50/80 dark:bg-slate-900/40' : 'bg-white dark:bg-slate-900'
                }`}
              >
                {renderRow('top', idx, g.name, g.color, w, locked, maxAllowed, canMove, g.assetKey!)}
              </div>
            );
          }

          return (
            <div
              key={g.id}
              className="rounded-xl border border-blue-200/80 bg-blue-50/25 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/15"
            >
              {renderRow('top', idx, g.name, g.color, w, locked, maxAllowed, canMove, 'GROUP_US', {
                expandBtn: (
                  <button
                    type="button"
                    onClick={toggleUsOpen}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-sky-950 dark:text-sky-300"
                  >
                    {state.usOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    <span>{state.usOpen ? '접기' : '세부 4종'}</span>
                  </button>
                ),
              })}

              {state.usOpen && (
                <div className="mt-3 ml-1.5 space-y-2.5 border-l-2 border-blue-500 pl-3 dark:border-sky-400">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      미국주식 내부 구성 (합계 100%)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(
                        Object.entries(US_PRESETS) as Array<[UsPresetKey, (typeof US_PRESETS)[UsPresetKey]]>
                      ).map(([k, p]) => {
                        const match = p.w.every((v, i) => v === state.usWeights[i]);
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              clearSnap('us');
                              applyUsPreset(k);
                            }}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                              match
                                ? 'border-blue-500 bg-blue-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {US_ETFS.map((u, ui) => {
                    const uw = state.usWeights[ui];
                    const uLocked = state.usLocks[ui];
                    const uMax = uLocked ? uw : Math.max(0, 100 - usLockedSum);
                    const uCanMove = !uLocked && usUnlockedCnt >= 2;
                    const eff = ((usTotal * uw) / 100).toFixed(1);
                    return (
                      <div key={u.id}>
                        {renderRow('us', ui, u.name, u.color, uw, uLocked, uMax, uCanMove, u.key, {
                          rightNote: (
                            <span className="font-semibold text-blue-600 dark:text-sky-400">
                              전체 {eff}%
                            </span>
                          ),
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {advancedSlot}
    </section>
  );
}
