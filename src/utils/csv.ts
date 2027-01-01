import Papa from 'papaparse';
import { ASSET_DEFS } from '../data/assets';
import { calcSeriesStats, getPortfolioHistoricalSeries } from '../data/historicalDb';
import type { HistoricalDB, SimState } from '../types/simulator';

export function downloadBlob(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildMonthlyCSV(
  db: HistoricalDB,
  state: Pick<SimState, 'topWeights' | 'usWeights'>,
): string {
  const keys = Object.keys(db.series);
  const port = getPortfolioHistoricalSeries(db, state);
  const lines = [['date', 'MY_PORTFOLIO', ...keys].join(',')];
  for (let i = 0; i < db.dates.length; i++) {
    lines.push([db.dates[i], port[i].toFixed(6), ...keys.map((k) => db.series[k][i].toFixed(6))].join(','));
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function buildAnnualCSV(
  db: HistoricalDB,
  state: Pick<SimState, 'topWeights' | 'usWeights'>,
): string {
  const keys = Object.keys(db.series);
  const port = getPortfolioHistoricalSeries(db, state);
  const portSt = calcSeriesStats(port, db.dates);
  const stMap = Object.fromEntries(keys.map((k) => [k, calcSeriesStats(db.series[k], db.dates)]));
  const lines = [['year', 'MY_PORTFOLIO(%)', ...keys.map((k) => `${k}(%)`)].join(',')];
  for (const yr of portSt.years) {
    lines.push(
      [
        yr,
        (portSt.annualMap[yr] * 100).toFixed(2),
        ...keys.map((k) => ((stMap[k].annualMap[yr] ?? 0) * 100).toFixed(2)),
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function parseCustomCSVText(
  csvText: string,
  fileName: string,
  builtinDB: HistoricalDB,
): { db: HistoricalDB; rowCount: number } {
  const res = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });

  const fields = (res.meta.fields || []).filter(Boolean);
  if (fields.length < 2) {
    throw new Error('날짜 열 + 최소 1개 자산 열이 필요합니다.');
  }

  const dateCol = fields[0];
  const assetCols = fields.slice(1);
  const validRows = res.data.filter((r) =>
    assetCols.every((c) => typeof r[c] === 'number' && isFinite(r[c] as number)),
  );
  if (validRows.length < 24) {
    throw new Error(`유효한 데이터 행이 ${validRows.length}개입니다 (최소 24개월 필요).`);
  }

  const series: Record<string, Float64Array> = {};
  const labels: Record<string, string> = {};
  assetCols.forEach((c) => {
    let arr = Float64Array.from(validRows.map((r) => r[c] as number));
    let maxAbs = 0;
    for (let i = 0; i < arr.length; i++) {
      const abs = Math.abs(arr[i]);
      if (abs > maxAbs) maxAbs = abs;
    }
    if (maxAbs > 1.5) arr = arr.map((v) => v / 100);
    const key = c.trim().toUpperCase();
    series[key] = arr;
    labels[key] = c.trim();
  });

  ASSET_DEFS.forEach((d) => {
    if (!series[d.key]) {
      series[d.key] = Float64Array.from(
        { length: validRows.length },
        (_, i) => builtinDB.series[d.key][i % builtinDB.dates.length],
      );
      labels[d.key] = `${d.name} (내장보완)`;
    }
  });

  return {
    rowCount: validRows.length,
    db: {
      id: 'custom',
      name: `사용자 CSV (${fileName})`,
      dates: validRows.map((r) => String(r[dateCol])),
      series,
      labels,
    },
  };
}
