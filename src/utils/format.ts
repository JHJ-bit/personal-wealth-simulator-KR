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

/** Format elapsed year offset with optional currentAge (e.g. "55세 (20년차)" or "20년차"). */
export function fmtYearWithAge(
  yearOffset: number,
  currentAge?: number | null,
  compact = false,
): string {
  const y = Math.max(0, Math.round(yearOffset));
  const hasAge = typeof currentAge === 'number' && isFinite(currentAge) && currentAge > 0;
  if (y === 0) {
    if (!hasAge) return '시작';
    return compact ? `${currentAge}세` : `시작 (${currentAge}세)`;
  }
  if (!hasAge) return `${y}년차`;
  const age = Math.round(currentAge) + y;
  return compact ? `${age}세(${y}년)` : `${age}세 (${y}년차)`;
}

/** Format chart X-axis year tick with optional currentAge (e.g. "45세(10년)" or "45세"). */
export function fmtAxisYear(
  yearVal: number,
  currentAge?: number | null,
  compact = false,
): string {
  const y = Math.round(yearVal);
  const hasAge = typeof currentAge === 'number' && isFinite(currentAge) && currentAge > 0;
  if (!hasAge) return `${y}년`;
  const age = Math.round(currentAge) + y;
  return compact ? `${age}세` : `${age}세(${y}년)`;
}

/** Format life event timing badge with optional currentAge (e.g. "42세(7년차)" or "38~44세(3~9년·매월)"). */
export function fmtEventPeriodLabel(
  ev: { mode: 'once' | 'annual' | 'monthly'; year: number; endYear: number },
  maxY: number,
  currentAge?: number | null,
): string {
  const y1 = Math.max(1, ev.year | 0);
  const yEnd = ev.mode === 'once' ? y1 : Math.min(maxY, Math.max(y1, ev.endYear | 0));
  const hasAge = typeof currentAge === 'number' && isFinite(currentAge) && currentAge > 0;
  const baseAge = hasAge ? Math.round(currentAge!) : 0;

  if (ev.mode === 'once') {
    return hasAge ? `${baseAge + y1}세(${y1}년차)` : `${y1}년차`;
  }
  const period = ev.mode === 'annual' ? '매년' : '매월';
  return hasAge
    ? `${baseAge + y1}~${baseAge + yEnd}세(${y1}~${yEnd}년·${period})`
    : `${y1}~${yEnd}년차(${period})`;
}

