export function fmtComma(n: number): string {
  return Math.round(+n || 0).toLocaleString('ko-KR');
}

export function parseDigits(str: string | number | null | undefined): number {
  const cleaned = String(str ?? '').replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  return Math.min(999999999, parseInt(cleaned, 10) || 0);
}

/** Format 만원 units into Korean 억 / 만 원 */
export function fmtMan(man: number, withWon = true): string {
  if (!isFinite(man)) return '-';
  const neg = man < 0;
  const a = Math.round(Math.abs(man));
  const eok = Math.floor(a / 10000);
  const rem = a % 10000;
  let s = '';
  if (eok > 0) s += `${eok.toLocaleString('ko-KR')}억`;
  if (rem > 0 || eok === 0) s += `${s ? ' ' : ''}${rem.toLocaleString('ko-KR')}만`;
  return `${neg ? '-' : ''}${s}${withWon ? ' 원' : ''}`;
}

export function fmtAxisMan(man: number): string {
  const a = Math.abs(man);
  if (a >= 10000) {
    return `${(man / 10000).toFixed(a >= 100000 ? 0 : 1).replace(/\.0$/, '')}억`;
  }
  return `${Math.round(man).toLocaleString('ko-KR')}만`;
}

export function fmtPct(v: number, d = 1, plus = false): string {
  const s = `${(v * 100).toFixed(d)}%`;
  return plus && v > 0 ? `+${s}` : s;
}

export function heatCellBg(r: number, dark: boolean, maxScale = 0.45): string {
  const intensity = Math.min(1, Math.abs(r) / maxScale);
  if (r >= 0) {
    const a = (0.06 + intensity * (dark ? 0.36 : 0.28)).toFixed(2);
    return `rgba(16,185,129,${a})`;
  }
  const a = (0.07 + intensity * (dark ? 0.4 : 0.3)).toFixed(2);
  return `rgba(244,63,94,${a})`;
}
