import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import '@core/turn/pipeline';
import { createInitialState } from '@content/load';
import { dispatch, forecastCommand, type Command } from '@core/commands';
import { sumTroops } from '@core/selectors';
import type { CityId, GeneralId } from '@core/types';

describe('M4 personnel: search, recruit, captive & property invariants', () => {
  it('recruitment empirical rate matches forecast probability within ±1.5% over 10k trials', () => {
    const base = createInitialState('190-dongzhuo', 1);
    const xuchang = 2 as CityId;
    const caocao = 0 as GeneralId;
    const huangzhong = 19 as GeneralId; // free officer
    const cmd = {
      type: 'recruit',
      cityId: xuchang,
      generalId: caocao,
      targetId: huangzhong,
      gift: 0,
    } as const;

    const expected = forecastCommand(base, cmd).successChance;
    let successes = 0;
    const trials = 10000;
    for (let i = 0; i < trials; i++) {
      const s = structuredClone(base);
      s.rngState = i + 1;
      dispatch(s, cmd);
      if (s.generals[huangzhong]!.status === 'employed') {
        successes++;
      }
    }
    const empirical = successes / trials;
    expect(Math.abs(empirical - expected)).toBeLessThan(0.015);
  });

  it('maintains resource & general-location invariants over arbitrary command sequences', () => {
    const base = createInitialState('190-dongzhuo', 42);
    const cmdsArb = fc.array(
      fc.oneof(
        fc.record({
          type: fc.constant('develop' as const),
          cityId: fc.constant(2 as CityId),
          generalId: fc.constantFrom(0 as GeneralId, 16 as GeneralId, 17 as GeneralId),
          kind: fc.constantFrom('agri' as const, 'commerce' as const, 'defense' as const, 'pacify' as const),
        }),
        fc.record({
          type: fc.constant('conscript' as const),
          cityId: fc.constant(2 as CityId),
          generalId: fc.constantFrom(0 as GeneralId, 16 as GeneralId, 17 as GeneralId),
          amount: fc.integer({ min: 100, max: 1000 }),
          troopType: fc.constantFrom('spear' as const, 'cav' as const, 'xbow' as const),
        }),
        fc.record({
          type: fc.constant('search' as const),
          cityId: fc.constant(2 as CityId),
          generalId: fc.constantFrom(0 as GeneralId, 16 as GeneralId, 17 as GeneralId),
        }),
        fc.constant({ type: 'endTurn' as const }),
      ),
      { maxLength: 30 },
    );

    fc.assert(
      fc.property(cmdsArb, (cmds) => {
        const s = structuredClone(base);
        for (const c of cmds) {
          dispatch(s, c as Command);
        }
        const resourcesOk = s.cities.every(
          (c) => c.gold >= 0 && c.food >= 0 && sumTroops(c.troops) >= 0 && c.pop >= 1000,
        );
        const generalsOk = s.generals.every((g) =>
          g.location.kind === 'city'
            ? g.location.cityId >= 0 && g.location.cityId < s.cities.length
            : true,
        );
        return resourcesOk && generalsOk;
      }),
    );
  });
});
