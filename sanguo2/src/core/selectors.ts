import type { City, CityId, Faction, FactionId, GameState, General, GeneralId } from './types';
import { RULES, effectiveWar, levelForExp, troopCapacity } from './rules';

export function generalLevel(g: General): number {
  return levelForExp(g.exp);
}

export function generalWar(g: General): number {
  return effectiveWar(g.war, generalLevel(g));
}

export function cityGenerals(state: GameState, cityId: CityId): General[] {
  return state.generals.filter(
    (g) => g.status === 'active' && g.location.cityId === cityId,
  );
}

export function factionGenerals(state: GameState, factionId: FactionId): General[] {
  return state.generals.filter((g) => g.status === 'active' && g.factionId === factionId);
}

export function factionCities(state: GameState, factionId: FactionId): City[] {
  return state.cities.filter((c) => c.ownerId === factionId);
}

export function cityTroops(state: GameState, cityId: CityId): number {
  return cityGenerals(state, cityId).reduce((acc, g) => acc + g.troops, 0);
}

export function cityRuler(state: GameState, cityId: CityId): General | undefined {
  const city = state.cities[cityId];
  if (!city?.ownerId) return undefined;
  return state.factions[city.ownerId]?.rulerId !== undefined
    ? state.generals[state.factions[city.ownerId]!.rulerId]
    : undefined;
}

/** 太守：显式指定 > 君主所在 > 德最高者 [V] */
export function governorOf(state: GameState, cityId: CityId): General | undefined {
  const city = state.cities[cityId];
  if (!city) return undefined;
  if (city.governorId !== undefined) {
    const g = state.generals[city.governorId];
    if (g && g.status === 'active' && g.location.cityId === cityId) return g;
  }
  const gens = cityGenerals(state, cityId).filter((g) => g.factionId === city.ownerId);
  if (gens.length === 0) return undefined;
  const rulerId = city.ownerId !== undefined ? state.factions[city.ownerId]?.rulerId : undefined;
  const ruler = gens.find((g) => g.id === rulerId);
  if (ruler) return ruler;
  return gens.slice().sort((a, b) => b.virtue - a.virtue)[0];
}

export function freeGeneralsIn(state: GameState, cityId: CityId): General[] {
  return state.generals.filter(
    (g) => g.status === 'free' && g.location.cityId === cityId,
  );
}

/** 现已登场、尚未出仕的武将 */
export function discoveredFreeGenerals(state: GameState): General[] {
  return state.generals.filter((g) => g.status === 'free');
}

export function isPlayerFaction(f: Faction | undefined): boolean {
  return Boolean(f?.isPlayer);
}

export function playerFaction(state: GameState): Faction | undefined {
  return state.factions.find((f) => f.isPlayer);
}

export function totalTroops(state: GameState, factionId: FactionId): number {
  return factionGenerals(state, factionId).reduce((acc, g) => acc + g.troops, 0);
}

export function canRecruitMore(state: GameState, g: General): number {
  return Math.max(0, troopCapacity(generalLevel(g)) - g.troops);
}

export function highestVirtueGenerals(gens: General[], limit = 1): General[] {
  return gens.slice().sort((a, b) => b.virtue - a.virtue).slice(0, limit);
}

export function idleGenerals(gens: General[]): General[] {
  return gens.filter((g) => !g.usedThisMonth && g.status === 'active');
}

export function hasFreeGeneral(state: GameState, cityId: CityId): boolean {
  return freeGeneralsIn(state, cityId).length > 0;
}

export function rulerOf(state: GameState, factionId: FactionId): General | undefined {
  const f = state.factions[factionId];
  return f ? state.generals[f.rulerId] : undefined;
}

/** 该武将当前可否被玩家指挥（同势力且在本城） */
export function controlsGeneral(state: GameState, gid: GeneralId): boolean {
  return state.generals[gid]?.status === 'active';
}

export const RULES_MAX = RULES;
export type { CityId, GameState };
