import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration, type ChartType, type Plugin } from 'chart.js/auto';

export function getChartThemeColors(dark: boolean) {
  return {
    text: dark ? '#cbd5e1' : '#334155',
    grid: dark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.18)',
    border: dark ? '#475569' : '#94a3b8',
  };
}

export function createPlotFramePlugin(dark: boolean): Plugin {
  return {
    id: 'plotFrame',
    afterDraw(chart) {
      const { ctx, chartArea } = chart;
      if (!chartArea) return;
      const tc = getChartThemeColors(dark);
      ctx.save();
      ctx.strokeStyle = tc.border;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(
        chartArea.left,
        chartArea.top,
        chartArea.right - chartArea.left,
        chartArea.bottom - chartArea.top,
      );
      ctx.restore();
    },
  };
}

interface ChartCanvasProps<TType extends ChartType> {
  config: ChartConfiguration<TType>;
  className?: string;
}

export function ChartCanvas<TType extends ChartType>({ config, className = '' }: ChartCanvasProps<TType>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<TType> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }
    chartRef.current = new Chart(canvas, config);
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [config]);

  return <canvas ref={canvasRef} className={className} />;
}
