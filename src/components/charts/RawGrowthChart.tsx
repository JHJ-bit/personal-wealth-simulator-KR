import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtMan } from '../../utils/format';
import { ChartCanvas, getChartThemeColors } from './ChartCanvas';

export interface RawSeriesCol {
  key: string;
  label: string;
  series: Float64Array;
  isPort: boolean;
}

export function RawGrowthChart({
  dates,
  cols,
  logScale,
  compact = false,
}: {
  dates: string[];
  cols: RawSeriesCol[];
  logScale: boolean;
  compact?: boolean;
}) {
  const { darkMode } = useSimulator();

  const config = useMemo<ChartConfiguration<'line'>>(() => {
    const tc = getChartThemeColors(darkMode);
    const palette = [
      '#2563eb',
      darkMode ? '#94a3b8' : '#0f172a',
      '#0891b2',
      '#e11d48',
      '#059669',
      '#3b82f6',
      '#0284c7',
      '#0d9488',
      '#d97706',
      '#64748b',
    ];
    const labels = ['시작', ...dates];

    const datasets = cols.map((c, idx) => {
      const pts = [1000];
      let v = 1000;
      for (let i = 0; i < c.series.length; i++) {
        v *= 1 + c.series[i];
        pts.push(+v.toFixed(1));
      }
      return {
        label: c.label,
        data: pts,
        borderColor: c.isPort ? '#e11d48' : palette[idx % palette.length],
        borderWidth: c.isPort ? 3 : 1.5,
        borderDash: c.isPort ? [] : idx > 6 ? [4, 3] : [],
        pointRadius: 0,
        fill: false,
        tension: 0.1,
      };
    });

    return {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { color: tc.text, maxTicksLimit: compact ? 6 : 12 }, grid: { color: tc.grid } },
          y: {
            type: logScale ? 'logarithmic' : 'linear',
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, callback: (v) => fmtAxisMan(Number(v)) },
            grid: { color: tc.grid },
          },
        },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 10, font: { size: compact ? 10 : 11 } } },
          tooltip: { callbacks: { label: (it) => `${it.dataset.label}: ${fmtMan(it.parsed.y ?? 0)}` } },
        },
      },
    };
  }, [dates, cols, logScale, darkMode, compact]);

  return (
    <div className={`relative w-full ${compact ? 'h-[280px]' : 'h-[280px] sm:h-[400px]'}`}>
      <ChartCanvas config={config} />
    </div>
  );
}
