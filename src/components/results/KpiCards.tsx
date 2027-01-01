import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtMan, fmtPct } from '../../utils/format';

export function KpiCards({ compact = false }: { compact?: boolean }) {
  const { lastSim, state, viewMode, lastDelta } = useSimulator();

  if (!lastSim) {
    return (
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'}`}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          />
        ))}
      </div>
    );
  }

  const R = lastSim;
  const M = R.M;
  const T = R.T;
  const isReal = viewMode === 'real';
  const inflEnd = M.inflF[T];
  const scaleEnd = isReal ? 1 / inflEnd : 1;

  const p10 = R.pct.p10[T] * scaleEnd;
  const p50 = R.pct.p50[T] * scaleEnd;
  const p90 = R.pct.p90[T] * scaleEnd;
  const p50Real = R.pct.p50[T] / inflEnd;
  const p50Nom = R.pct.p50[T];
  const prinNom = R.cumPrinNom[T];
  const monthly4Pct = Math.max(0, (p50 * 0.04) / 12);

  const hasAge =
    typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;
  const endAgeBadge = hasAge ? `${Math.round(state.currentAge!) + M.Y}세` : `${M.Y}년 후`;

  const dMed = lastDelta ? (isReal ? lastDelta.dP50Real : lastDelta.dP50Nom) : 0;
  const dProbPct = lastDelta ? lastDelta.dPTarget * 100 : 0;

  const divNote =
    (!M.divReinvest ? ` · 배당수령 ${fmtMan(R.medDivPaid * scaleEnd, false)}` : '') +
    (M.divTax ? ` · 배당세 -${fmtMan(R.medDivTax * scaleEnd, false)}` : '');

  const medSub =
    (isReal
      ? `명목 ${fmtMan(p50Nom, false)} · 원금 ${fmtMan(prinNom, false)}`
      : `현재가치 ${fmtMan(p50Real, false)} · ${(p50Nom / Math.max(1, prinNom)).toFixed(2)}배`) +
    divNote;

  const cardCls = compact
    ? 'rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 min-w-0'
    : 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 min-w-0';

  return (
    <div className={`grid gap-2.5 sm:gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'}`}>
      <div className={cardCls}>
        <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">예상 순자산 ({endAgeBadge})</span>
          <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-sky-950 dark:text-sky-300">
            {isReal ? '현재가치' : '명목'}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 tabular">
          <span
            className={`font-extrabold tracking-tight text-blue-600 dark:text-sky-400 ${
              compact ? 'text-base leading-tight' : 'text-xl'
            }`}
          >
            {fmtMan(p50)}
          </span>
          {Math.abs(dMed) >= 5 && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                dMed >= 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {dMed >= 0 ? '+' : ''}
              {fmtAxisMan(dMed)}
            </span>
          )}
        </div>
        <div
          className={`mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular ${
            compact ? 'leading-snug' : 'truncate'
          }`}
          title={medSub}
        >
          {medSub}
        </div>
      </div>

      <div className={cardCls}>
        <div className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          은퇴 월 현금흐름 (4% 룰)
        </div>
        <div
          className={`mt-1.5 font-extrabold tracking-tight text-emerald-600 tabular dark:text-emerald-400 ${
            compact ? 'text-base leading-tight' : 'text-xl'
          }`}
        >
          월 {fmtMan(monthly4Pct)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] leading-snug font-medium text-slate-600 dark:text-slate-300 tabular">
          <span>
            목표({fmtAxisMan(state.targetReal)}) 달성 <b>{fmtPct(R.pTarget, 1)}</b>
          </span>
          {Math.abs(dProbPct) >= 0.1 && (
            <span
              className={`rounded px-1 py-0.5 text-[10px] font-bold ${
                dProbPct >= 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {dProbPct >= 0 ? '+' : ''}
              {dProbPct.toFixed(1)}%p
            </span>
          )}
        </div>
      </div>

      <div className={cardCls}>
        <div className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          보수적(10%) ~ 낙관적(90%)
        </div>
        <div
          className={`mt-1.5 font-extrabold tracking-tight text-slate-900 tabular dark:text-slate-100 ${
            compact ? 'text-[13px] leading-snug' : 'text-[15px] leading-snug'
          }`}
        >
          <span className="whitespace-nowrap">{fmtMan(p10, false)}</span>{' '}
          <span className="whitespace-nowrap">~ {fmtMan(p90, false)}</span>
        </div>
        <div className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400 tabular">
          가구평균(4.98억) 초과 {fmtPct(R.pBench, 1)}
        </div>
      </div>

      <div className={cardCls}>
        <div className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          절세계좌 활용 시 보너스
        </div>
        <div
          className={`mt-1.5 font-extrabold tracking-tight text-amber-600 tabular dark:text-amber-400 ${
            compact ? 'text-base leading-tight' : 'text-xl'
          }`}
        >
          {state.taxRate <= 0 ? '미포함' : `+ ${fmtMan(R.taxBonusNom * scaleEnd)}`}
        </div>
        <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
          {state.taxRate <= 0
            ? '고급 설정에서 세제 보너스 선택'
            : `연금·IRP 공제(${(state.taxRate * 100).toFixed(1)}%) 추정`}
        </div>
      </div>
    </div>
  );
}
