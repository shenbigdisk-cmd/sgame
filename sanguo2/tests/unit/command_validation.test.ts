import { describe, expect, it } from 'vitest';
import { createInitialState } from '@content/load';
import { dispatch } from '@core/commands';
import type { CityId, GeneralId } from '@core/types';

const city = 2 as CityId;
const officer = 16 as GeneralId;

describe('order validation', () => {
  it('rejects non-integer and non-finite amounts without mutating the state', () => {
    for (const amount of [NaN, Infinity, 0, -1, 1.5]) {
      const s = createInitialState('190-dongzhuo', 7);
      const before = structuredClone(s);
      const result = dispatch(s, { type: 'conscript', cityId: city, generalId: officer, amount, troopType: 'spear' });
      expect(result.result.ok).toBe(false);
      expect(s).toEqual(before);
    }
  });

  it('cannot reward a foreign officer or recruit an active ruler', () => {
    const s = createInitialState('190-dongzhuo', 7);
    const enemyRuler = s.factions[1]!.rulerId;
    expect(dispatch(s, { type: 'recruit', cityId: city, generalId: officer, targetId: enemyRuler, gift: 0 }).result.ok).toBe(false);
    s.generals[enemyRuler]!.location = { kind: 'city', cityId: city };
    expect(dispatch(s, { type: 'reward', cityId: city, generalId: enemyRuler, gold: 100 }).result.ok).toBe(false);
  });

  it('rejects duplicated deputies and invalid troop or supply values', () => {
    const s = createInitialState('190-dongzhuo', 7);
    const cmd = { type: 'march', fromId: city, toId: 3 as CityId, commanderId: officer, troops: { spear: 100 }, supplies: 100 } as const;
    expect(dispatch(s, { ...cmd, deputyIds: [officer] }).result.ok).toBe(false);
    expect(dispatch(s, { ...cmd, troops: { spear: NaN } }).result.ok).toBe(false);
    expect(dispatch(s, { ...cmd, supplies: Infinity }).result.ok).toBe(false);
    expect(s.armies).toHaveLength(0);
  });
});
