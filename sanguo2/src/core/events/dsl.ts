import { clamp } from '../balance';
import type { GameEvent } from '../events';
import { nextRandom } from '../rng';
import type { FactionId, GameState } from '../types';

export type EventCondition =
  | { all: EventCondition[] }
  | { any: EventCondition[] }
  | { not: EventCondition }
  | { dateAfter: [number, number] }
  | { flag: [string, number | boolean] }
  | { generalInFaction: [string, string] }
  | { generalInCity: [string, string] };

export type EventEffect =
  | { setFlag: [string, number | boolean] }
  | { addLoyalty: [string, number] }
  | { joinFaction: [string, string] }
  | { gold: [string, number] }
  | { message: string };

export interface ScriptedEventDef {
  id: string;
  once: boolean;
  trigger: EventCondition;
  effects: EventEffect[];
}

export function evalCondition(s: GameState, cond: EventCondition): boolean {
  if ('all' in cond) return cond.all.every((c) => evalCondition(s, c));
  if ('any' in cond) return cond.any.some((c) => evalCondition(s, c));
  if ('not' in cond) return !evalCondition(s, cond.not);
  if ('dateAfter' in cond) {
    const [y, m] = cond.dateAfter;
    return s.date.year > y || (s.date.year === y && s.date.month >= m);
  }
  if ('flag' in cond) {
    const [k, v] = cond.flag;
    return s.flags[k] === v;
  }
  if ('generalInFaction' in cond) {
    const [gKey, fKey] = cond.generalInFaction;
    const g = s.generals.find((x) => x.key === gKey);
    const f = s.factions.find((x) => x.key === fKey);
    return Boolean(g && f && g.status === 'employed' && g.factionId === f.id);
  }
  if ('generalInCity' in cond) {
    const [gKey, cKey] = cond.generalInCity;
    const g = s.generals.find((x) => x.key === gKey);
    const c = s.cities.find((x) => x.key === cKey);
    return Boolean(g && c && g.location.kind === 'city' && g.location.cityId === c.id);
  }
  return false;
}

export function applyEffects(s: GameState, effects: EventEffect[], ev: GameEvent[]): void {
  for (const eff of effects) {
    if ('setFlag' in eff) {
      s.flags[eff.setFlag[0]] = eff.setFlag[1];
    } else if ('addLoyalty' in eff) {
      const g = s.generals.find((x) => x.key === eff.addLoyalty[0]);
      if (g) g.loyalty = clamp(g.loyalty + eff.addLoyalty[1], 0, 100);
    } else if ('joinFaction' in eff) {
      const g = s.generals.find((x) => x.key === eff.joinFaction[0]);
      const f = s.factions.find((x) => x.key === eff.joinFaction[1]);
      if (g && f && f.alive) {
        g.status = 'employed';
        g.factionId = f.id as FactionId;
        g.location = { kind: 'city', cityId: f.capitalId };
        g.loyalty = 80;
      }
    } else if ('gold' in eff) {
      const c = s.cities.find((x) => x.key === eff.gold[0]);
      if (c) c.gold = Math.max(0, c.gold + eff.gold[1]);
    } else if ('message' in eff) {
      ev.push({ type: 'log', key: eff.message });
    }
  }
}

export function runScriptedEvents(
  s: GameState,
  events: readonly ScriptedEventDef[],
  ev: GameEvent[],
): void {
  for (const def of events) {
    const firedKey = `event:${def.id}`;
    if (def.once && s.flags[firedKey]) continue;
    if (evalCondition(s, def.trigger)) {
      if (def.once) s.flags[firedKey] = true;
      applyEffects(s, def.effects, ev);
    }
  }
}

export function runSeasonalEvents(s: GameState, ev: GameEvent[]): void {
  // ~15% chance per month of a random regional boon/disaster
  if (nextRandom(s) > 0.15) return;
  const ownedCities = s.cities.filter((c) => c.ownerId !== undefined);
  if (ownedCities.length === 0) return;
  const target = ownedCities[Math.floor(nextRandom(s) * ownedCities.length)]!;

  if (s.date.month >= 6 && s.date.month <= 8) {
    // Summer flood risk
    target.agriculture = clamp(target.agriculture - 2, 10, 100);
    ev.push({ type: 'log', key: 'event.summer_flood', params: { city: target.key } });
  } else {
    // Merchant caravan boon
    target.gold += 300;
    ev.push({ type: 'log', key: 'event.merchant_caravan', params: { city: target.key } });
  }
}
