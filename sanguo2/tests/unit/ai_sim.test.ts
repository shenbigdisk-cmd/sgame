import { describe, expect, it } from 'vitest';
import '@core/turn/pipeline';
import { createInitialState } from '@content/load';
import { getAdvisorSuggestions } from '@core/ai/utility';
import { dispatch } from '@core/commands';
import { sumTroops } from '@core/selectors';
import type { FactionId } from '@core/types';

describe('M6 utility AI & advisor', () => {
  it('generates top-3 advisor suggestions for the player faction', () => {
    const s = createInitialState('190-dongzhuo', 123);
    const suggestions = getAdvisorSuggestions(s, 0 as FactionId, 3);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    expect(suggestions[0]!.why.length).toBeGreaterThan(0);
  });

  it('runs 10 years (120 turns) of all-AI simulation without crashes or negative resources', () => {
    const s = createInitialState('190-dongzhuo', 999);
    for (const f of s.factions) {
      f.isPlayer = false;
    }

    for (let t = 0; t < 120; t++) {
      const res = dispatch(s, { type: 'endTurn' });
      expect(res.result.ok).toBe(true);
    }

    expect(s.turnSerial).toBe(120);
    expect(s.date.year).toBe(200);
    for (const c of s.cities) {
      expect(c.gold).toBeGreaterThanOrEqual(0);
      expect(c.food).toBeGreaterThanOrEqual(0);
      expect(sumTroops(c.troops)).toBeGreaterThanOrEqual(0);
    }
  });
});
