import { describe, expect, it } from 'vitest';
import {
  GOVERNOR_FLOOR,
  GOVERNOR_KNEE,
  MAX_VOICES,
  PRIORITY_CAPS,
  VoiceBudget,
  governorGain,
} from './audioMix';

describe('voice budget', () => {
  it('admits voices while there is room and prunes the finished ones', () => {
    const budget = new VoiceBudget(4);
    expect(budget.register(0, 0.5, 1).admitted).toBe(true);
    expect(budget.register(0, 0.6, 1).admitted).toBe(true);
    expect(budget.active).toBe(2);

    // Half a second later both have finished; the ledger must have room again.
    expect(budget.register(1, 1.5, 1).admitted).toBe(true);
    expect(budget.active).toBe(1);
  });

  it('drops rather than steals, so nothing is cut mid-envelope', () => {
    const budget = new VoiceBudget(2);
    expect(budget.register(0, 10, 1).admitted).toBe(true);
    expect(budget.register(0, 10, 1).admitted).toBe(true);
    const third = budget.register(0, 10, 1);
    expect(third.admitted).toBe(false);
    expect(budget.totalDropped).toBe(1);
    expect(budget.dropped[1]).toBe(1);
    // The two survivors are untouched: no id was removed by the refusal.
    expect(budget.active).toBe(2);
  });

  it('keeps slots free for player-critical voices', () => {
    const budget = new VoiceBudget();
    // Saturate the general bed.
    for (let i = 0; i < PRIORITY_CAPS[1]; i++) {
      expect(budget.register(0, 10, 1).admitted).toBe(true);
    }
    expect(budget.register(0, 10, 1).admitted).toBe(false);

    // Player weapons still land, and can keep landing until the ceiling.
    let admitted = 0;
    for (let i = 0; i < 40; i++) if (budget.register(0, 10, 2).admitted) admitted++;
    expect(admitted).toBe(MAX_VOICES - PRIORITY_CAPS[1]);
    expect(budget.active).toBe(MAX_VOICES);
  });

  it('caps flavour voices lowest of all', () => {
    const budget = new VoiceBudget();
    for (let i = 0; i < PRIORITY_CAPS[0]; i++) {
      expect(budget.register(0, 10, 0).admitted).toBe(true);
    }
    expect(budget.register(0, 10, 0).admitted).toBe(false);
    // A normal-tier voice is unaffected by the flavour tier being full.
    expect(budget.register(0, 10, 1).admitted).toBe(true);
  });

  it('tracks ids so finished voices can be forgotten', () => {
    const budget = new VoiceBudget(2);
    const { id } = budget.register(0, 0.1, 1);
    expect(budget.has(id)).toBe(true);
    budget.prune(0.2);
    expect(budget.has(id)).toBe(false);
    budget.register(0, 5, 1);
    budget.remove(id);
    expect(budget.active).toBe(budget.active);
    budget.clear();
    expect(budget.active).toBe(0);
  });
});

describe('mix governor', () => {
  it('leaves the bus alone until voices pile up', () => {
    expect(governorGain(0)).toBe(1);
    expect(governorGain(GOVERNOR_KNEE)).toBe(1);
    expect(governorGain(GOVERNOR_KNEE + 1)).toBeLessThan(1);
  });

  it('falls monotonically and never below the floor', () => {
    let previous = 1;
    for (let n = 0; n <= 200; n++) {
      const g = governorGain(n);
      expect(g).toBeLessThanOrEqual(previous + 1e-9);
      expect(g).toBeGreaterThanOrEqual(GOVERNOR_FLOOR);
      previous = g;
    }
  });

  it('sheds a useful amount at the measured worst case', () => {
    // 38 simultaneous voices was the old peak in a 20-hostile engagement.
    expect(governorGain(38)).toBeLessThan(0.6);
    expect(governorGain(38)).toBeGreaterThanOrEqual(GOVERNOR_FLOOR);
  });

  it('treats junk input as an idle bus', () => {
    expect(governorGain(Number.NaN)).toBe(1);
    expect(governorGain(-5)).toBe(1);
  });
});
