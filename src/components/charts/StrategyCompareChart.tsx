import { useMemo } from 'react';
import type { ChartConfiguration, ChartDataset } from 'chart.js/auto';
import { useSimulator } from '../../state/SimulatorContext';
import type { StrategyCurveSeries } from '../../types/simulator';
import { fmtAxisMan, fmtAxisYear, fmtMan, fmtYearWithAge } from '../../utils/format';
import { ChartCanvas, createPlotFramePlugin, getChartThemeColors } from './ChartCanvas';

export const COMPARE_PALETTE_LIGHT = ['#2563eb', '#059669', '#d97706'] as const;
export const COMPARE_PALETTE_DARK = ['#38bdf8', '#34d399', '#fbbf24'] as const;

interface StrategyCompareChartProps {
  curves: readonly StrategyCurveSeries[];
  showP10: boolean;
  compact?: boolean;
}

export function StrategyCompareChart({
  curves,
  showP10,
  compact = false,
}: StrategyCompareChartProps) {
  const { state, viewMode, darkMode } = useSimulator();

  const config = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!curves.length) return null;
    const Y = curves[0].p50Real.length - 1;
    if (Y <= 0) return null;
    const isReal = viewMode === 'real';
    const tc = getChartThemeColors(darkMode);
    const palette = darkMode ? COMPARE_PALETTE_DARK : COMPARE_PALETTE_LIGHT;

    const datasets: ChartDataset<'line', Array<{ x: number; y: number }>>[] = [];
    let presetIdx = 0;

    for (const c of curves) {
      const color = c.isCurrent
        ? darkMode
          ? '#94a3b8'
          : '#475569'
        : palette[presetIdx++ % palette.length];
      const p50Arr = isReal ? c.p50Real : c.p50Nom;
      const p10Arr = isReal ? c.p10Real : c.p10Nom;

      datasets.push({
        label: c.isCurrent ? `★ ${c.shortName} (중앙값)` : `${c.shortName} (중앙값)`,
        data: Array.from({ length: Y + 1 }, (_, y) => ({ x: y, y: p50Arr[y] })),
        borderColor: color,
        borderDash: c.isCurrent ? [5, 3] : undefined,
        borderWidth: c.isCurrent ? 2.2 : 2.6,
        pointRadius: 0,
        fill: false,
        tension: 0.16,
      });

      if (showP10) {
        datasets.push({
          label: `${c.shortName} (하위 10%)`,
          data: Array.from({ length: Y + 1 }, (_, y) => ({ x: y, y: p10Arr[y] })),
          borderColor: color,
          borderDash: [2, 3],
          borderWidth: 1.4,
          pointRadius: 0,
          fill: false,
          tension: 0.16,
        });
      }
    }

    // Target line
    const targetPts = Array.from({ length: Y + 1 }, (_, y) => ({
      x: y,
      y: isReal ? state.targetReal : state.targetReal * Math.pow(1 + state.inflation, y),
    }));
    datasets.push({
      label: '목표 순자산',
      data: targetPts,
      borderColor: '#f97316',
      borderDash: [6, 4],
      borderWidth: 1.6,
      pointRadius: 0,
      fill: false,
    });

    return {
      type: 'line',
      data: { datasets },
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
              stepSize: Y > 30 ? 5 : Y > 15 ? 4 : 2,
              callback: (v) => fmtAxisYear(Number(v), state.currentAge, compact),
            },
            grid: { color: tc.grid },
          },
          y: {
            border: { display: true, color: tc.border, width: 1.25 },
            ticks: {
              color: tc.text,
              font: { size: compact ? 10 : 11, weight: 600 },
              callback: (v) => fmtAxisMan(Number(v)),
            },
            grid: { color: tc.grid },
          },
        },
        plugins: {
          legend: {
            labels: {
              color: tc.text,
              boxWidth: 10,
              font: { size: compact ? 10 : 11 },
              padding: compact ? 7 : 10,
            },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const yr = Math.round(items[0]?.parsed.x ?? 0);
                return fmtYearWithAge(yr, state.currentAge, false);
              },
              label: (it) => `${it.dataset.label}: ${fmtMan(it.parsed.y ?? 0)}`,
            },
          },
        },
      },
    };
  }, [
    curves,
    showP10,
    compact,
    viewMode,
    darkMode,
    state.targetReal,
    state.inflation,
    state.currentAge,
  ]);

  if (!config) return null;

  return (
    <div className={`relative w-full ${compact ? 'h-[220px]' : 'h-[260px]'}`}>
      <ChartCanvas config={config} />
    </div>
  );
}
