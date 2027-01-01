import { describe, expect, it } from 'vitest';
import { hashSeed, makeNormal, mulberry32, strHash } from '../prng';

describe('PRNG determinism', () => {
  it('produces identical mulberry32 sequence for the same seed', () => {
    const a = mulberry32(20261207);
    const b = mulberry32(20261207);
    for (let i = 0; i < 10; i++) {
      expect(a()).toBe(b());
    }
  });

  it('hashes seeds and strings deterministically', () => {
    expect(hashSeed(20261207, 0)).toBe(hashSeed(20261207, 0));
    expect(hashSeed(20261207, 0)).not.toBe(hashSeed(20261207, 1));
    expect(strHash('SP500')).toBe(strHash('SP500'));
    expect(strHash('SP500')).not.toBe(strHash('NDX'));
  });

  it('produces deterministic Box-Muller normal values with mean ~0 and std ~1', () => {
    const n1 = makeNormal(mulberry32(42));
    const n2 = makeNormal(mulberry32(42));
    for (let i = 0; i < 5; i++) {
      expect(n1()).toBe(n2());
    }
    const n3 = makeNormal(mulberry32(12345));
    const samples = Array.from({ length: 10000 }, () => n3());
    const mean = samples.reduce((s, x) => s + x, 0) / samples.length;
    const variance = samples.reduce((s, x) => s + (x - mean) ** 2, 0) / samples.length;
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(Math.abs(Math.sqrt(variance) - 1)).toBeLessThan(0.05);
  });
});
