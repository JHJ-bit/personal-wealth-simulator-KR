import { useSimulator } from '../../state/SimulatorContext';
import { fmtComma, fmtMan, fmtPct } from '../../utils/format';

export function WhatIfPanels({ stacked = false }: { stacked?: boolean }) {
  const {
    state,
    viewMode,
    sensRows,
    divCompRows,
    sensStatus,
    divCompStatus,
    updateState,
    showToast,
  } = useSimulator();

  const isReal = viewMode === 'real';
  const curSens = sensRows?.find((r) => r.isCurrent) ?? sensRows?.[2];
  const curSensVal = curSens ? (isReal ? curSens.real50 : curSens.nom50) : 0;

  const curDiv = divCompRows?.find((r) => r.isCurrent) ?? divCompRows?.[0];
  const curDivVal = curDiv ? (isReal ? curDiv.real50 : curDiv.nom50) : 0;

  return (
    <div className={`grid gap-4 min-w-0 ${stacked ? 'grid-cols-1' : 'xl:grid-cols-2'}`}>
      {/* Savings ±10% Sensitivity */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              월 저축액 ±10% 단위 민감도
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              현재 저축액을 10%씩 늘리거나 줄였을 때의 최종 순자산 변화 (클릭해 바로 적용)
            </p>
          </div>
          <span className="shrink-0 text-[11px] text-slate-400 tabular">{sensStatus}</span>
        </div>

        <div className="overflow-x-auto">
          {!sensRows ? (
            <div className="py-6 text-center text-xs text-slate-400">민감도 계산 중…</div>
          ) : (
            <table className="w-full text-xs tabular border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <th className="sticky left-0 z-10 bg-slate-50 px-2 py-2 text-left whitespace-nowrap dark:bg-slate-800">
                    저축 변동
                  </th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">월 저축액</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">최종 순자산</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">현재 대비</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">4% 월인출</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">목표확률</th>
                </tr>
              </thead>
              <tbody>
                {sensRows.map((r) => {
                  const val = isReal ? r.real50 : r.nom50;
                  const diff = val - curSensVal;
                  const lbl = r.isCurrent
                    ? '현재 (0%)'
                    : `${r.delta > 0 ? '+' : ''}${Math.round(r.delta * 100)}%`;
                  return (
                    <tr
                      key={r.delta}
                      onClick={() => {
                        if (r.saveAmt === state.monthlySave) return;
                        updateState({ monthlySave: r.saveAmt }, true);
                        showToast(`월 저축액을 ${fmtMan(r.saveAmt)}으로 적용했습니다.`);
                      }}
                      className={`border-b border-slate-100 transition dark:border-slate-800 ${
                        r.isCurrent
                          ? 'bg-blue-50/75 font-bold dark:bg-sky-950/40'
                          : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 px-2 py-2 whitespace-nowrap ${
                          r.isCurrent
                            ? 'bg-blue-50/90 text-blue-700 dark:bg-sky-950/60 dark:text-sky-300'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        {lbl}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{fmtComma(r.saveAmt)}만</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap font-semibold">
                        {fmtMan(val, false)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right whitespace-nowrap ${
                          r.isCurrent
                            ? 'text-slate-400'
                            : diff >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {r.isCurrent ? '기준' : `${diff >= 0 ? '+' : ''}${fmtMan(diff, false)}`}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">
                        {fmtMan(Math.max(0, (val * 0.04) / 12), false)}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{fmtPct(r.pTarget, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Dividend 2×2 Strategy Comparison */}
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              배당 재투자 · 원천징수 조합 비교
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              배당 재투자 여부와 15.4% 원천징수 여부에 따른 4가지 결과 비교 (클릭해 전환)
            </p>
          </div>
          <span className="shrink-0 text-[11px] text-slate-400 tabular">{divCompStatus}</span>
        </div>

        <div className="overflow-x-auto">
          {!divCompRows ? (
            <div className="py-6 text-center text-xs text-slate-400">조합 비교 계산 중…</div>
          ) : (
            <table className="w-full text-xs tabular border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <th className="sticky left-0 z-10 bg-slate-50 px-2 py-2 text-left whitespace-nowrap dark:bg-slate-800">
                    배당 옵션 조합
                  </th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">최종 순자산</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">현재 대비</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">누적 세후배당</th>
                  <th className="px-2 py-2 text-right whitespace-nowrap">배당세</th>
                </tr>
              </thead>
              <tbody>
                {divCompRows.map((r) => {
                  const val = isReal ? r.real50 : r.nom50;
                  const diff = val - curDivVal;
                  const divP = isReal ? r.divPaidReal : r.divPaidNom;
                  const divT = isReal ? r.divTaxReal : r.divTaxNom;
                  return (
                    <tr
                      key={`${r.reinvest}-${r.tax}`}
                      onClick={() => {
                        if (r.reinvest === state.divReinvest && r.tax === state.divTax) return;
                        updateState({ divReinvest: r.reinvest, divTax: r.tax }, true);
                        showToast(
                          `배당 설정 변경: ${r.reinvest ? '재투자' : '미재투자'} · ${
                            r.tax ? '15.4% 원천징수' : '세전'
                          }`,
                        );
                      }}
                      className={`border-b border-slate-100 transition dark:border-slate-800 ${
                        r.isCurrent
                          ? 'bg-blue-50/75 font-bold dark:bg-sky-950/40'
                          : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 px-2 py-2 whitespace-nowrap ${
                          r.isCurrent
                            ? 'bg-blue-50/90 text-blue-700 dark:bg-sky-950/60 dark:text-sky-300'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className={r.isCurrent ? '' : 'font-semibold'}>
                          {r.title}
                          {r.isCurrent ? ' ✓' : ''}
                        </div>
                        <div className="text-[10px] font-normal text-slate-400">{r.sub}</div>
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap font-semibold">
                        {fmtMan(val, false)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right whitespace-nowrap ${
                          r.isCurrent
                            ? 'text-slate-400'
                            : diff >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {r.isCurrent ? '현재 선택' : `${diff >= 0 ? '+' : ''}${fmtMan(diff, false)}`}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{fmtMan(divP, false)}</td>
                      <td
                        className={`px-2 py-2 text-right whitespace-nowrap ${
                          divT > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {divT > 0 ? `-${fmtMan(divT, false)}` : '0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
