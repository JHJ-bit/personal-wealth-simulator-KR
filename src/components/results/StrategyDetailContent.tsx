import { ArrowRight, Check, Plus, ShieldAlert, TrendingUp, Users } from 'lucide-react';
import { TOP_GROUPS } from '../../data/assets';
import { useSimulator } from '../../state/SimulatorContext';
import type { EngineMode, StrategyEvalResult } from '../../types/simulator';
import { fmtMan, fmtPct } from '../../utils/format';

const REBAL_LABEL: Record<string, string> = {
  contrib: '적립식 매수 리밸런싱',
  annual: '매년 12월 전체 리밸런싱',
  none: '리밸런싱 없음',
};

const ENGINE_NAME: Record<EngineMode, string> = {
  fat_tail: '모드 C · 실증상관·Student-t',
  parametric: '모드 A · 정규분포',
  bootstrap: '모드 B · 역사적 부트스트랩',
};

export function StrategyDetailContent({
  item,
  engine,
  onApply,
  onApplyStay,
  isCompared = false,
  onToggleCompare,
}: {
  item: StrategyEvalResult;
  engine: EngineMode;
  onApply: () => void;
  onApplyStay?: () => void;
  isCompared?: boolean;
  onToggleCompare?: () => void;
}) {
  const { viewMode } = useSimulator();
  const isReal = viewMode === 'real';
  const p = item.preset;
  const p10 = isReal ? item.p10Real : item.p10Nom;
  const p50 = isReal ? item.p50Real : item.p50Nom;
  const p90 = isReal ? item.p90Real : item.p90Nom;

  const probPct = item.mcReady && item.pTarget !== null ? item.pTarget * 100 : null;
  const probColor =
    probPct === null
      ? 'text-slate-500'
      : probPct >= 70
        ? 'text-emerald-600 dark:text-emerald-400'
        : probPct >= 50
          ? 'text-blue-600 dark:text-sky-400'
          : probPct >= 30
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-rose-600 dark:text-rose-400';

  return (
    <div className="space-y-3 text-xs">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-sky-950 dark:text-sky-300">
            {p.tierLabel}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {REBAL_LABEL[p.rebal]}
          </span>
        </div>
        <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">{p.name}</h3>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{p.tagline}</p>
      </div>

      {/* Probability Banner */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/50">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              목표 달성 확률 ({ENGINE_NAME[engine]})
            </div>
            <div className={`text-2xl font-extrabold tabular ${probColor}`}>
              {probPct === null ? '계산 중…' : `${probPct.toFixed(1)}%`}
            </div>
          </div>
          {item.mcReady && item.pShortfall !== null && (
            <div className="text-right">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">중간 자금부족 위험</div>
              <div
                className={`text-xs font-bold tabular ${
                  item.pShortfall >= 0.05
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {fmtPct(item.pShortfall, 1)}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-2.5 tabular dark:border-slate-700/80">
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">보수적 (10%)</div>
            <div className="font-bold text-slate-800 dark:text-slate-200">
              {p10 === null ? '-' : fmtMan(p10, false)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              중앙값 ({isReal ? '실질' : '명목'})
            </div>
            <div className="font-extrabold text-blue-600 dark:text-sky-400">
              {p50 === null ? '-' : fmtMan(p50, false)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">낙관적 (90%)</div>
            <div className="font-bold text-slate-800 dark:text-slate-200">
              {p90 === null ? '-' : fmtMan(p90, false)}
            </div>
          </div>
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular">
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">기대 연수익 (μ)</div>
          <div className="mt-0.5 text-sm font-bold text-blue-600 dark:text-sky-400">
            {fmtPct(item.expectedMu, 1, true)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">변동성 반영 복리</div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            {fmtPct(item.expectedGeoMu, 1, true)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">예상 변동성 (σ)</div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            {fmtPct(item.expectedSigma, 1)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">예상 연 배당률</div>
          <div className="mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
            {fmtPct(item.expectedDiv, 2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">역사 CAGR (20년)</div>
          <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            {fmtPct(item.histCagr, 1, true)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">역사 최대낙폭(MDD)</div>
          <div className="mt-0.5 text-sm font-bold text-rose-600 dark:text-rose-400">
            {fmtPct(item.histMdd, 1)}
          </div>
        </div>
      </div>

      {/* Allocation Bar & ETF Ticker Guide */}
      <div className="space-y-2">
        <div className="font-bold text-slate-800 dark:text-slate-200">포괄 종목 · 대표 ETF 구성</div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {TOP_GROUPS.map((g, i) => (
            <div
              key={g.id}
              style={{ width: `${p.topWeights[i]}%`, backgroundColor: g.color }}
              title={`${g.name} ${p.topWeights[i]}%`}
            />
          ))}
        </div>
        <ul className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-800/40">
          {p.etfGuide.map((line) => (
            <li key={line} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-sky-400" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Strong / Weak Regimes */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/70 dark:bg-emerald-950/35">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>언제 강한가 (강세 국면)</span>
          </div>
          <ul className="space-y-1 text-[11px] leading-relaxed text-emerald-900 dark:text-emerald-100">
            {p.strongWhen.map((s) => (
              <li key={s}>• {s}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900/70 dark:bg-rose-950/35">
          <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>언제 약한가 (약세 국면)</span>
          </div>
          <ul className="space-y-1 text-[11px] leading-relaxed text-rose-900 dark:text-rose-100">
            {p.weakWhen.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Suitable For */}
      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
        <span>
          <b className="text-slate-800 dark:text-slate-100">추천 투자자:</b> {p.suitableFor}
        </span>
      </div>

      {!item.isCurrentPortfolio && (
        <div className="space-y-2 pt-1">
          {(onToggleCompare || onApplyStay) && (
            <div className={`grid gap-2 ${onToggleCompare && onApplyStay ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {onToggleCompare && (
                <button
                  type="button"
                  onClick={onToggleCompare}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                    isCompared
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {isCompared ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{isCompared ? '비교함에 담김' : '비교함에 담기'}</span>
                </button>
              )}
              {onApplyStay && (
                <button
                  type="button"
                  onClick={onApplyStay}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>내 포트로 반영 (창 유지)</span>
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onApply}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <span>실험실에서 상세 테스트하기</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
