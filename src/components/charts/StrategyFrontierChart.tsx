import { useMemo } from 'react';
import type { ChartConfiguration, Plugin } from 'chart.js/auto';
import { useSimulator } from '../../state/SimulatorContext';
import type { StrategyEvalResult } from '../../types/simulator';
import { fmtMan, fmtPct } from '../../utils/format';
import { ChartCanvas, getChartThemeColors } from './ChartCanvas';

export type FrontierYAxisMode = 'return' | 'prob';

interface StrategyFrontierChartProps {
  evals: readonly StrategyEvalResult[];
  reqNominalCagr: number;
  userExpectedReturn?: number;
  compareIds?: readonly string[];
  yMode: FrontierYAxisMode;
  selectedId: string | null;
  onSelectStrategy: (id: string) => void;
  compact?: boolean;
}

function pointColor(pTarget: number | null, dark: boolean): string {
  if (pTarget === null) return dark ? '#64748b' : '#94a3b8';
  if (pTarget >= 0.7) return '#059669'; // emerald-600
  if (pTarget >= 0.5) return dark ? '#38bdf8' : '#2563eb'; // sky-400 / blue-600
  if (pTarget >= 0.3) return '#d97706'; // amber-600
  return '#e11d48'; // rose-600
}

function createRefLinesPlugin(
  lines: Array<{ yVal: number; label: string; color: string }>,
  dark: boolean,
): Plugin<'scatter'> {
  return {
    id: 'frontierRefLines',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      const yScale = scales.y;
      if (!chartArea || !yScale) return;

      ctx.save();
      const placedBoxes: Array<{ top: number; bottom: number }> = [];
      for (const line of lines) {
        const yPx = yScale.getPixelForValue(line.yVal);
        if (yPx < chartArea.top - 2 || yPx > chartArea.bottom + 2) continue;

        ctx.beginPath();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 1.6;
        ctx.moveTo(chartArea.left, yPx);
        ctx.lineTo(chartArea.right, yPx);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = 'bold 11px Pretendard, system-ui, sans-serif';
        const textW = ctx.measureText(line.label).width;
        const padX = 6;
        const boxH = 18;
        const boxX = chartArea.right - textW - padX * 2 - 4;

        let boxY = Math.max(chartArea.top + 2, yPx - boxH - 3);
        const collides = (candidateTop: number) =>
          placedBoxes.some(
            (b) => candidateTop < b.bottom + 2 && candidateTop + boxH > b.top - 2,
          );
        if (collides(boxY)) {
          const below = yPx + 4;
          if (below + boxH <= chartArea.bottom - 2 && !collides(below)) {
            boxY = below;
          } else {
            const shiftedUp = Math.max(
              chartArea.top + 2,
              Math.min(...placedBoxes.map((b) => b.top)) - boxH - 3,
            );
            boxY = shiftedUp;
          }
        }
        placedBoxes.push({ top: boxY, bottom: boxY + boxH });

        ctx.fillStyle = dark ? 'rgba(15,23,42,0.9)' : 'rgba(255,255,255,0.94)';
        ctx.fillRect(boxX, boxY, textW + padX * 2, boxH);
        ctx.fillStyle = line.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(line.label, boxX + padX, boxY + boxH / 2);
      }
      ctx.restore();
    },
  };
}

export function StrategyFrontierChart({
  evals,
  reqNominalCagr,
  userExpectedReturn,
  compareIds = [],
  yMode,
  selectedId,
  onSelectStrategy,
  compact = false,
}: StrategyFrontierChartProps) {
  const { darkMode, viewMode } = useSimulator();

  const config = useMemo<ChartConfiguration<'scatter'>>(() => {
    const tc = getChartThemeColors(darkMode);
    const presets = evals.filter((e) => !e.isCurrentPortfolio);
    const current = evals.find((e) => e.isCurrentPortfolio) ?? null;
    const compareSet = new Set(compareIds);

    const mapPoint = (e: StrategyEvalResult) => ({
      x: +(e.expectedSigma * 100).toFixed(2),
      y:
        yMode === 'return'
          ? +(e.expectedMu * 100).toFixed(2)
          : +(((e.pTarget ?? 0) * 100)).toFixed(1),
      evalItem: e,
    });

    const presetPts = presets.map(mapPoint);
    const currentPts = current ? [mapPoint(current)] : [];

    const yValues = [...presetPts, ...currentPts].map((p) => p.y);
    const reqPct = +(reqNominalCagr * 100).toFixed(2);
    const expPct =
      userExpectedReturn !== undefined ? +(userExpectedReturn * 100).toFixed(2) : null;
    const maxSigma = Math.max(25, ...[...presetPts, ...currentPts].map((p) => p.x)) + 2.5;

    const refValsForRange =
      yMode === 'return'
        ? [reqPct, ...(expPct !== null ? [Math.min(expPct, 25)] : [])]
        : [];
    const yMin =
      yMode === 'prob'
        ? 0
        : Math.max(0, Math.floor(Math.min(...yValues, ...refValsForRange) - 1.5));
    const yMax =
      yMode === 'prob'
        ? 100
        : Math.ceil(Math.max(...yValues, ...refValsForRange.map((v) => Math.min(v, 25))) + 2);

    const refLines =
      yMode === 'return'
        ? [
            {
              yVal: reqPct,
              label: `필요 연수익률 (명목 ${reqPct.toFixed(1)}%)`,
              color: darkMode ? '#fb923c' : '#ea580c',
            },
            ...(expPct !== null
              ? [
                  {
                    yVal: expPct,
                    label: `내 기대수익률 (${expPct.toFixed(1)}%)`,
                    color: darkMode ? '#38bdf8' : '#2563eb',
                  },
                ]
              : []),
          ]
        : [
            {
              yVal: 50,
              label: '50% 달성 기준선',
              color: darkMode ? '#38bdf8' : '#2563eb',
            },
            {
              yVal: 70,
              label: '70% 안정 달성선',
              color: '#059669',
            },
          ];

    return {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: '16개 프리셋 전략',
            data: presetPts as unknown as Array<{ x: number; y: number }>,
            backgroundColor: presetPts.map((p) => pointColor(p.evalItem.pTarget, darkMode)),
            borderColor: presetPts.map((p) => {
              const id = p.evalItem.preset.id;
              if (id === selectedId || compareSet.has(id)) {
                return darkMode ? '#f8fafc' : '#0f172a';
              }
              return 'rgba(255,255,255,0.85)';
            }),
            borderWidth: presetPts.map((p) => {
              const id = p.evalItem.preset.id;
              return id === selectedId || compareSet.has(id) ? 3 : 1.5;
            }),
            pointRadius: presetPts.map((p) => {
              const id = p.evalItem.preset.id;
              if (id === selectedId) return compact ? 9.5 : 11.5;
              if (compareSet.has(id)) return compact ? 8.5 : 10.5;
              return compact ? 6.5 : 8;
            }),
            pointHoverRadius: compact ? 9.5 : 11.5,
          },
          {
            label: '★ 현재 내 포트폴리오',
            data: currentPts as unknown as Array<{ x: number; y: number }>,
            pointStyle: 'star',
            backgroundColor: '#f59e0b',
            borderColor: darkMode ? '#fef3c7' : '#78350f',
            borderWidth: 2,
            pointRadius: compact ? 10 : 12,
            pointHoverRadius: compact ? 12 : 14,
          },
        ],
      },
      plugins: [createRefLinesPlugin(refLines, darkMode)],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        onClick(_evt, elements) {
          if (!elements.length) return;
          const el = elements[0];
          const ds = el.datasetIndex === 0 ? presetPts : currentPts;
          const picked = ds[el.index]?.evalItem;
          if (picked && !picked.isCurrentPortfolio) {
            onSelectStrategy(picked.preset.id);
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: Math.ceil(maxSigma),
            title: {
              display: true,
              text: '예상 연 변동성 σ (%) — 오른쪽일수록 큰 출렁임 감내 필요',
              color: tc.text,
              font: { size: compact ? 10 : 11, weight: 600 },
            },
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, callback: (v) => `${v}%` },
            grid: { color: tc.grid },
          },
          y: {
            type: 'linear',
            min: yMin,
            max: yMax,
            title: {
              display: true,
              text: yMode === 'return' ? '기대 연수익률 μ (%)' : '목표 달성 확률 (%)',
              color: tc.text,
              font: { size: compact ? 10 : 11, weight: 600 },
            },
            ticks: { color: tc.text, font: { size: compact ? 10 : 11 }, callback: (v) => `${v}%` },
            grid: { color: tc.grid },
          },
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const raw = items[0]?.raw as { evalItem?: StrategyEvalResult } | undefined;
                if (!raw?.evalItem) return '';
                return `${raw.evalItem.isCurrentPortfolio ? '★ ' : ''}${raw.evalItem.preset.name} (${raw.evalItem.preset.tierLabel})`;
              },
              label: (ctx) => {
                const raw = ctx.raw as { evalItem?: StrategyEvalResult } | undefined;
                const e = raw?.evalItem;
                if (!e) return '';
                const isReal = viewMode === 'real';
                const p50 = isReal ? e.p50Real : e.p50Nom;
                const lines = [
                  `기대수익(μ): ${fmtPct(e.expectedMu, 1, true)} (복리 ${fmtPct(e.expectedGeoMu, 1, true)})`,
                  `변동성(σ): ${fmtPct(e.expectedSigma, 1)} · 역사 MDD: ${fmtPct(e.histMdd, 1)}`,
                ];
                if (e.mcReady && e.pTarget !== null) {
                  lines.push(`목표 달성 확률: ${fmtPct(e.pTarget, 1)}`);
                }
                if (p50 !== null) {
                  lines.push(`예상 중앙값(${isReal ? '실질' : '명목'}): ${fmtMan(p50, false)}`);
                }
                return lines;
              },
            },
          },
        },
      },
    };
  }, [
    evals,
    reqNominalCagr,
    userExpectedReturn,
    compareIds,
    yMode,
    selectedId,
    onSelectStrategy,
    compact,
    darkMode,
    viewMode,
  ]);

  return (
    <div className={`relative w-full ${compact ? 'h-[270px]' : 'h-[340px]'}`}>
      <ChartCanvas config={config} />
    </div>
  );
}
