import { useMemo, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { calcSeriesStats, getPortfolioHistoricalSeries } from '../../data/historicalDb';
import { useSimulator } from '../../state/SimulatorContext';
import type { RawViewId } from '../../types/simulator';
import { fmtPct, heatCellBg } from '../../utils/format';
import { RawGrowthChart } from '../charts/RawGrowthChart';

export function RawDataSheet({ compact = false }: { compact?: boolean }) {
  const {
    activeDB,
    state,
    darkMode,
    downloadAnnualCsv,
    downloadMonthlyCsv,
    uploadCustomCsv,
    revertBuiltinDB,
  } = useSimulator();

  const [rawView, setRawView] = useState<RawViewId>('annual');
  const [regime, setRegime] = useState<'all' | 'gfc' | 'covid' | 'bear22' | 'down'>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [numFmt, setNumFmt] = useState<'pct' | 'dec'>('pct');
  const [logScale, setLogScale] = useState(false);

  const computed = useMemo(() => {
    const keys = Object.keys(activeDB.series);
    const portArr = getPortfolioHistoricalSeries(activeDB, state);
    const portStats = calcSeriesStats(portArr, activeDB.dates);
    const cols = [
      { key: '__PORT__', label: '★ 내 포트폴리오', series: portArr, stats: portStats, isPort: true },
      ...keys.map((k) => ({
        key: k,
        label: activeDB.labels[k] || k,
        series: activeDB.series[k],
        stats: calcSeriesStats(activeDB.series[k], activeDB.dates),
        isPort: false,
      })),
    ];
    return { cols, yrs: portStats.years };
  }, [activeDB, state.topWeights, state.usWeights]);

  const effectiveYearFilter =
    yearFilter === 'all' || computed.yrs.includes(yearFilter) ? yearFilter : 'all';

  const monthlyFiltered = useMemo(() => {
    const idxs: number[] = [];
    const portSeries = computed.cols[0].series;
    for (let i = 0; i < activeDB.dates.length; i++) {
      const d = activeDB.dates[i];
      if (effectiveYearFilter !== 'all' && !d.startsWith(effectiveYearFilter)) continue;
      if (regime === 'gfc' && (d < '2007-10' || d > '2009-03')) continue;
      if (regime === 'covid' && (d < '2020-01' || d > '2020-12')) continue;
      if (regime === 'bear22' && (d < '2022-01' || d > '2022-12')) continue;
      if (regime === 'down' && portSeries[i] >= 0) continue;
      idxs.push(i);
    }

    let cumPort = 1;
    let cumSp = 1;
    idxs.forEach((i) => {
      cumPort *= 1 + portSeries[i];
      if (activeDB.series.SP500) cumSp *= 1 + activeDB.series.SP500[i];
    });
    if (sortDir === 'desc') idxs.reverse();
    return { idxs, cumPort, cumSp };
  }, [activeDB, computed.cols, effectiveYearFilter, regime, sortDir]);

  const cellText = (r: number) =>
    numFmt === 'dec' ? `${r >= 0 ? '+' : ''}${r.toFixed(4)}` : fmtPct(r, 2, true);

  return (
    <div className="space-y-4">
      {/* Header & CSV Controls */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                역사적 수익률 로데이터 시트
              </h2>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-sky-950 dark:text-sky-300 tabular">
                {activeDB.dates[0]} ~ {activeDB.dates[activeDB.dates.length - 1]} ({activeDB.dates.length}개월)
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              모드 B(역사적 부트스트랩) 시뮬레이션에 사용되는 자산별 수익률 원본 데이터와{' '}
              <b>현재 설정된 내 포트폴리오의 과거 백테스트 수익률</b>을 함께 보여줍니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={downloadAnnualCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>연도별 CSV</span>
            </button>
            <button
              type="button"
              onClick={downloadMonthlyCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>월간 CSV</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400">
              <Upload className="h-3.5 w-3.5" />
              <span>커스텀 CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadCustomCsv(f);
                  e.target.value = '';
                }}
              />
            </label>
            {activeDB.id !== 'builtin' && (
              <button
                type="button"
                onClick={revertBuiltinDB}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>내장 복귀</span>
              </button>
            )}
          </div>
        </div>

        {activeDB.id === 'builtin' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <b>데이터 구성 안내:</b> 내장 시계열(2005–2024, 240개월)은 각 자산의{' '}
            <b>연도별 실제 총수익률(배당 포함 근사치)</b>을 앵커로 고정하고, 2008 금융위기·2020 코로나·2022
            긴축 하락장 등 주요 충격 월의 시장 변동과 자산별 베타·고유변동성을 결합해 복리 누적 수익률이 연간
            수익률과 정확히 일치하도록 구성한 데이터입니다. 상장 이전 구간(SCHD, SOXX)은 추종 지수로 보간되었습니다.
          </div>
        )}
      </section>

      {/* Asset Summary Stats Table */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            자산군별 핵심 역사 통계 요약 (전체 기간)
          </h3>
          <span className="text-[11px] text-slate-400">
            ★ 첫 열은 현재 포트폴리오 비중 매월 리밸런싱 기준
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <th className="sticky left-0 z-10 bg-slate-50 px-2.5 py-2 text-left whitespace-nowrap dark:bg-slate-800">
                  지표
                </th>
                {computed.cols.map((c) => (
                  <th
                    key={c.key}
                    className={`px-2.5 py-2 text-right whitespace-nowrap ${
                      c.isPort ? 'bg-blue-50 text-blue-700 dark:bg-sky-950/60 dark:text-sky-300' : ''
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['누적 성장 배수', (c: (typeof computed.cols)[number]) => `${c.stats.mult.toFixed(2)}배`],
                  ['연복리 (CAGR)', (c: (typeof computed.cols)[number]) => fmtPct(c.stats.cagr, 2, true)],
                  ['연 변동성 (σ)', (c: (typeof computed.cols)[number]) => fmtPct(c.stats.vol, 1)],
                  [
                    '최대낙폭 (MDD)',
                    (c: (typeof computed.cols)[number]) => (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {fmtPct(c.stats.mdd, 1)}
                      </span>
                    ),
                  ],
                  [
                    '최고의 해',
                    (c: (typeof computed.cols)[number]) => (
                      <>
                        {fmtPct(c.stats.bestY, 1, true)}{' '}
                        <span className="text-[10px] text-slate-400">({c.stats.bestYLabel})</span>
                      </>
                    ),
                  ],
                  [
                    '최악의 해',
                    (c: (typeof computed.cols)[number]) => (
                      <>
                        <span className="text-rose-600 dark:text-rose-400">{fmtPct(c.stats.worstY, 1)}</span>{' '}
                        <span className="text-[10px] text-slate-400">({c.stats.worstYLabel})</span>
                      </>
                    ),
                  ],
                  ['최악의 1개월', (c: (typeof computed.cols)[number]) => fmtPct(c.stats.worstM, 1)],
                  ['양(+)의 월 승률', (c: (typeof computed.cols)[number]) => fmtPct(c.stats.winRate, 0)],
                ] as const
              ).map(([rowName, renderCell]) => (
                <tr
                  key={rowName}
                  className="border-b border-slate-100 hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/40"
                >
                  <td className="sticky left-0 z-10 bg-white px-2.5 py-1.5 font-semibold whitespace-nowrap dark:bg-slate-900">
                    {rowName}
                  </td>
                  {computed.cols.map((c) => (
                    <td
                      key={c.key}
                      className={`px-2.5 py-1.5 text-right whitespace-nowrap ${
                        c.isPort ? 'bg-blue-50/40 font-bold dark:bg-sky-950/30' : ''
                      }`}
                    >
                      {renderCell(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sub-Views */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                ['annual', '연도별 히트맵 (20년)'],
                ['monthly', '월간 로데이터 (240개월)'],
                ['growth', '1,000만 원 누적 백테스트'],
              ] as Array<[RawViewId, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRawView(id)}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  rawView === id
                    ? 'bg-blue-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {rawView === 'monthly' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={regime}
                onChange={(e) => setRegime(e.target.value as typeof regime)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">전체 구간</option>
                <option value="gfc">2008 금융위기 (2007.10~2009.03)</option>
                <option value="covid">2020 코로나 팬데믹</option>
                <option value="bear22">2022 금리인상 하락장</option>
                <option value="down">내 포트폴리오 하락월(-)</option>
              </select>
              <select
                value={effectiveYearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">
                  전체 연도 ({computed.yrs[0]}~{computed.yrs[computed.yrs.length - 1]})
                </option>
                {computed.yrs.map((y) => (
                  <option key={y} value={y}>
                    {y}년
                  </option>
                ))}
              </select>
              <select
                value={sortDir}
                onChange={(e) => setSortDir(e.target.value as 'asc' | 'desc')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="asc">과거 → 최신순</option>
                <option value="desc">최신 → 과거순</option>
              </select>
              <select
                value={numFmt}
                onChange={(e) => setNumFmt(e.target.value as 'pct' | 'dec')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="pct">퍼센트 (%)</option>
                <option value="dec">소수 (0.0123)</option>
              </select>
            </div>
          )}

          {rawView === 'growth' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={logScale}
                onChange={(e) => setLogScale(e.target.checked)}
                className="accent-blue-600 dark:accent-sky-400"
              />
              <span className="font-medium">로그 스케일(Log) 보기</span>
            </label>
          )}
        </div>

        {rawView === 'annual' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left dark:bg-slate-800">
                    연도
                  </th>
                  {computed.cols.map((c) => (
                    <th
                      key={c.key}
                      className={`px-2.5 py-2 text-right whitespace-nowrap ${
                        c.isPort ? 'text-blue-700 dark:text-sky-300' : ''
                      }`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {computed.yrs.map((yr) => (
                  <tr key={yr} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-bold whitespace-nowrap dark:bg-slate-900">
                      {yr}년
                    </td>
                    {computed.cols.map((c) => {
                      const r = c.stats.annualMap[yr] ?? 0;
                      return (
                        <td
                          key={c.key}
                          style={{ backgroundColor: heatCellBg(r, darkMode, 0.45) }}
                          className={`px-2.5 py-1.5 text-right whitespace-nowrap ${
                            c.isPort ? 'font-extrabold' : 'font-medium'
                          } ${r < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-100'}`}
                        >
                          {fmtPct(r, 1, true)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rawView === 'monthly' && (
          <div className="space-y-2.5">
            <div className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200 tabular">
              조회된 월수: <b>{monthlyFiltered.idxs.length}개월</b> · 선택 구간 누적 수익률 — ★ 내
              포트폴리오:{' '}
              <b
                className={
                  monthlyFiltered.cumPort - 1 >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {fmtPct(monthlyFiltered.cumPort - 1, 2, true)}
              </b>
              {activeDB.series.SP500 && (
                <>
                  {' '}
                  · S&amp;P 500: <b>{fmtPct(monthlyFiltered.cumSp - 1, 2, true)}</b>
                </>
              )}
            </div>
            <div className="max-h-[520px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs tabular border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                  <tr>
                    <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2 text-left whitespace-nowrap dark:bg-slate-800">
                      연-월
                    </th>
                    {computed.cols.map((c) => (
                      <th
                        key={c.key}
                        className={`px-2.5 py-2 text-right whitespace-nowrap ${
                          c.isPort ? 'text-blue-700 dark:text-sky-300' : ''
                        }`}
                      >
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {monthlyFiltered.idxs.map((i) => (
                    <tr
                      key={activeDB.dates[i]}
                      className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-mono font-semibold whitespace-nowrap dark:bg-slate-900">
                        {activeDB.dates[i]}
                      </td>
                      {computed.cols.map((c) => {
                        const r = c.series[i];
                        return (
                          <td
                            key={c.key}
                            style={{ backgroundColor: heatCellBg(r, darkMode, 0.16) }}
                            className={`px-2.5 py-1.5 text-right whitespace-nowrap ${
                              c.isPort ? 'font-bold' : ''
                            } ${r < 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}
                          >
                            {cellText(r)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {rawView === 'growth' && (
          <RawGrowthChart
            dates={activeDB.dates}
            cols={computed.cols}
            logScale={logScale}
            compact={compact}
          />
        )}
      </section>
    </div>
  );
}
