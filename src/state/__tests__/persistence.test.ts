import { describe, expect, it } from 'vitest';
import { buildHistoricalDB } from '../../data/historicalDb';
import { parseCustomCSVText } from '../../utils/csv';
import { decodeStateFromHash, encodeStateToHash, sanitizeState } from '../../utils/persistence';
import { makeDefaultState } from '../defaults';

describe('persistence & URL hash compatibility', () => {
  it('round-trips SimState with Korean event names via #s= URL hash', () => {
    const original = makeDefaultState();
    original.events[0].name = '결혼 비용 테스트';
    const hash = `#s=${encodeStateToHash(original)}`;
    const decoded = decodeStateFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.events[0].name).toBe('결혼 비용 테스트');
    expect(decoded?.events[1].name).toBe('내집마련 자금');
    expect(decoded?.topWeights).toEqual(original.topWeights);
  });

  it('decodes legacy btoa(unescape(encodeURIComponent(...))) payload', () => {
    const original = makeDefaultState();
    const legacyB64 = btoa(unescape(encodeURIComponent(JSON.stringify(original))));
    const decoded = decodeStateFromHash(`#s=${legacyB64}`);
    expect(decoded).not.toBeNull();
    expect(decoded?.events[0].name).toBe('결혼 비용');
    expect(decoded?.events[1].name).toBe('내집마련 자금');
    expect(decoded?.seed).toBe(20261207);
  });

  it('sanitizes incomplete or invalid weights safely back to defaults', () => {
    const sanitized = sanitizeState({
      years: 999,
      topWeights: [50, 50, 50, 0, 0], // sum != 100 -> fallback
      assetParams: { SP500: { muTotal: 0.12, sigma: 0.18 } },
    });
    expect(sanitized.years).toBe(50);
    expect(sanitized.topWeights).toEqual([75, 0, 5, 10, 10]);
    expect(sanitized.assetParams.SP500.muTotal).toBe(0.12);
    expect(sanitized.assetParams.NDX.muTotal).toBe(0.107);
    expect(sanitized.currentAge).toBe(35);
  });

  it('preserves explicit currentAge: null and clamps numeric currentAge to [15, 90]', () => {
    expect(sanitizeState({ currentAge: null }).currentAge).toBeNull();
    expect(sanitizeState({ currentAge: 8 }).currentAge).toBe(15);
    expect(sanitizeState({ currentAge: 42 }).currentAge).toBe(42);
    expect(sanitizeState({ currentAge: 130 }).currentAge).toBe(90);
  });
});

describe('parseCustomCSVText', () => {
  const builtinDB = buildHistoricalDB();

  it('auto-detects percent format and fills missing standard assets with builtin fallback', () => {
    const rows = ['date,SP500'];
    for (let i = 0; i < 24; i++) {
      const yr = 2022 + Math.floor(i / 12);
      const mo = String((i % 12) + 1).padStart(2, '0');
      rows.push(`${yr}-${mo},${i % 2 === 0 ? 2.5 : -1.0}`); // percent format (>1.5 triggers /100)
    }
    const { db, rowCount } = parseCustomCSVText(rows.join('\n'), 'test.csv', builtinDB);
    expect(rowCount).toBe(24);
    expect(db.series.SP500[0]).toBeCloseTo(0.025, 8);
    expect(db.series.SP500[1]).toBeCloseTo(-0.01, 8);
    expect(db.series.NDX).toHaveLength(24);
    expect(db.labels.NDX).toContain('내장보완');
  });

  it('rejects CSV files with fewer than 24 valid rows', () => {
    const csv = 'date,SP500\n2024-01,0.01\n2024-02,0.02\n';
    expect(() => parseCustomCSVText(csv, 'short.csv', builtinDB)).toThrow('최소 24개월');
  });
});
