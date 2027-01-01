import { useMemo } from 'react';
import type { ChartConfiguration, ChartDataset } from 'chart.js/auto';
import { TOP_GROUPS } from '../../data/assets';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtAxisYear, fmtMan, fmtYearWithAge } from '../../utils/format';
import { ChartCanvas, getChartThemeColors } from './ChartCanvas';

export function StackAssetChart({ compact = false }: { compact?: boolean }) {
  const { state, lastSim, viewMode, darkMode } = useSimulator();

  const finalItems = useMemo(() => {
    if (!lastSim) return [];
    const { M, T, medDetail: d } = lastSim;
    const sc = viewMode === 'real' ? 1 / M.inflF[T] : 1;
    return [
      { label: '미국 주식', val: d.us[T] * sc, color: TOP_GROUPS[0].color },
      { label: '한국 주식', val: d.kr[T] * sc, color: TOP_GROUPS[1].color },
      { label: '미국 장기채', val: d.lt[T] * sc, color: TOP_GROUPS[2].color },
      { label: '미국 단기채', val: d.st[T] * sc, color: TOP_GROUPS[3].color },
      { label: '현금 · 예금', val: d.cash[T] * sc, color: TOP_GROUPS[4].color },
    ].filter((x) => x.val > 0.5);
  }, [lastSim, viewMode]);

  const config = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!lastSim) return null;
    const { M, T, medDetail: d } = lastSim;
    const Y = M.Y;
    const isReal = viewMode === 'real';
    const tc = getChartThemeColors(darkMode);
    const mk = (arr: Float64Array, sign = 1) =>
      Array.from({ length: T + 1 }, (_, t) => ({
        x: t / 12,
        y: sign * (isReal ? arr[t] / M.inflF[t] : arr[t]),
      }));
    const layer = (
      label: string,
      arr: Float64Array,
      color: string,
      fill: string,
    ): ChartDataset<'line', Array<{ x: number; y: number }>> => ({
      label,
      data: mk(arr),
      borderColor: color,
      backgroundColor: `${color}B5`,
      fill,
      stack: 'assets',
      pointRadius: 0,
      borderWidth: 1,
      tension: 0.12,
    });

    const ds = [
      layer('미국 주식', d.us, TOP_GROUPS[0].color, 'origin'),
      layer('한국 주식', d.kr, TOP_GROUPS[1].color, '-1'),
      layer('미국 장기채(TLT)', d.lt, TOP_GROUPS[2].color, '-1'),
      layer('미국 단기채(SGOV)', d.st, TOP_GROUPS[3].color, '-1'),
      layer('현금 · 예금', d.cash, TOP_GROUPS[4].color, '-1'),
    ];
    if (d.debt.some((v) => v > 1)) {
      ds.push({
        label: '일시 부족 차입금(-)',
        data: mk(d.debt, -1),
        borderColor: '#e11d48',
        backgroundColor: '#e11d48B0',
        fill: 'origin',
        stack: 'debt',
        pointRadius: 0,
        borderWidth: 1,
      });
    }

    return {
      type: 'line',
      data: { datasets: ds },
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
            ticks: {
              color: tc.text,
              font: { size: compact ? 10 : 11 },
              stepSize: Y > 15 ? 5 : 2,
              callback: (v) => fmtAxisYear(Number(v), state.currentAge, compact),
            },
            grid: { color: tc.grid },
          },
          y: {
            stacked: true,
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, callback: (v) => fmtAxisMan(Number(v)) },
            grid: { color: tc.grid },
          },
        },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 10, font: { size: compact ? 10 : 11 } } },
          tooltip: {
            callbacks: {
              title: (items) => {
                const x = items[0]?.parsed.x ?? 0;
                const m = Math.round(x * 12);
                if (m === 0) return fmtYearWithAge(0, state.currentAge, false);
                const yr = Math.floor((m - 1) / 12) + 1;
                return fmtYearWithAge(yr, state.currentAge, false);
              },
              label: (it) => `${it.dataset.label}: ${fmtMan(it.parsed.y ?? 0)}`,
            },
          },
        },
      },
    };
  }, [lastSim, viewMode, darkMode, compact, state.currentAge]);

  if (!config) return null;
  return (
    <div className="space-y-2.5">
      <div className={`relative w-full ${compact ? 'h-[220px]' : 'h-[230px] sm:h-[290px]'}`}>
        <ChartCanvas config={config} />
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs tabular">
        {finalItems.map((it) => (
          <span
            key={it.label}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: it.color }} />
            <span className="text-slate-600 dark:text-slate-300">{it.label}</span>
            <b className="text-slate-900 dark:text-slate-100">{fmtMan(it.val)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
