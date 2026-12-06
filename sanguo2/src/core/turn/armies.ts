import { monthlyTroopUpkeep } from '../balance';
import { mergeTroops, resolveQuickBattle } from '../battle/quick';
import type { GameEvent } from '../events';
import { findEdge } from '../graph';
import { sumTroops } from '../selectors';
import type { Army, GameState } from '../types';

export function runArmiesPhase(
  s: GameState,
  ev: GameEvent[],
  pauseForPlayerBattle = false,
): boolean {
  const remainingArmies: Army[] = [];

  for (let i = 0; i < s.armies.length; i++) {
    const army = s.armies[i]!;
    const edge = findEdge(army.fromCityId, army.toCityId);
    const days = edge?.days ?? 12;
    const step = Math.min(1, 30 / days);
    army.progress = Math.min(1, army.progress + step);

    const totalTroops = sumTroops(army.troops);
    const supplyCost = monthlyTroopUpkeep(totalTroops).food;
    army.supplies = Math.max(0, army.supplies - supplyCost);
    if (army.supplies === 0) {
      army.morale = Math.max(10, army.morale - 15);
    }

    ev.push({
      type: 'armyMoved',
      armyId: army.id,
      fromCityId: army.fromCityId,
      toCityId: army.toCityId,
      progress: army.progress,
    });

    if (army.progress < 1) {
      remainingArmies.push(army);
      continue;
    }

    const destCity = s.cities[army.toCityId]!;
    if (destCity.ownerId === army.factionId) {
      // Friendly reinforcement / transfer
      mergeTroops(destCity.troops, army.troops);
      destCity.food += army.supplies;
      for (const gid of [army.commanderId, ...army.deputyIds]) {
        const g = s.generals[gid];
        if (g) {
          g.location = { kind: 'city', cityId: destCity.id };
          delete g.task;
        }
      }
      continue;
    }

    const atkIsPlayer = s.factions[army.factionId]?.isPlayer ?? false;
    const defIsPlayer =
      destCity.ownerId !== undefined ? (s.factions[destCity.ownerId]?.isPlayer ?? false) : false;

    if (pauseForPlayerBattle && (atkIsPlayer || defIsPlayer)) {
      remainingArmies.push(army);
      s.pendingBattles.push({
        id: s.pendingBattles.length + 1,
        attackerArmyId: army.id,
        defenderCityId: destCity.id,
        isSiege: true,
      });
    } else {
      resolveQuickBattle(s, army, destCity, ev);
    }
  }

  s.armies = remainingArmies;
  if (s.pendingBattles.length > 0) {
    s.turnPhase = 'awaiting_battle';
    return true;
  }
  return false;
}
