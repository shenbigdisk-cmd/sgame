import { clamp } from '../balance';
import type { GameEvent } from '../events';
import { hexDist, hexNeighbors, type Hex } from '../hex';
import { nextRandom, rngRange } from '../rng';
import { cityGenerals, factionCities, sumTroops } from '../selectors';
import type { Army, City, FactionId, GameState, GeneralId, TroopType } from '../types';

export interface TacticalUnit {
  id: number;
  generalId: GeneralId;
  factionId: FactionId;
  side: 'attacker' | 'defender';
  hex: Hex;
  troops: number;
  maxTroops: number;
  morale: number;
  troopType: TroopType;
  moved: boolean;
  acted: boolean;
}

export interface TacticalBattle {
  cityId: City['id'];
  armyId: Army['id'];
  day: number;
  maxDays: number;
  width: number;
  height: number;
  units: TacticalUnit[];
  activeUnitIndex: number;
  outcome?: 'attacker' | 'defender';
}

export function initTacticalBattle(
  s: GameState,
  army: Army,
  city: City,
): TacticalBattle {
  const units: TacticalUnit[] = [];
  let uid = 0;

  const atkGens = [army.commanderId, ...army.deputyIds];
  const atkTotal = sumTroops(army.troops);
  const perAtk = Math.max(100, Math.floor(atkTotal / atkGens.length));

  atkGens.forEach((gid, idx) => {
    units.push({
      id: uid++,
      generalId: gid,
      factionId: army.factionId,
      side: 'attacker',
      hex: { q: 1, r: 1 + idx * 2 },
      troops: perAtk,
      maxTroops: perAtk,
      morale: army.morale,
      troopType: 'spear',
      moved: false,
      acted: false,
    });
  });

  const defGens = cityGenerals(s, city.id).filter((g) => g.status === 'employed');
  const defTotal = Math.max(500, sumTroops(city.troops));
  if (defGens.length > 0) {
    const perDef = Math.max(100, Math.floor(defTotal / defGens.length));
    defGens.slice(0, 3).forEach((g, idx) => {
      units.push({
        id: uid++,
        generalId: g.id,
        factionId: city.ownerId ?? (-1 as FactionId),
        side: 'defender',
        hex: { q: 7, r: 1 + idx * 2 },
        troops: perDef,
        maxTroops: perDef,
        morale: city.morale,
        troopType: 'spear',
        moved: false,
        acted: false,
      });
    });
  } else {
    units.push({
      id: uid++,
      generalId: 0 as GeneralId,
      factionId: city.ownerId ?? (-1 as FactionId),
      side: 'defender',
      hex: { q: 7, r: 2 },
      troops: defTotal,
      maxTroops: defTotal,
      morale: city.morale,
      troopType: 'spear',
      moved: false,
      acted: false,
    });
  }

  return {
    cityId: city.id,
    armyId: army.id,
    day: 1,
    maxDays: 12,
    width: 10,
    height: 7,
    units,
    activeUnitIndex: 0,
  };
}

export function canMoveTo(battle: TacticalBattle, unit: TacticalUnit, target: Hex): boolean {
  if (unit.moved || unit.troops <= 0) return false;
  if (target.q < 0 || target.q >= battle.width || target.r < 0 || target.r >= battle.height) {
    return false;
  }
  if (hexDist(unit.hex, target) > 2) return false;
  return !battle.units.some(
    (u) => u.troops > 0 && u.hex.q === target.q && u.hex.r === target.r,
  );
}

export function moveTacticalUnit(
  battle: TacticalBattle,
  unitId: number,
  target: Hex,
): boolean {
  const unit = battle.units.find((u) => u.id === unitId);
  if (!unit || !canMoveTo(battle, unit, target)) return false;
  unit.hex = { ...target };
  unit.moved = true;
  return true;
}

export function attackTacticalUnit(
  s: GameState,
  battle: TacticalBattle,
  attackerId: number,
  targetId: number,
): number {
  const u = battle.units.find((x) => x.id === attackerId);
  const t = battle.units.find((x) => x.id === targetId);
  if (!u || !t || u.acted || u.troops <= 0 || t.troops <= 0 || u.side === t.side) {
    return 0;
  }
  if (hexDist(u.hex, t.hex) > 1) return 0;

  const uGen = s.generals[u.generalId];
  const tGen = s.generals[t.generalId];
  const atk = Math.pow(u.troops, 0.9) * (0.4 + (uGen?.stats.war ?? 60) / 120) * (0.8 + u.morale / 300);
  const def = Math.pow(t.troops, 0.85) * (0.4 + (tGen?.stats.lea ?? 60) / 120);
  const dmg = Math.round(clamp(atk / (atk + def), 0.08, 0.92) * u.troops * 0.22 * rngRange(s, 0.9, 1.1));

  t.troops = Math.max(0, t.troops - dmg);
  t.morale = clamp(t.morale - 8, 0, 100);
  u.acted = true;

  checkBattleOutcome(battle);
  return dmg;
}

export function checkBattleOutcome(battle: TacticalBattle): void {
  const atkAlive = battle.units.some((u) => u.side === 'attacker' && u.troops > 0);
  const defAlive = battle.units.some((u) => u.side === 'defender' && u.troops > 0);
  if (!defAlive) battle.outcome = 'attacker';
  else if (!atkAlive || battle.day > battle.maxDays) battle.outcome = 'defender';
}

export function stepTacticalAiUnit(s: GameState, battle: TacticalBattle, unit: TacticalUnit): void {
  if (unit.troops <= 0 || battle.outcome) return;
  const enemies = battle.units.filter((u) => u.side !== unit.side && u.troops > 0);
  if (enemies.length === 0) {
    checkBattleOutcome(battle);
    return;
  }

  enemies.sort((a, b) => hexDist(unit.hex, a.hex) - hexDist(unit.hex, b.hex));
  const nearest = enemies[0]!;

  if (hexDist(unit.hex, nearest.hex) > 1 && !unit.moved) {
    const candidates = hexNeighbors(unit.hex)
      .filter((h) => canMoveTo(battle, unit, h))
      .sort((a, b) => hexDist(a, nearest.hex) - hexDist(b, nearest.hex));
    if (candidates[0]) {
      moveTacticalUnit(battle, unit.id, candidates[0]);
    }
  }

  if (hexDist(unit.hex, nearest.hex) <= 1 && !unit.acted) {
    attackTacticalUnit(s, battle, unit.id, nearest.id);
  }
  unit.moved = true;
  unit.acted = true;
}

export function endTacticalDay(s: GameState, battle: TacticalBattle, playerSide: 'attacker' | 'defender'): void {
  if (battle.outcome) return;
  const aiSide = playerSide === 'attacker' ? 'defender' : 'attacker';
  for (const u of battle.units) {
    if (u.side === aiSide && u.troops > 0) {
      stepTacticalAiUnit(s, battle, u);
    }
  }
  battle.day += 1;
  for (const u of battle.units) {
    u.moved = false;
    u.acted = false;
  }
  checkBattleOutcome(battle);
}

export function applyTacticalOutcome(
  s: GameState,
  battle: TacticalBattle,
  ev: GameEvent[],
): void {
  const armyIdx = s.armies.findIndex((a) => a.id === battle.armyId);
  const army = armyIdx >= 0 ? s.armies[armyIdx] : undefined;
  const city = s.cities[battle.cityId];
  if (!army || !city) return;

  const startAtk = sumTroops(army.troops);
  const startDef = sumTroops(city.troops);
  const atkRemain = battle.units
    .filter((u) => u.side === 'attacker')
    .reduce((acc, u) => acc + u.troops, 0);
  const defRemain = battle.units
    .filter((u) => u.side === 'defender')
    .reduce((acc, u) => acc + u.troops, 0);

  const attackerWon = battle.outcome === 'attacker';
  const oldOwnerId = city.ownerId;
  const armyGenerals = [army.commanderId, ...army.deputyIds];
  const defGenerals = cityGenerals(s, city.id).filter((g) => g.status === 'employed');

  if (attackerWon) {
    city.ownerId = army.factionId;
    city.troops = { spear: Math.max(100, atkRemain) };
    city.morale = clamp(army.morale, 40, 100);
    city.defense = clamp(city.defense - 8, 10, 100);
    city.loyalty = clamp(city.loyalty - 15, 20, 100);

    for (const gid of armyGenerals) {
      const g = s.generals[gid];
      if (g) {
        g.location = { kind: 'city', cityId: city.id };
        delete g.task;
      }
    }
    for (const dg of defGenerals) {
      if (nextRandom(s) < 0.35) {
        dg.status = 'captured';
        delete dg.factionId;
      } else {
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
    if (oldOwnerId !== undefined && factionCities(s, oldOwnerId).length === 0) {
      const oldFaction = s.factions[oldOwnerId];
      if (oldFaction) {
        oldFaction.alive = false;
        ev.push({ type: 'factionEliminated', factionId: oldOwnerId });
      }
    }
  } else {
    city.troops = { spear: Math.max(100, defRemain) };
    for (const gid of armyGenerals) {
      const g = s.generals[gid];
      if (g) {
        g.location = { kind: 'city', cityId: army.fromCityId };
        delete g.task;
      }
    }
  }

  s.armies.splice(armyIdx, 1);
  s.pendingBattles = s.pendingBattles.filter((pb) => pb.attackerArmyId !== battle.armyId);

  ev.push({
    type: 'battleResolved',
    cityId: city.id,
    attackerFactionId: army.factionId,
    ...(oldOwnerId !== undefined ? { defenderFactionId: oldOwnerId } : {}),
    attackerWon,
    attackerLosses: Math.max(0, startAtk - atkRemain),
    defenderLosses: Math.max(0, startDef - defRemain),
    captured: false,
  });
}
