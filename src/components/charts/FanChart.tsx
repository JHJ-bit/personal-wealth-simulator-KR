import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration, ChartDataset } from 'chart.js/auto';
import { HOUSEHOLD_BENCHMARK_MAN } from '../../data/assets';
import { useSimulator } from '../../state/SimulatorContext';
import { fmtAxisMan, fmtAxisYear, fmtMan, fmtYearWithAge } from '../../utils/format';
import { ChartCanvas, createPlotFramePlugin, getChartThemeColors } from './ChartCanvas';

export function FanChart({ compact = false }: { compact?: boolean }) {
  const { state, lastSim, lastBaseSim, pinnedSnap, viewMode, darkMode } = useSimulator();
  const [isWide, setIsWide] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );

  useEffect(() => {
    const onResize = () => setIsWide(window.innerWidth >= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const config = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!lastSim) return null;
    const R = lastSim;
    const M = R.M;
    const T = R.T;
    const Y = M.Y;
    const isReal = viewMode === 'real';
    const hasAge =
      typeof state.currentAge === 'number' && isFinite(state.currentAge) && state.currentAge > 0;
    const tc = getChartThemeColors(darkMode);
    const primary = darkMode ? '#38bdf8' : '#2563eb';
    const bandFillOuter = darkMode ? 'rgba(56,189,248,0.12)' : 'rgba(37,99,235,0.10)';
    const bandStrokeOuter = darkMode ? 'rgba(56,189,248,0.35)' : 'rgba(37,99,235,0.34)';
    const bandFillInner = darkMode ? 'rgba(56,189,248,0.22)' : 'rgba(37,99,235,0.20)';
    const bandStrokeInner = darkMode ? 'rgba(56,189,248,0.52)' : 'rgba(37,99,235,0.48)';

    const toPts = (arr: Float64Array, inflArr: Float64Array) => {
      const pts = new Array(T + 1);
      for (let t = 0; t <= T; t++) pts[t] = { x: t / 12, y: isReal ? arr[t] / inflArr[t] : arr[t] };
      return pts;
    };

    const benchPts = Array.from({ length: T + 1 }, (_, t) => ({
      x: t / 12,
      y: isReal ? HOUSEHOLD_BENCHMARK_MAN : HOUSEHOLD_BENCHMARK_MAN * M.inflF[t],
    }));

    const datasets: ChartDataset<'line', Array<{ x: number; y: number }>>[] = [
      { label: '하위 10%', data: toPts(R.pct.p10, M.inflF), borderColor: bandStrokeOuter, borderWidth: 1, pointRadius: 0, fill: false, tension: 0.15 },
      { label: '10~90% 밴드', data: toPts(R.pct.p90, M.inflF), borderColor: bandStrokeOuter, backgroundColor: bandFillOuter, borderWidth: 1, pointRadius: 0, fill: 0, tension: 0.15 },
      { label: '하위 25%', data: toPts(R.pct.p25, M.inflF), borderColor: bandStrokeInner, borderWidth: 1, pointRadius: 0, fill: false, tension: 0.15 },
      { label: '25~75% 밴드', data: toPts(R.pct.p75, M.inflF), borderColor: bandStrokeInner, backgroundColor: bandFillInner, borderWidth: 1, pointRadius: 0, fill: 2, tension: 0.15 },
      { label: '중앙값 (50%)', data: toPts(R.pct.p50, M.inflF), borderColor: primary, borderWidth: 2.6, pointRadius: 0, fill: false, tension: 0.15 },
      { label: '가구 평균 (4.98억)', data: benchPts, borderColor: '#f97316', borderDash: [6, 4], borderWidth: 1.6, pointRadius: 0, fill: false },
    ];

    if (lastBaseSim) {
      datasets.push({
        label: '정상 시나리오 중앙값',
        data: toPts(lastBaseSim.pct.p50, lastBaseSim.M.inflF),
        borderColor: '#94a3b8',
        borderDash: [4, 4],
        borderWidth: 2,
        pointRadius: 0,
        fill: false,
        tension: 0.15,
      });
    }

    if (pinnedSnap && pinnedSnap.T === T) {
      const pArr = isReal ? pinnedSnap.p50Real : pinnedSnap.p50Nom;
      datasets.push({
        label: `기준선 (${pinnedSnap.label})`,
        data: Array.from({ length: T + 1 }, (_, t) => ({ x: t / 12, y: pArr[t] })),
        borderColor: '#10b981',
        borderDash: [3, 3],
        borderWidth: 2.2,
        pointRadius: 0,
        fill: false,
        tension: 0.15,
      });
    }

    const showRightAxis = !compact && isWide;
    const xStep = Y > 30 ? 5 : Y > 15 ? (compact || hasAge ? 5 : 2) : compact || hasAge ? 2 : 1;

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
              stepSize: xStep,
              callback: (v) => fmtAxisYear(Number(v), state.currentAge, compact),
            },
            grid: { color: tc.grid, tickColor: tc.border, tickLength: 6 },
          },
          y: {
            position: 'left',
            border: { display: true, color: tc.border, width: 1.25 },
            ticks: {
              color: tc.text,
              font: { size: compact ? 10 : 12, weight: 600 },
              padding: compact ? 4 : 6,
              callback: (v) => fmtAxisMan(Number(v)),
            },
            grid: { color: tc.grid, tickColor: tc.border, tickLength: 7, tickWidth: 1.25 },
          },
          yRight: {
            type: 'linear',
            position: 'right',
            display: showRightAxis,
            border: { display: true, color: tc.border, width: 1.25 },
            grid: { drawOnChartArea: false, tickColor: tc.border, tickLength: 7, tickWidth: 1.25 },
            ticks: {
              color: tc.text,
              font: { size: 12, weight: 600 },
              padding: 6,
              callback: (v) => fmtAxisMan(Number(v)),
            },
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
          legend: {
            labels: {
              color: tc.text,
              boxWidth: compact ? 10 : 12,
              font: { size: compact ? 10 : 11 },
              padding: compact ? 8 : 12,
              filter: (item) => item.datasetIndex !== 0 && item.datasetIndex !== 2,
            },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const x = items[0]?.parsed.x ?? 0;
                const m = Math.round(x * 12);
                if (m === 0) return fmtYearWithAge(0, state.currentAge, false);
                const yr = Math.floor((m - 1) / 12) + 1;
                const mo = ((m - 1) % 12) + 1;
                return `${fmtYearWithAge(yr, state.currentAge, false)} ${mo}월`;
              },
              label: (it) => `${it.dataset.label}: ${fmtMan(it.parsed.y ?? 0)}`,
            },
          },
        },
      },
    };
  }, [lastSim, lastBaseSim, pinnedSnap, viewMode, darkMode, compact, isWide, state.currentAge]);

  if (!config) return null;
  return (
    <div className={`relative w-full ${compact ? 'h-[260px]' : 'h-[270px] sm:h-[360px]'}`}>
      <ChartCanvas config={config} />
    </div>
  );
}
