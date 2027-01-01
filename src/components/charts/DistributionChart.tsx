import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan } from '../../utils/format';
import { ChartCanvas, getChartThemeColors } from './ChartCanvas';

export function DistributionChart({ compact = false }: { compact?: boolean }) {
  const { lastSim, state, viewMode, darkMode } = useSimulator();

  const config = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!lastSim) return null;
    const { M, T, finalsSorted: arr } = lastSim;
    const isReal = viewMode === 'real';
    const tc = getChartThemeColors(darkMode);
    const sc = isReal ? 1 / M.inflF[T] : 1;
    const targetCmp = isReal ? state.targetReal : state.targetReal * M.inflF[T];

    const lo = arr[Math.floor(arr.length * 0.01)] * sc;
    const hi = Math.max(lo + 1000, arr[Math.floor(arr.length * 0.98)] * sc);
    const bins = 18;
    const step = (hi - lo) / bins;
    const counts = new Array<number>(bins).fill(0);
    const labels: string[] = [];
    const colors: string[] = [];
    const hitColor = darkMode ? '#38bdf8' : '#2563eb';
    const missColor = darkMode ? 'rgba(148,163,184,0.38)' : 'rgba(148,163,184,0.55)';

    for (let b = 0; b < bins; b++) {
      const mid = lo + (b + 0.5) * step;
      labels.push(fmtAxisMan(mid));
      colors.push(mid >= targetCmp ? hitColor : missColor);
    }
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i] * sc;
      const b = Math.max(0, Math.min(bins - 1, Math.floor((v - lo) / step)));
      counts[b]++;
    }
    const pcts = counts.map((c) => +((c / arr.length) * 100).toFixed(1));

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '시나리오 비중 (%)',
            data: pcts,
            backgroundColor: colors,
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
          x: {
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, maxRotation: 45 },
            grid: { display: false },
          },
          y: {
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, callback: (v) => `${v}%` },
            grid: { color: tc.grid },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (it) => `시나리오 비중: ${it.parsed.y}%` } },
        },
      },
    };
  }, [lastSim, state.targetReal, viewMode, darkMode, compact]);

  if (!config) return null;
  return (
    <div className="space-y-2">
      <div className={`relative w-full ${compact ? 'h-[230px]' : 'h-[240px] sm:h-[290px]'}`}>
        <ChartCanvas config={config} />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        막대 색상이 강조된 구간은 설정한 <b>목표 순자산 이상</b>을 달성한 시나리오입니다.
      </p>
    </div>
  );
}
