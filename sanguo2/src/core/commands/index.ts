import type { ArmyId, City, GameState, General, TroopType, Troops } from '../types';
import { cityGenerals, cityOrderCap, sumTroops } from '../selectors';
import { B, clamp, monthlyTroopUpkeep } from '../balance';
import type { GameEvent } from '../events';
import { nextRandom, rngInt } from '../rng';
import { recruitmentScore } from '../turn/loyalty';
import { findEdge } from '../graph';
import { estimateBattleOdds } from '../battle/quick';

export type Command =
  | {
      type: 'develop';
      cityId: City['id'];
      generalId: General['id'];
      kind: 'agri' | 'commerce' | 'defense' | 'pacify';
    }
  | {
      type: 'conscript';
      cityId: City['id'];
      generalId: General['id'];
      amount: number;
      troopType: 'spear' | 'cav' | 'xbow';
    }
  | {
      type: 'train';
      cityId: City['id'];
      generalId: General['id'];
    }
  | {
      type: 'reward';
      cityId: City['id'];
      generalId: General['id'];
      gold: number;
    }
  | {
      type: 'search';
      cityId: City['id'];
      generalId: General['id'];
    }
  | {
      type: 'recruit';
      cityId: City['id'];
      generalId: General['id'];
      targetId: General['id'];
      gift: number;
    }
  | {
      type: 'captive';
      cityId: City['id'];
      generalId: General['id'];
      targetId: General['id'];
      action: 'recruit' | 'release' | 'execute';
    }
  | {
      type: 'march';
      fromId: City['id'];
      toId: City['id'];
      commanderId: General['id'];
      deputyIds?: General['id'][];
      troops: Troops;
      supplies: number;
    }
  | {
      type: 'setPolicy';
      cityId: City['id'];
      policy: City['policy'];
    }
  | { type: 'endTurn' };

export type Result = { ok: true } | { ok: false; reason: string };

export interface Forecast {
  summary: string;
  successChance: number;
  deltas: Record<string, number | string>;
  why: string[];
}

export interface Handler<C extends Command> {
  validate(s: GameState, c: C): Result;
  forecast(s: GameState, c: C): Forecast;
  execute(s: GameState, c: C, ev: GameEvent[]): void;
}

function validateCityAndGeneral(
  s: GameState,
  cityId: City['id'],
  generalId: General['id'],
  requireOrderSlot = true,
): { ok: true; city: City; general: General } | { ok: false; reason: string } {
  if (s.turnPhase !== 'orders') {
    return { ok: false, reason: 'Turn is not in orders phase' };
  }
  const city = s.cities[cityId];
  if (!city) return { ok: false, reason: 'Invalid city' };
  const general = s.generals[generalId];
  if (!general || general.status !== 'employed') {
    return { ok: false, reason: 'General is not employed' };
  }
  if (general.location.kind !== 'city' || general.location.cityId !== cityId) {
    return { ok: false, reason: 'General is not in this city' };
  }
  if (general.factionId !== city.ownerId) {
    return { ok: false, reason: 'General does not belong to city owner' };
  }
  if (general.task) {
    return { ok: false, reason: 'General already has a task this month' };
  }
  if (requireOrderSlot && city.ordersUsedThisTurn >= cityOrderCap(city)) {
    return { ok: false, reason: 'City order cap reached for this month' };
  }
  return { ok: true, city, general };
}

function developCost(city: City, kind: 'agri' | 'commerce' | 'defense' | 'pacify'): number {
  if (kind === 'agri') return Math.round(20 + city.agriculture * 0.5);
  if (kind === 'commerce') return Math.round(20 + city.commerce * 0.5);
  if (kind === 'defense') return Math.round(25 + city.defense * 0.6);
  return 30;
}

function developGainRange(general: General, currentVal: number): { min: number; max: number } {
  const stat = general.stats.pol;
  const diminishing = Math.max(0.35, 1 - currentVal / 140);
  const base = (stat / 22) * diminishing;
  return {
    min: Math.max(1, Math.floor(base * 0.8)),
    max: Math.max(2, Math.ceil(base * 1.3)),
  };
}

const developHandler: Handler<Extract<Command, { type: 'develop' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId);
    if (!base.ok) return base;
    const cost = developCost(base.city, c.kind);
    if (base.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const general = s.generals[c.generalId];
    if (!city || !general) {
      return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    }
    const cost = developCost(city, c.kind);
    const cur =
      c.kind === 'agri'
        ? city.agriculture
        : c.kind === 'commerce'
          ? city.commerce
          : c.kind === 'defense'
            ? city.defense
            : city.loyalty;
    const range = developGainRange(general, cur);
    const statLabel = c.kind === 'pacify' ? `CHA ${general.stats.cha}` : `POL ${general.stats.pol}`;
    return {
      summary: `Gold -${cost}, +${range.min}~${range.max}`,
      successChance: 1,
      deltas: { gold: -cost, [c.kind]: `+${range.min}~${range.max}` },
      why: [statLabel, `Current ${cur}/100`, `Cost ${cost} gold`],
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const cost = developCost(city, c.kind);
    city.gold -= cost;
    city.ordersUsedThisTurn += 1;

    const cur =
      c.kind === 'agri'
        ? city.agriculture
        : c.kind === 'commerce'
          ? city.commerce
          : c.kind === 'defense'
            ? city.defense
            : city.loyalty;
    const range = developGainRange(general, cur);
    const gain = rngInt(s, range.min, range.max);

    if (c.kind === 'agri') city.agriculture = clamp(city.agriculture + gain, 0, 100);
    else if (c.kind === 'commerce') city.commerce = clamp(city.commerce + gain, 0, 100);
    else if (c.kind === 'defense') city.defense = clamp(city.defense + gain, 0, 100);
    else {
      city.loyalty = clamp(city.loyalty + gain, 0, 100);
      city.order = clamp(city.order + Math.ceil(gain * 0.8), 0, 100);
    }

    general.task = { kind: `develop:${c.kind}`, cityId: city.id, monthsLeft: 0 };
    ev.push({
      type: 'taskCompleted',
      cityId: city.id,
      generalId: general.id,
      kind: c.kind,
      deltaText: `+${gain}`,
    });
  },
};

const conscriptHandler: Handler<Extract<Command, { type: 'conscript' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId);
    if (!base.ok) return base;
    if (!Number.isSafeInteger(c.amount) || c.amount <= 0) return { ok: false, reason: 'Amount must be a positive integer' };
    const maxAllowed = Math.floor(base.city.pop * B.maxConscriptPopFrac);
    if (c.amount > maxAllowed) return { ok: false, reason: 'Exceeds max conscriptable population' };
    const cost = Math.ceil(c.amount * B.recruitGoldPerTroop);
    if (base.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const general = s.generals[c.generalId];
    if (!city || !general) return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    const cost = Math.ceil(c.amount * B.recruitGoldPerTroop);
    const loyaltyDrop = Math.max(1, Math.round(c.amount / 400));
    return {
      summary: `Troops +${c.amount}, Gold -${cost}, Loyalty -${loyaltyDrop}`,
      successChance: 1,
      deltas: { troops: c.amount, gold: -cost, loyalty: -loyaltyDrop },
      why: [`${B.recruitGoldPerTroop} gold/troop`, `LEA ${general.stats.lea}`],
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const cost = Math.ceil(c.amount * B.recruitGoldPerTroop);
    const loyaltyDrop = Math.max(1, Math.round(c.amount / 400));
    city.gold -= cost;
    city.pop = Math.max(1000, city.pop - c.amount);
    city.loyalty = clamp(city.loyalty - loyaltyDrop, 0, 100);
    city.troops[c.troopType] = (city.troops[c.troopType] ?? 0) + c.amount;
    city.ordersUsedThisTurn += 1;
    general.task = { kind: 'conscript', cityId: city.id, monthsLeft: 0 };
    ev.push({
      type: 'taskCompleted',
      cityId: city.id,
      generalId: general.id,
      kind: 'conscript',
      deltaText: `+${c.amount} ${c.troopType}`,
    });
  },
};

const trainHandler: Handler<Extract<Command, { type: 'train' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId);
    if (!base.ok) return base;
    const total = sumTroops(base.city.troops);
    if (total <= 0) return { ok: false, reason: 'No troops to train' };
    const foodCost = Math.ceil(total * B.trainFoodPerTroop);
    if (base.city.food < foodCost) return { ok: false, reason: 'Insufficient food' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const general = s.generals[c.generalId];
    if (!city || !general) return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    const total = sumTroops(city.troops);
    const foodCost = Math.ceil(total * B.trainFoodPerTroop);
    const gain = Math.max(2, Math.round(general.stats.lea / 15));
    return {
      summary: `Training +${gain}, Morale +${Math.ceil(gain / 2)}, Food -${foodCost}`,
      successChance: 1,
      deltas: { training: gain, morale: Math.ceil(gain / 2), food: -foodCost },
      why: [`LEA ${general.stats.lea}`, `${total} troops`],
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const total = sumTroops(city.troops);
    const foodCost = Math.ceil(total * B.trainFoodPerTroop);
    const gain = Math.max(2, Math.round(general.stats.lea / 15));
    city.food -= foodCost;
    city.training = clamp(city.training + gain, 0, 100);
    city.morale = clamp(city.morale + Math.ceil(gain / 2), 0, 100);
    city.ordersUsedThisTurn += 1;
    general.task = { kind: 'train', cityId: city.id, monthsLeft: 0 };
    ev.push({
      type: 'taskCompleted',
      cityId: city.id,
      generalId: general.id,
      kind: 'train',
      deltaText: `训练 +${gain}`,
    });
  },
};

const rewardHandler: Handler<Extract<Command, { type: 'reward' }>> = {
  validate(s, c) {
    if (s.turnPhase !== 'orders') return { ok: false, reason: 'Turn is not in orders phase' };
    const city = s.cities[c.cityId];
    const general = s.generals[c.generalId];
    if (!city || !general) return { ok: false, reason: 'Invalid city or general' };
    if (general.location.kind !== 'city' || general.location.cityId !== c.cityId) {
      return { ok: false, reason: 'General is not in this city' };
    }
    if (general.status !== 'employed' || general.factionId !== city.ownerId || city.ownerId === undefined) {
      return { ok: false, reason: 'General does not belong to city owner' };
    }
    if (!Number.isSafeInteger(c.gold) || c.gold <= 0 || city.gold < c.gold) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(_s, c) {
    const gain = Math.max(2, Math.round(c.gold / 25));
    return {
      summary: `General Loyalty +${gain}, Gold -${c.gold}`,
      successChance: 1,
      deltas: { loyalty: gain, gold: -c.gold },
      why: [`${c.gold} gold gift`],
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const gain = Math.max(2, Math.round(c.gold / 25));
    city.gold -= c.gold;
    general.loyalty = clamp(general.loyalty + gain, 0, 100);
    ev.push({
      type: 'taskCompleted',
      cityId: city.id,
      generalId: general.id,
      kind: 'reward',
      deltaText: `忠诚 +${gain}`,
    });
  },
};

const setPolicyHandler: Handler<Extract<Command, { type: 'setPolicy' }>> = {
  validate(s, c) {
    if (s.turnPhase !== 'orders') return { ok: false, reason: 'Turn is not in orders phase' };
    if (!s.cities[c.cityId]) return { ok: false, reason: 'Invalid city' };
    return { ok: true };
  },
  forecast(_s, c) {
    return {
      summary: `Policy -> ${c.policy}`,
      successChance: 1,
      deltas: { policy: c.policy },
      why: ['Governor delegation policy'],
    };
  },
  execute(s, c) {
    s.cities[c.cityId]!.policy = c.policy;
  },
};

export type EndTurnHook = (s: GameState, ev: GameEvent[]) => void;
let endTurnRunner: EndTurnHook | null = null;
export function registerEndTurnRunner(fn: EndTurnHook): void {
  endTurnRunner = fn;
}

const endTurnHandler: Handler<Extract<Command, { type: 'endTurn' }>> = {
  validate(s) {
    if (s.turnPhase !== 'orders') return { ok: false, reason: 'Cannot end turn right now' };
    return { ok: true };
  },
  forecast() {
    return { summary: 'Advance 1 month', successChance: 1, deltas: { month: 1 }, why: [] };
  },
  execute(s, _c, ev) {
    if (!endTurnRunner) {
      throw new Error('EndTurn runner not registered');
    }
    endTurnRunner(s, ev);
  },
};

const searchHandler: Handler<Extract<Command, { type: 'search' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId);
    if (!base.ok) return base;
    if (base.city.gold < B.searchGoldCost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const general = s.generals[c.generalId];
    if (!city || !general) return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    const freeHere = s.generals.some(
      (g) => g.status === 'free' && g.location.kind === 'city' && g.location.cityId === city.id,
    );
    const odds = clamp((general.stats.int + general.stats.cha) / 240, 0.25, 0.85);
    return {
      summary: freeHere
        ? `Gold -${B.searchGoldCost}, ${Math.round(odds * 100)}% find officer/gold`
        : `Gold -${B.searchGoldCost}, ${Math.round(odds * 100)}% find gold`,
      successChance: odds,
      deltas: { gold: -B.searchGoldCost },
      why: [`INT ${general.stats.int}`, `CHA ${general.stats.cha}`],
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    city.gold -= B.searchGoldCost;
    city.ordersUsedThisTurn += 1;
    general.task = { kind: 'search', cityId: city.id, monthsLeft: 0 };

    const odds = clamp((general.stats.int + general.stats.cha) / 240, 0.25, 0.85);
    const roll = nextRandom(s);
    if (roll < odds) {
      const freeOfficer = s.generals.find(
        (g) => g.status === 'free' && g.location.kind === 'city' && g.location.cityId === city.id,
      );
      if (freeOfficer && city.ownerId !== undefined) {
        // Attempt immediate introduction -> recruit or reveal
        freeOfficer.status = 'employed';
        freeOfficer.factionId = city.ownerId;
        freeOfficer.loyalty = 70;
        ev.push({
          type: 'officerRecruited',
          generalId: freeOfficer.id,
          factionId: city.ownerId,
          cityId: city.id,
          success: true,
        });
        ev.push({
          type: 'taskCompleted',
          cityId: city.id,
          generalId: general.id,
          kind: 'search',
          deltaText: `登用 ${freeOfficer.key}`,
        });
        return;
      }
      const foundGold = rngInt(s, 50, 140);
      city.gold += foundGold;
      ev.push({
        type: 'taskCompleted',
        cityId: city.id,
        generalId: general.id,
        kind: 'search',
        deltaText: `发现金 +${foundGold}`,
      });
    } else {
      ev.push({
        type: 'taskCompleted',
        cityId: city.id,
        generalId: general.id,
        kind: 'search',
        deltaText: '无所获',
      });
    }
  },
};

const recruitHandler: Handler<Extract<Command, { type: 'recruit' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId);
    if (!base.ok) return base;
    const target = s.generals[c.targetId];
    if (!target || target.status === 'dead' || target.status === 'exiled') {
      return { ok: false, reason: 'Target unavailable' };
    }
    if (target.status === 'captured' || target.location.kind !== 'city' || s.factions.some((f) => f.alive && f.rulerId === target.id)) {
      return { ok: false, reason: 'Target unavailable' };
    }
    if (target.factionId === base.city.ownerId) {
      return { ok: false, reason: 'Target already in your faction' };
    }
    if (!Number.isSafeInteger(c.gift) || c.gift < 0 || base.city.gold < c.gift) {
      return { ok: false, reason: 'Insufficient gold for gift' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const recruiter = s.generals[c.generalId];
    const target = s.generals[c.targetId];
    if (!recruiter || !target) return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    const { odds, why } = recruitmentScore(recruiter, target, c.gift);
    return {
      summary: `${Math.round(odds * 100)}% chance${c.gift > 0 ? `, Gold -${c.gift}` : ''}`,
      successChance: odds,
      deltas: { gold: -c.gift },
      why,
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const target = s.generals[c.targetId]!;
    city.gold -= c.gift;
    city.ordersUsedThisTurn += 1;
    general.task = { kind: 'recruit', cityId: city.id, monthsLeft: 0 };

    const { odds } = recruitmentScore(general, target, c.gift);
    const success = nextRandom(s) < odds;
    if (success && city.ownerId !== undefined) {
      target.status = 'employed';
      target.factionId = city.ownerId;
      target.location = { kind: 'city', cityId: city.id };
      target.loyalty = clamp(65 + Math.round(c.gift / 20), 60, 90);
      delete target.task;
    }
    if (city.ownerId !== undefined) {
      ev.push({
        type: 'officerRecruited',
        generalId: target.id,
        factionId: city.ownerId,
        cityId: city.id,
        success,
      });
    }
  },
};

const captiveHandler: Handler<Extract<Command, { type: 'captive' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.cityId, c.generalId, false);
    if (!base.ok) return base;
    const target = s.generals[c.targetId];
    if (
      !target ||
      target.status !== 'captured' ||
      target.location.kind !== 'city' ||
      target.location.cityId !== c.cityId
    ) {
      return { ok: false, reason: 'Target is not a captive in this city' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const general = s.generals[c.generalId];
    const target = s.generals[c.targetId];
    if (!general || !target) return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    if (c.action === 'recruit') {
      const { odds, why } = recruitmentScore(general, target, 0);
      return {
        summary: `Recruit captive (${Math.round(odds * 100)}%)`,
        successChance: odds,
        deltas: {},
        why,
      };
    }
    if (c.action === 'release') {
      return { summary: 'Release captive (+honor)', successChance: 1, deltas: {}, why: ['Mercy'] };
    }
    return { summary: 'Execute captive', successChance: 1, deltas: {}, why: ['Permanent'] };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const general = s.generals[c.generalId]!;
    const target = s.generals[c.targetId]!;
    if (c.action === 'recruit') {
      const { odds } = recruitmentScore(general, target, 0);
      const ok = nextRandom(s) < odds;
      if (ok && city.ownerId !== undefined) {
        target.status = 'employed';
        target.factionId = city.ownerId;
        target.loyalty = 60;
      }
      if (city.ownerId !== undefined) {
        ev.push({
          type: 'officerRecruited',
          generalId: target.id,
          factionId: city.ownerId,
          cityId: city.id,
          success: ok,
        });
      }
    } else if (c.action === 'release') {
      target.status = 'free';
      delete target.factionId;
    } else {
      target.status = 'dead';
      delete target.factionId;
    }
  },
};

const marchHandler: Handler<Extract<Command, { type: 'march' }>> = {
  validate(s, c) {
    const base = validateCityAndGeneral(s, c.fromId, c.commanderId);
    if (!base.ok) return base;
    if (c.fromId === c.toId) return { ok: false, reason: 'Cannot march to same city' };
    const dest = s.cities[c.toId];
    if (!dest) return { ok: false, reason: 'Invalid destination city' };
    const edge = findEdge(c.fromId, c.toId);
    if (!edge) return { ok: false, reason: 'Cities are not connected by road' };

    const deputyIds = c.deputyIds ?? [];
    if (deputyIds.includes(c.commanderId) || new Set(deputyIds).size !== deputyIds.length) {
      return { ok: false, reason: 'Duplicate commander or deputy' };
    }
    const totalGeneralsMoving = 1 + deputyIds.length;
    const cityGens = cityGenerals(s, c.fromId).filter((g) => g.status === 'employed');
    if (cityGens.length - totalGeneralsMoving < 1) {
      return { ok: false, reason: 'Must leave at least 1 general in city' };
    }
    for (const did of deputyIds) {
      const dg = s.generals[did];
      if (
        !dg ||
        dg.status !== 'employed' ||
        dg.factionId !== base.city.ownerId ||
        dg.location.kind !== 'city' ||
        dg.location.cityId !== c.fromId ||
        dg.task
      ) {
        return { ok: false, reason: 'Invalid or busy deputy general' };
      }
    }

    const totalTroops = sumTroops(c.troops);
    if (totalTroops <= 0) return { ok: false, reason: 'Must march with at least 1 troop' };
    const types: TroopType[] = ['spear', 'cav', 'xbow', 'archer', 'siege', 'navy'];
    for (const t of types) {
      const req = c.troops[t] ?? 0;
      if (!Number.isSafeInteger(req) || req < 0 || req > (base.city.troops[t] ?? 0)) {
        return { ok: false, reason: `Insufficient ${t} troops` };
      }
    }
    if (!Number.isSafeInteger(c.supplies) || c.supplies < 0 || base.city.food < c.supplies) {
      return { ok: false, reason: 'Insufficient food supplies' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const fromCity = s.cities[c.fromId];
    const toCity = s.cities[c.toId];
    const cmd = s.generals[c.commanderId];
    if (!fromCity || !toCity || !cmd) {
      return { summary: 'Invalid', successChance: 0, deltas: {}, why: [] };
    }
    const edge = findEdge(c.fromId, c.toId);
    const totalTroops = sumTroops(c.troops);
    const upkeepFood = monthlyTroopUpkeep(totalTroops).food;
    const isFriendly = toCity.ownerId === fromCity.ownerId;
    const odds = isFriendly ? 1 : estimateBattleOdds(c.troops, cmd, toCity);
    return {
      summary: isFriendly
        ? `Transfer ${totalTroops} troops (${edge?.days ?? 12}d)`
        : `Attack ${toCity.key}: ${Math.round(odds * 100)}% win (${edge?.days ?? 12}d)`,
      successChance: odds,
      deltas: { troops: -totalTroops, food: -c.supplies },
      why: [
        `${edge?.terrain ?? 'road'} (${edge?.days ?? 12} days)`,
        `Upkeep ${upkeepFood} food/mo`,
        ...(isFriendly ? [] : [`Enemy troops ${sumTroops(toCity.troops)}`]),
      ],
    };
  },
  execute(s, c, ev) {
    const fromCity = s.cities[c.fromId]!;
    const totalTroops = sumTroops(c.troops);
    const types: TroopType[] = ['spear', 'cav', 'xbow', 'archer', 'siege', 'navy'];
    for (const t of types) {
      const req = c.troops[t] ?? 0;
      if (req > 0) {
        fromCity.troops[t] = Math.max(0, (fromCity.troops[t] ?? 0) - req);
      }
    }
    fromCity.food -= c.supplies;
    fromCity.ordersUsedThisTurn += 1;

    const nextId = (s.armies.reduce((m, a) => Math.max(m, a.id), -1) + 1) as ArmyId;
    const deputyIds = c.deputyIds ?? [];
    const army = {
      id: nextId,
      factionId: fromCity.ownerId!,
      commanderId: c.commanderId,
      deputyIds,
      fromCityId: c.fromId,
      toCityId: c.toId,
      progress: 0,
      troops: { ...c.troops },
      supplies: c.supplies,
      morale: fromCity.morale,
    };
    s.armies.push(army);

    for (const gid of [c.commanderId, ...deputyIds]) {
      const g = s.generals[gid]!;
      g.location = { kind: 'army', armyId: nextId };
      delete g.task;
    }

    ev.push({
      type: 'armyMoved',
      armyId: nextId,
      fromCityId: c.fromId,
      toCityId: c.toId,
      progress: 0,
    });
    void totalTroops;
  },
};

export type Registry = { [K in Command['type']]: Handler<Extract<Command, { type: K }>> };

export const registry: Registry = {
  develop: developHandler,
  conscript: conscriptHandler,
  train: trainHandler,
  reward: rewardHandler,
  search: searchHandler,
  recruit: recruitHandler,
  captive: captiveHandler,
  march: marchHandler,
  setPolicy: setPolicyHandler,
  endTurn: endTurnHandler,
};

export function forecastCommand(s: GameState, c: Command): Forecast {
  const h = registry[c.type] as Handler<Command>;
  return h.forecast(s, c);
}

export function dispatch(s: GameState, c: Command): { events: GameEvent[]; result: Result } {
  const h = registry[c.type] as Handler<Command>;
  const result = h.validate(s, c);
  if (!result.ok) return { events: [], result };
  const events: GameEvent[] = [];
  h.execute(s, c, events);
  return { events, result };
}

// Keep nextRandom referenced for lint cleanliness if needed
export { nextRandom };
