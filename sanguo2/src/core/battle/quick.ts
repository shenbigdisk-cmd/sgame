import { clamp } from '../balance';
import type { GameEvent } from '../events';
import { nextRandom, rngRange } from '../rng';
import { cityGenerals, factionCities, sumTroops } from '../selectors';
import type { Army, City, GameState, General, TroopType, Troops } from '../types';

const TROOP_TYPES: TroopType[] = ['spear', 'cav', 'xbow', 'archer', 'siege', 'navy'];

function dominantType(troops: Troops): TroopType {
  let best: TroopType = 'spear';
  let max = -1;
  for (const t of TROOP_TYPES) {
    const n = troops[t] ?? 0;
    if (n > max) {
      max = n;
      best = t;
    }
  }
  return best;
}

function typeMultiplier(atk: TroopType, def: TroopType): number {
  if (atk === 'spear' && def === 'cav') return 1.25;
  if (atk === 'cav' && def === 'xbow') return 1.25;
  if (atk === 'xbow' && def === 'spear') return 1.25;
  if (atk === 'cav' && def === 'spear') return 0.8;
  if (atk === 'xbow' && def === 'cav') return 0.8;
  if (atk === 'spear' && def === 'xbow') return 0.8;
  return 1.0;
}

function scaleTroops(troops: Troops, keepRatio: number): void {
  const r = clamp(keepRatio, 0, 1);
  for (const t of TROOP_TYPES) {
    const n = troops[t];
    if (n && n > 0) {
      troops[t] = Math.max(0, Math.floor(n * r));
    }
  }
}

export function mergeTroops(target: Troops, add: Troops): void {
  for (const t of TROOP_TYPES) {
    const n = add[t];
    if (n && n > 0) {
      target[t] = (target[t] ?? 0) + n;
    }
  }
}

export function estimateBattleOdds(
  attackerTroops: Troops,
  attackerCmd: General,
  defenderCity: City,
  defenderCmd?: General,
): number {
  const atkTotal = sumTroops(attackerTroops);
  const defTotal = sumTroops(defenderCity.troops);
  if (defTotal <= 0) return 0.99;

  const atkLead = (attackerCmd.stats.lea * 0.6 + attackerCmd.stats.war * 0.4) / 100;
  const defLead = defenderCmd
    ? (defenderCmd.stats.lea * 0.6 + defenderCmd.stats.war * 0.4) / 100
    : 0.45;
  const mul = typeMultiplier(dominantType(attackerTroops), dominantType(defenderCity.troops));
  const atkPower = atkTotal * (0.5 + atkLead) * mul;
  const defPower =
    defTotal * (0.5 + defLead) * (1 + defenderCity.defense * 0.005) * (0.8 + defenderCity.training / 250);

  return clamp(atkPower / (atkPower + defPower), 0.02, 0.98);
}

export function resolveQuickBattle(
  s: GameState,
  army: Army,
  city: City,
  ev: GameEvent[],
): void {
  const atkCmd = s.generals[army.commanderId]!;
  const defGenerals = cityGenerals(s, city.id).filter((g) => g.status === 'employed');
  const defCmd = defGenerals
    .slice()
    .sort((a, b) => b.stats.lea + b.stats.war - (a.stats.lea + a.stats.war))[0];

  const startAtk = sumTroops(army.troops);
  const startDef = sumTroops(city.troops);

  let atkRemain = startAtk;
  let defRemain = startDef;
  let atkMorale = army.morale;
  let defMorale = city.morale;

  for (let day = 0; day < 25; day++) {
    if (atkRemain <= startAtk * 0.1 || atkMorale <= 20) break;
    if (defRemain <= startDef * 0.1 || defMorale <= 20) break;

    const atkLead = (atkCmd.stats.lea * 0.6 + atkCmd.stats.war * 0.4) / 100;
    const defLead = defCmd ? (defCmd.stats.lea * 0.6 + defCmd.stats.war * 0.4) / 100 : 0.45;
    const mul = typeMultiplier(dominantType(army.troops), dominantType(city.troops));

    const pa = atkRemain * (0.5 + atkLead) * (0.7 + atkMorale / 300) * mul;
    const pd =
      defRemain *
      (0.5 + defLead) *
      (0.7 + defMorale / 300) *
      (1 + city.defense * 0.005);

    const ratio = pa / (pa + pd);
    const dmgToDef = Math.max(10, Math.round(atkRemain * 0.12 * ratio * 2 * rngRange(s, 0.9, 1.1)));
    const dmgToAtk = Math.max(
      10,
      Math.round(defRemain * 0.12 * (1 - ratio) * 2 * rngRange(s, 0.9, 1.1)),
    );

    defRemain = Math.max(0, defRemain - dmgToDef);
    atkRemain = Math.max(0, atkRemain - dmgToAtk);
    atkMorale = clamp(atkMorale + (ratio > 0.5 ? 2 : -3), 0, 100);
    defMorale = clamp(defMorale + (ratio < 0.5 ? 2 : -3), 0, 100);
  }

  const attackerWon = defRemain <= startDef * 0.1 || defMorale <= 20 || defRemain < atkRemain * 0.3;
  const oldOwnerId = city.ownerId;

  if (startAtk > 0) scaleTroops(army.troops, atkRemain / startAtk);
  if (startDef > 0) scaleTroops(city.troops, defRemain / startDef);

  let capturedSomeone = false;
  const armyGenerals = [army.commanderId, ...army.deputyIds];

  if (attackerWon) {
    city.ownerId = army.factionId;
    city.troops = { ...army.troops };
    city.morale = clamp(atkMorale, 40, 100);
    city.defense = clamp(city.defense - 8, 10, 100);
    city.loyalty = clamp(city.loyalty - 15, 20, 100);

    for (const gid of armyGenerals) {
      const g = s.generals[gid];
      if (g) {
        g.location = { kind: 'city', cityId: city.id };
        delete g.task;
      }
    }

    // Handle defeated defenders
    for (const dg of defGenerals) {
      if (nextRandom(s) < 0.35) {
        dg.status = 'captured';
        delete dg.factionId;
        capturedSomeone = true;
      } else {
        // Retreat to another friendly city or become free
        const fallback =
          oldOwnerId !== undefined
            ? factionCities(s, oldOwnerId).find((c) => c.id !== city.id)
            : undefined;
        if (fallback) {
          dg.location = { kind: 'city', cityId: fallback.id };
        } else {
          dg.status = 'free';
          delete dg.factionId;
        }
      }
    }

    // Check faction elimination
    if (oldOwnerId !== undefined && factionCities(s, oldOwnerId).length === 0) {
      const oldFaction = s.factions[oldOwnerId];
      if (oldFaction) {
        oldFaction.alive = false;
        ev.push({ type: 'factionEliminated', factionId: oldOwnerId });
      }
    }
  } else {
    city.morale = clamp(defMorale, 30, 100);
    for (const gid of armyGenerals) {
      const g = s.generals[gid];
      if (!g) continue;
      if (nextRandom(s) < 0.2 && s.factions[army.factionId]?.rulerId !== g.id) {
        g.status = 'captured';
        delete g.factionId;
        g.location = { kind: 'city', cityId: city.id };
        capturedSomeone = true;
      } else {
        g.location = { kind: 'city', cityId: army.fromCityId };
      }
      delete g.task;
    }
  }

  ev.push({
    type: 'battleResolved',
    cityId: city.id,
    attackerFactionId: army.factionId,
    ...(oldOwnerId !== undefined ? { defenderFactionId: oldOwnerId } : {}),
    attackerWon,
    attackerLosses: Math.max(0, startAtk - atkRemain),
    defenderLosses: Math.max(0, startDef - defRemain),
    captured: capturedSomeone,
  });
}
