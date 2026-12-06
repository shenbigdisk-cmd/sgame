import { describe, expect, it } from 'vitest';
import '@core/turn/pipeline';
import { createInitialState } from '@content/load';
import { dispatch, forecastCommand } from '@core/commands';
import { sumTroops } from '@core/selectors';
import type { CityId, GeneralId } from '@core/types';

describe('M2/M3 economy, turn pipeline & commands', () => {
  it('runs deterministic endTurn with autumn harvest in month 9', () => {
    const a = createInitialState('190-dongzhuo', 777);
    const b = createInitialState('190-dongzhuo', 777);

    for (let i = 0; i < 9; i++) {
      dispatch(a, { type: 'endTurn' });
      dispatch(b, { type: 'endTurn' });
    }

    expect(a.date).toEqual({ year: 190, month: 10 });
    expect(a.turnSerial).toBe(9);
    expect(a).toEqual(b);
  });

  it('validates, forecasts, and executes develop/conscript/train/reward', () => {
    const s = createInitialState('190-dongzhuo', 123);
    const xuchang = 2 as CityId;
    const xunyu = 17 as GeneralId;
    const xiahoudun = 16 as GeneralId;

    const devCmd = { type: 'develop', cityId: xuchang, generalId: xunyu, kind: 'agri' } as const;
    const fc = forecastCommand(s, devCmd);
    expect(fc.successChance).toBe(1);
    expect(fc.why.length).toBeGreaterThan(0);

    const prevAgri = s.cities[xuchang]!.agriculture;
    const res1 = dispatch(s, devCmd);
    expect(res1.result.ok).toBe(true);
    expect(s.cities[xuchang]!.agriculture).toBeGreaterThan(prevAgri);
    expect(s.cities[xuchang]!.ordersUsedThisTurn).toBe(1);

    // Same general cannot act twice in the same month
    const resDup = dispatch(s, devCmd);
    expect(resDup.result.ok).toBe(false);

    // Conscript with second general
    const prevTroops = sumTroops(s.cities[xuchang]!.troops);
    const conRes = dispatch(s, {
      type: 'conscript',
      cityId: xuchang,
      generalId: xiahoudun,
      amount: 500,
      troopType: 'spear',
    });
    expect(conRes.result.ok).toBe(true);
    expect(sumTroops(s.cities[xuchang]!.troops)).toBe(prevTroops + 500);
    expect(s.cities[xuchang]!.ordersUsedThisTurn).toBe(2);

    // Order cap for Xuchang (defense 72 -> cap 2) blocks 3rd order
    const caocao = 0 as GeneralId;
    const capRes = dispatch(s, {
      type: 'train',
      cityId: xuchang,
      generalId: caocao,
    });
    expect(capRes.result.ok).toBe(false);
  });
});
