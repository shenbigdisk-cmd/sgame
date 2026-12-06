import { describe, expect, it } from 'vitest';
import { nextRandom, rngInt, rngPick, rngRange } from '@core/rng';

describe('core/rng', () => {
  it('produces deterministic sequences for the same seed', () => {
    const a = { rngState: 12345 };
    const b = { rngState: 12345 };
    const seqA = Array.from({ length: 10 }, () => nextRandom(a));
    const seqB = Array.from({ length: 10 }, () => nextRandom(b));
    expect(seqA).toEqual(seqB);
    expect(a.rngState).toBe(b.rngState);
  });

  it('produces values in expected bounds', () => {
    const g = { rngState: 99 };
    for (let i = 0; i < 100; i++) {
      const r = rngRange(g, 10, 20);
      expect(r).toBeGreaterThanOrEqual(10);
      expect(r).toBeLessThan(20);
      const n = rngInt(g, 1, 6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
      expect(Number.isInteger(n)).toBe(true);
    }
    expect(['a', 'b', 'c']).toContain(rngPick(g, ['a', 'b', 'c']));
  });
});
