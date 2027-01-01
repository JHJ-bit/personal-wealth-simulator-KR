import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { TOP_GROUPS } from '../../data/assets';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtAxisYear, fmtMan, fmtYearWithAge } from '../../utils/format';
import { ChartCanvas, createPlotFramePlugin, getChartThemeColors } from './ChartCanvas';

export function DividendChart({ compact = false }: { compact?: boolean }) {
  const { state, lastSim, viewMode, divViewMode, setDivViewMode, darkMode } = useSimulator();
  const [isWide, setIsWide] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );

  useEffect(() => {
    const onResize = () => setIsWide(window.innerWidth >= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const computed = useMemo(() => {
    if (!lastSim) return null;
    const { M, medDetail: d } = lastSim;
    const Y = M.Y;
    const isReal = viewMode === 'real';
    const isCum = divViewMode === 'cum';
    const groups: Array<[string, Float64Array, string]> = [
      ['미국 주식', d.divUs, TOP_GROUPS[0].color],
      ['한국 주식', d.divKr, TOP_GROUPS[1].color],
      ['미국 장기채(TLT)', d.divLt, TOP_GROUPS[2].color],
      ['미국 단기채(SGOV)', d.divSt, TOP_GROUPS[3].color],
      ['현금 · 예금', d.divCash, TOP_GROUPS[4].color],
    ];

    let yr1Total = 0;
    let yrEndTotal = 0;
    let cumTotal = 0;
    groups.forEach(([, arr]) => {
      for (let t = 1; t <= 12 && t <= M.T; t++) yr1Total += isReal ? arr[t] / M.inflF[t] : arr[t];
      for (let t = (Y - 1) * 12 + 1; t <= M.T; t++) yrEndTotal += isReal ? arr[t] / M.inflF[t] : arr[t];
      for (let t = 1; t <= M.T; t++) cumTotal += isReal ? arr[t] / M.inflF[t] : arr[t];
    });

    const tc = getChartThemeColors(darkMode);
    const seriesByGroup = groups.map(([label, arr, color]) => {
      const pts = new Array<{ x: number; y: number }>(Y + 1);
      pts[0] = { x: 0, y: 0 };
      let cum = 0;
      for (let y = 1; y <= Y; y++) {
        let yrSum = 0;
        for (let m = 1; m <= 12; m++) {
          const t = (y - 1) * 12 + m;
          yrSum += isReal ? arr[t] / M.inflF[t] : arr[t];
        }
        cum += yrSum;
        pts[y] = { x: y, y: isCum ? cum : yrSum };
      }
      return { label, pts, color };
    });

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: {
        datasets: seriesByGroup.map((g, idx) => ({
          label: g.label,
          data: g.pts,
          borderColor: g.color,
          backgroundColor: `${g.color}B5`,
          fill: idx === 0 ? 'origin' : '-1',
          stack: 'div',
          pointRadius: 0,
          borderWidth: 1,
          tension: 0.15,
        })),
      },
      plugins: [createPlotFramePlugin(darkMode)],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: Y,
            border: { display: true, color: tc.border, width: 1.25 },
            ticks: {
              color: tc.text,
              font: { size: compact ? 10 : 11, weight: 600 },
              stepSize: Y > 15 ? 5 : 2,
              callback: (v) => fmtAxisYear(Number(v), state.currentAge, compact),
            },
            grid: { color: tc.grid, tickColor: tc.border, tickLength: 5 },
          },
          y: {
            stacked: true,
            position: 'left',
            border: { display: true, color: tc.border, width: 1.25 },
            ticks: { color: tc.text, font: { size: compact ? 10 : 11, weight: 600 }, padding: compact ? 4 : 6, callback: (v) => fmtAxisMan(Number(v)) },
            grid: { color: tc.grid, tickColor: tc.border, tickLength: 6 },
          },
          yRight: {
            type: 'linear',
            stacked: true,
            position: 'right',
            display: !compact && isWide,
            border: { display: true, color: tc.border, width: 1.25 },
            grid: { drawOnChartArea: false, tickColor: tc.border, tickLength: 6 },
            ticks: { color: tc.text, font: { size: 11, weight: 600 }, padding: 6, callback: (v) => fmtAxisMan(Number(v)) },
            afterBuildTicks(axis) {
              const left = axis.chart.scales.y;
              if (!left) return;
              axis.min = left.min;
              axis.max = left.max;
              axis.ticks = left.ticks.map((t) => ({ value: t.value }));
            },
          },
        },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 10, font: { size: compact ? 10 : 11 } } },
          tooltip: {
            callbacks: {
              title: (items) => {
                const yr = Math.round(items[0]?.parsed.x ?? 0);
                if (yr === 0) return fmtYearWithAge(0, state.currentAge, false);
                return `${fmtYearWithAge(yr, state.currentAge, false)} (${isCum ? '누적 배당' : '연간 배당'})`;
              },
              label: (it) => {
                const v = it.parsed.y ?? 0;
                return isCum
                  ? `${it.dataset.label}: ${fmtMan(v)}`
                  : `${it.dataset.label}: 연 ${fmtMan(v)} (월 ${fmtMan(v / 12, false)})`;
              },
              footer: (items) => {
                const tot = items.reduce((s, it) => s + (it.parsed.y ?? 0), 0);
                return isCum
                  ? `총 누적 배당: ${fmtMan(tot)}`
                  : `합계: 연 ${fmtMan(tot)} (월 ${fmtMan(tot / 12)})`;
              },
            },
          },
        },
      },
    };

    const subtitle = `${isReal ? '실질(현재가치)' : '명목 금액'} 기준 · ${M.divReinvest ? '재투자(복리)' : '현금 수령(미재투자)'} · ${M.divTax ? '15.4% 원천징수 후' : '세전'}`;
    return { Y, yr1Total, yrEndTotal, cumTotal, subtitle, config };
  }, [lastSim, viewMode, divViewMode, darkMode, compact, isWide, state.currentAge]);

  if (!computed) return null;

  return (
    <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            자산군별 배당 흐름 추이{' '}
            <span className="text-xs font-normal text-slate-400">(중앙값 경로)</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">{computed.subtitle}</p>
        </div>
        <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setDivViewMode('annual')}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              divViewMode === 'annual'
                ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            연간 배당금
          </button>
          <button
            type="button"
            onClick={() => setDivViewMode('cum')}
            className={`rounded-md px-2.5 py-1 font-semibold transition ${
              divViewMode === 'cum'
                ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-sky-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            누적 배당금
          </button>
        </div>
      </div>

      <div className={`relative w-full ${compact ? 'h-[210px]' : 'h-[220px] sm:h-[260px]'}`}>
        <ChartCanvas config={computed.config} />
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs tabular">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800">
          <span>1년차 연 배당:</span>
          <b>
            연 {fmtMan(computed.yr1Total, false)} (월 {fmtMan(computed.yr1Total / 12, false)})
          </b>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
          <span>{computed.Y}년차 연 배당:</span>
          <b>
            연 {fmtMan(computed.yrEndTotal, false)} (월 {fmtMan(computed.yrEndTotal / 12, false)})
          </b>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          <span>{computed.Y}년 누적 배당:</span>
          <b>{fmtMan(computed.cumTotal)}</b>
        </span>
      </div>
    </div>
  );
}
