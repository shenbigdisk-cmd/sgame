// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  activeBattle,
  battleAutoResolve,
  game,
  issueCommand,
  newGameDifficulty,
  playerBattleSide,
  selectedCityId,
  startNewGame,
} from '@client/store';
import { cityGenerals, factionCities } from '@core/selectors';
import type { FactionId } from '@core/types';

/** 把某势力的兵力人为拉高，制造一次必然发生的 AI 进攻 */
function makeAggressor(attacker: FactionId, target: FactionId): void {
  const s = game.value;
  const atk = s.factions[attacker]!;
  atk.personality.aggression = 0.95;
  for (const c of factionCities(s, attacker)) {
    c.rice = 5000;
    for (const g of cityGenerals(s, c.id)) g.troops = 1000;
  }
  const cities = factionCities(s, target);
  for (const c of cities) for (const g of cityGenerals(s, c.id)) g.troops = 100;
  void cities;
}

describe('AI 进攻玩家', () => {
  it('困难难度下 AI 会主动来犯，玩家以防守方进入战场', () => {
    newGameDifficulty.value = 2;
    startNewGame(0 as FactionId, 9090);
    const player = game.value.factions.find((f) => f.isPlayer)!;
    // 找出与玩家相邻的 AI 势力
    const playerCity = factionCities(game.value, player.id)[0]!;
    const adversaryId = game.value.cities
      .filter((c) => c.ownerId !== undefined && c.ownerId !== player.id)
      .find((c) => c.id !== playerCity.id)!.ownerId!;
    makeAggressor(adversaryId, player.id);

    let battles = 0;
    for (let m = 0; m < 12 && battles === 0; m++) {
      const r = issueCommand({ type: 'endTurn' });
      expect(r.ok).toBe(true);
      if (activeBattle.value) {
        battles += 1;
        expect(playerBattleSide.value).toBe('defender');
        const b = activeBattle.value;
        expect(b.units.some((u) => u.side === 'attacker')).toBe(true);
        expect(b.units.some((u) => u.side === 'defender')).toBe(true);
        // 玩家防守失败/成功都应能回到内政
        battleAutoResolve();
        expect(activeBattle.value).toBeNull();
        expect(typeof game.value.phase).toBe('string');
      }
    }
    expect(battles).toBeGreaterThan(0);
    newGameDifficulty.value = 1;
  });

  it('简单难度前 12 个月不会被 AI 进攻', () => {
    newGameDifficulty.value = 0;
    startNewGame(0 as FactionId, 9091);
    const player = game.value.factions.find((f) => f.isPlayer)!;
    const playerCity = factionCities(game.value, player.id)[0]!;
    const adversaryId = game.value.cities
      .filter((c) => c.ownerId !== undefined && c.ownerId !== player.id)
      .find((c) => c.id !== playerCity.id)!.ownerId!;
    makeAggressor(adversaryId, player.id);
    selectedCityId.value = playerCity.id;

    for (let m = 0; m < 10; m++) {
      issueCommand({ type: 'endTurn' });
      expect(activeBattle.value).toBeNull();
      if (game.value.phase === 'over') break;
    }
    newGameDifficulty.value = 1;
  });
});
