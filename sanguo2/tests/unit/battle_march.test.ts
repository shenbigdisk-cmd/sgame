import { describe, expect, it } from 'vitest';
import '@core/turn/pipeline';
import { createInitialState, loadStaticContent } from '@content/load';
import { dispatch, forecastCommand } from '@core/commands';
import { resolveQuickBattle } from '@core/battle/quick';
import { shortestPath } from '@core/graph';
import { sumTroops } from '@core/selectors';
import { resumeAfterBattles } from '@core/turn/pipeline';
import type { CityId, GeneralId } from '@core/types';

describe('M5 graph, march, quick-resolve battle & conquest', () => {
  it('computes shortest path on the 20-city graph', () => {
    loadStaticContent();
    const path = shortestPath(2 as CityId, 0 as CityId); // xuchang -> luoyang
    expect(path).toEqual([2, 0]);
    const longPath = shortestPath(17 as CityId, 0 as CityId); // chengdu -> luoyang
    expect(longPath.length).toBeGreaterThanOrEqual(3);
  });

  it('marches an army and conquers a weaker city end-to-end', () => {
    const s = createInitialState('190-dongzhuo', 555);
    const xuchang = 2 as CityId;
    const wan = 3 as CityId; // Dong Zhuo holds Wan with 4000 spears
    const xiahoudun = 16 as GeneralId;

    // Give Xuchang extra troops so victory is decisive
    s.cities[xuchang]!.troops.spear = 12000;
    s.cities[xuchang]!.troops.cav = 4000;

    const marchCmd = {
      type: 'march',
      fromId: xuchang,
      toId: wan,
      commanderId: xiahoudun,
      troops: { spear: 10000, cav: 3000 },
      supplies: 4000,
    } as const;

    const fc = forecastCommand(s, marchCmd);
    expect(fc.successChance).toBeGreaterThan(0.6);

    const res = dispatch(s, marchCmd);
    expect(res.result.ok).toBe(true);
    expect(s.armies).toHaveLength(1);
    expect(s.generals[xiahoudun]!.location.kind).toBe('army');

    // End turn -> army advances 30/10 days -> pauses for player battle
    const turnRes = dispatch(s, { type: 'endTurn' });
    expect(turnRes.result.ok).toBe(true);
    expect(s.turnPhase).toBe('awaiting_battle');
    expect(s.pendingBattles).toHaveLength(1);

    // Resolve the pending battle & resume turn
    const army = s.armies[0]!;
    resolveQuickBattle(s, army, s.cities[wan]!, []);
    s.armies.splice(0, 1);
    s.pendingBattles = [];
    resumeAfterBattles(s, []);

    expect(s.turnPhase).toBe('orders');
    expect(s.armies).toHaveLength(0);
    expect(s.cities[wan]!.ownerId).toBe(0); // Cao Cao conquered Wan!
    expect(sumTroops(s.cities[wan]!.troops)).toBeGreaterThan(0);
    expect(s.generals[xiahoudun]!.location).toEqual({ kind: 'city', cityId: wan });
  });
});
