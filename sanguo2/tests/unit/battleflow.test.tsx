// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  activeBattle,
  activeDuel,
  battleAutoResolve,
  battleEndDay,
  battleRetreat,
  battleWait,
  closeDuel,
  duelMove,
  game,
  playerBattleSide,
  playerMarch,
  selectedCityId,
  startDuelDirect,
  startNewGame,
} from '@client/store';
import { cityGenerals } from '@core/selectors';
import type { FactionId } from '@core/types';

function beginSiege(seed = 4242) {
  startNewGame(0 as FactionId, seed);
  const pf = game.value.factions.find((f) => f.isPlayer)!;
  const from = pf.capitalId;
  selectedCityId.value = from;
  const gens = cityGenerals(game.value, from);
  playerMarch(from, 5 as never, gens.map((g) => g.id), 800, 0);
  return { pf, from, gens };
}

describe('战斗流程', () => {
  it('出征进入战场，可待机 / 推进日期', () => {
    beginSiege(4301);
    const b = activeBattle.value!;
    expect(b).not.toBeNull();
    expect(playerBattleSide.value).toBe('attacker');
    const day0 = b.day;
    battleWait();
    battleEndDay();
    expect(activeBattle.value!.day).toBe(day0 + 1);
  });

  it('撤退后守方获胜并回到内政', () => {
    beginSiege(4302);
    battleRetreat();
    expect(activeBattle.value).toBeNull();
    expect(game.value.phase).toBe('orders');
  });

  it('自动作战可在 30 日内结束战斗并接管城池', () => {
    beginSiege(4303);
    const target = activeBattle.value!.cityId;
    battleAutoResolve();
    expect(activeBattle.value).toBeNull();
    expect(game.value.cities[target]!.ownerId).toBe(game.value.factions.find((f) => f.isPlayer)!.id);
  });

  it('单挑：可发起、推进到分出胜负、返回战场', () => {
    beginSiege(4304);
    const b = activeBattle.value!;
    const mine = b.units.filter((u) => u.side === 'attacker' && u.troops > 0);
    const foe = b.units.filter((u) => u.side === 'defender' && u.troops > 0);
    startDuelDirect(mine[0]!.generalId, foe[0]!.generalId);
    expect(activeDuel.value).not.toBeNull();
    for (let i = 0; i < 40 && !activeDuel.value?.state.winner; i++) duelMove('attack');
    expect(activeDuel.value?.state.winner).toBeDefined();
    closeDuel();
    expect(activeDuel.value).toBeNull();
    // 单挑落败方部队已溃散；若战斗尚未结束应仍可继续
    if (activeBattle.value) {
      battleAutoResolve();
      expect(activeBattle.value).toBeNull();
    }
    expect(game.value.phase).toBe('orders');
  });
});
