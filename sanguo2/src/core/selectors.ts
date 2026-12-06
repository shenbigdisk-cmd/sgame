import type { City, CityId, FactionId, GameState, General, Troops } from './types';

export function sumTroops(troops: Troops): number {
  let total = 0;
  for (const v of Object.values(troops)) {
    if (v !== undefined) total += v;
  }
  return total;
}

export function cityGenerals(state: GameState, cityId: CityId): General[] {
  return state.generals.filter(
    (g) => g.status !== 'dead' && g.location.kind === 'city' && g.location.cityId === cityId,
  );
}

export function cityOrderCap(city: City): number {
  return 1 + Math.floor(city.defense / 50);
}

export function factionCities(state: GameState, factionId: FactionId): City[] {
  return state.cities.filter((c) => c.ownerId === factionId);
}
