import type { CityId, FactionId, General, GeneralId, GameState } from '../types';
import { RULES, clamp } from '../rules';
import { cityGenerals, governorOf, generalLevel } from '../selectors';
import { findEdge } from '../graph';
import { nextRandom, rngInt as randInt } from '../rng';
import type { GameEvent } from '../events';
import { traitEffect } from '../traits';
import itemsRaw from '../../../content/base/items.json';
import type { ItemDef } from '@content/schemas';

/** 静态道具表：命令里只用到 id/kind/atk/def/price */
const ITEMS = itemsRaw as ItemDef[];

function itemById(id: number): ItemDef | undefined {
  return ITEMS.find((i) => i.id === id);
}

/** 特殊宝物：名马（战场移动）与兵书（战术值），不可买卖、只能探索或缴获 [推定] */
export function treasureItems(): ItemDef[] {
  return ITEMS.filter((i) => i.kind === 'horse' || i.kind === 'book');
}

/**
 * 把一件名马/兵书装到武将身上；该槽位已有更好的就换下（旧物直接消失，和原版一样不可交易），
 * 无可替换则返回 undefined。
 */
export function grantTreasureItem(g: General, roll: (n: number) => number): ItemDef | undefined {
  const pool = treasureItems().filter((it) => {
    const cur = g[it.kind === 'horse' ? 'horseId' : 'bookId'];
    const better =
      cur === undefined ? 0 : (itemById(cur)?.[it.kind === 'horse' ? 'move' : 'tactics'] ?? 0);
    const mine = it.kind === 'horse' ? (it.move ?? 0) : (it.tactics ?? 0);
    return mine > better;
  });
  if (pool.length === 0) return undefined;
  const got = pool[Math.floor(roll(pool.length))]!;
  if (got.kind === 'horse') g.horseId = got.id;
  else g.bookId = got.id;
  return got;
}

/** 武库等级 → 可购装备的攻/防上限 [V]：三级武库卖到顶，一级只卖普通货 */
function weaponTierMax(tier: number): number {
  return tier >= 2 ? 20 : tier === 1 ? 13 : 7;
}

export type Command =
  | { type: 'develop'; cityId: CityId; generalId: GeneralId; kind: 'land' | 'industry' | 'pop' }
  | { type: 'floodControl'; cityId: CityId; generalId: GeneralId }
  | { type: 'moveGeneral'; fromId: CityId; toId: CityId; generalId: GeneralId }
  | { type: 'search'; cityId: CityId; generalId: GeneralId }
  | { type: 'appease'; cityId: CityId; generalId: GeneralId; gold: number; rice: number }
  | {
      type: 'rewardGeneral';
      cityId: CityId;
      generalId: GeneralId;
      targetId: GeneralId;
      gold: number;
    }
  | { type: 'grantTreasure'; cityId: CityId; generalId: GeneralId; targetId: GeneralId }
  | { type: 'seizeGear'; cityId: CityId; generalId: GeneralId; targetId: GeneralId }
  | { type: 'rewardPeople'; cityId: CityId; generalId: GeneralId; gold: number; rice: number }
  | {
      type: 'stockpile';
      fromId: CityId;
      toId: CityId;
      generalId: GeneralId;
      gold: number;
      rice: number;
      treasure: number;
    }
  | { type: 'conscript'; cityId: CityId; generalId: GeneralId; amount: number }
  | { type: 'scout'; cityId: CityId; generalId: GeneralId; targetCityId: CityId }
  | { type: 'appointGovernor'; cityId: CityId; generalId: GeneralId; governorId: GeneralId }
  | {
      type: 'march';
      fromId: CityId;
      toId: CityId;
      generalIds: GeneralId[];
      rice: number;
      gold: number;
    }
  | {
      type: 'alliance';
      cityId: CityId;
      generalId: GeneralId;
      targetFactionId: FactionId;
      giftGold: number;
    }
  | { type: 'alienate'; cityId: CityId; generalId: GeneralId; targetGeneralId: GeneralId }
  | { type: 'woo'; cityId: CityId; generalId: GeneralId; targetGeneralId: GeneralId }
  | { type: 'study'; cityId: CityId; generalId: GeneralId; targetId: GeneralId }
  | { type: 'heal'; cityId: CityId; generalId: GeneralId; targetId: GeneralId }
  | { type: 'buyWeapon'; cityId: CityId; generalId: GeneralId; targetId: GeneralId; itemId: number }
  | { type: 'sellTreasure'; cityId: CityId; generalId: GeneralId; amount: number }
  | { type: 'buyRice'; cityId: CityId; generalId: GeneralId; rice: number }
  | { type: 'sellRice'; cityId: CityId; generalId: GeneralId; rice: number }
  | {
      type: 'buildFacility';
      cityId: CityId;
      generalId: GeneralId;
      facility: 'shop' | 'school' | 'hospital' | 'weaponShop' | 'weaponUpgrade';
    }
  | {
      type: 'captiveAction';
      cityId: CityId;
      generalId: GeneralId;
      targetId: GeneralId;
      action: 'recruit' | 'release' | 'execute';
    }
  | { type: 'endTurn' }
  | { type: 'endSession' };

export type Result = { ok: true } | { ok: false; reason: string };

export interface Forecast {
  summary: string;
  odds?: number;
  deltas: Record<string, string | number>;
  why: string[];
  cost: number;
}

export interface Handler<C extends Command> {
  validate(s: GameState, c: C): Result;
  forecast(s: GameState, c: C): Forecast;
  execute(s: GameState, c: C, ev: GameEvent[]): void;
}

export function consumesBook(c: Command): boolean {
  return !(
    c.type === 'appointGovernor' ||
    c.type === 'endTurn' ||
    c.type === 'endSession' ||
    c.type === 'captiveAction'
  );
}

const phaseError: Result = { ok: false, reason: 'Turn is not in orders phase' };

interface CtxOk {
  city: GameState['cities'][number];
  general: General;
  faction: GameState['factions'][number];
}
type Ctx = { ok: true; ctx: CtxOk } | { ok: false; reason: string };

function getCtx(s: GameState, cityId: CityId, generalId: GeneralId, checkBook = true): Ctx {
  if (s.phase !== 'orders') return { ok: false, reason: 'Turn is not in orders phase' };
  const city = s.cities[cityId];
  if (!city) return { ok: false, reason: 'Invalid city' };
  if (city.ownerId === undefined) return { ok: false, reason: 'City has no owner' };
  const faction = s.factions[city.ownerId];
  if (!faction || !faction.alive) return { ok: false, reason: 'Faction not alive' };
  if (!faction.isPlayer) return { ok: false, reason: 'Not your faction' };
  const general = s.generals[generalId];
  if (!general || general.status !== 'active')
    return { ok: false, reason: 'General is not serving' };
  if (general.factionId !== faction.id)
    return { ok: false, reason: 'General does not belong to city owner' };
  if (general.location.cityId !== cityId)
    return { ok: false, reason: 'General is not in this city' };
  if (general.usedThisMonth) return { ok: false, reason: 'General already acted this month' };
  if (checkBook && faction.commandBooksLeft <= 0)
    return { ok: false, reason: 'No command books left' };
  return { ok: true, ctx: { city, general, faction } };
}

function targetInCity(
  s: GameState,
  city: GameState['cities'][number],
  gid: GeneralId,
): General | undefined {
  const g = s.generals[gid];
  if (!g || g.status !== 'active') return undefined;
  if (g.location.cityId !== city.id) return undefined;
  if (g.factionId !== city.ownerId) return undefined;
  return g;
}

function spend(s: GameState, ctx: CtxOk, c: Command): void {
  ctx.general.usedThisMonth = true;
  if (consumesBook(c)) ctx.faction.commandBooksLeft = Math.max(0, ctx.faction.commandBooksLeft - 1);
}

function invalid(summary = 'Invalid'): Forecast {
  return { summary, odds: 0, deltas: {}, why: [], cost: 0 };
}

/* ------------------------------------------------------------------ 内政 */

const developHandler: Handler<Extract<Command, { type: 'develop' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    const max =
      c.kind === 'land' ? RULES.maxLand : c.kind === 'industry' ? RULES.maxIndustry : RULES.maxPop;
    const cur =
      c.kind === 'land'
        ? r.ctx.city.land
        : c.kind === 'industry'
          ? r.ctx.city.industry
          : r.ctx.city.pop;
    if (cur >= max) return { ok: false, reason: 'Already at maximum' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const g = s.generals[c.generalId];
    if (!city || !g) return invalid();
    const int = g.int;
    const lvl = generalLevel(g);
    const base =
      c.kind === 'pop'
        ? Math.round(int * 0.6 + lvl * 40 + 300)
        : Math.round(int * 2.2 + lvl * 8 + 8);
    const lo = Math.round(base * 0.75);
    const hi = Math.round(base * 1.25);
    const cur = c.kind === 'land' ? city.land : c.kind === 'industry' ? city.industry : city.pop;
    const max =
      c.kind === 'land' ? RULES.maxLand : c.kind === 'industry' ? RULES.maxIndustry : RULES.maxPop;
    return {
      summary: `+${lo}~${hi} ${c.kind === 'land' ? '土地' : c.kind === 'industry' ? '产业' : '人口'}`,
      odds: 1,
      deltas: { [c.kind]: `+${lo}~${hi}`, order: '+1~3' },
      why: [`智力 ${int}`, `等级 ${lvl}`, `当前 ${cur}/${max}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const city = s.cities[c.cityId]!;
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const g = r.ctx.general;
    const lvl = generalLevel(g);
    const base =
      c.kind === 'pop'
        ? Math.round(g.int * 0.6 + lvl * 40 + 300)
        : Math.round(g.int * 2.2 + lvl * 8 + 8);
    const gain = randInt(s, Math.round(base * 0.75), Math.round(base * 1.25));
    if (c.kind === 'land') {
      city.land = clamp(city.land + gain, 0, RULES.maxLand);
      city.order = clamp(city.order + randInt(s, 1, 3), 0, 100);
    } else if (c.kind === 'industry') {
      city.industry = clamp(city.industry + gain, 0, RULES.maxIndustry);
      city.order = clamp(city.order + randInt(s, 1, 3), 0, 100);
    } else {
      city.pop = clamp(city.pop + gain, 0, RULES.maxPop);
      city.order = clamp(city.order + randInt(s, 1, 3), 0, 100);
    }
    spend(s, r.ctx, c);
    ev.push({ type: 'taskDone', cityId: city.id, generalId: g.id, kind: c.kind, text: `+${gain}` });
  },
};

const floodControlHandler: Handler<Extract<Command, { type: 'floodControl' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (r.ctx.city.floodCtrl >= RULES.maxFloodCtrl)
      return { ok: false, reason: 'Flood control already maxed' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const g = s.generals[c.generalId];
    if (!city || !g) return invalid();
    const base = Math.round(g.int * 0.35 + 5);
    return {
      summary: `防灾 +${base - 2}~${base + 2}`,
      odds: 1,
      deltas: { floodCtrl: `+${base - 2}~${base + 2}` },
      why: [`智力 ${g.int}`, `当前 ${city.floodCtrl}/99`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const gain = randInt(
      s,
      Math.round(r.ctx.general.int * 0.35 + 3),
      Math.round(r.ctx.general.int * 0.35 + 7),
    );
    r.ctx.city.floodCtrl = clamp(r.ctx.city.floodCtrl + gain, 0, RULES.maxFloodCtrl);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'flood',
      text: `+${gain}`,
    });
  },
};

const appeaseHandler: Handler<Extract<Command, { type: 'appease' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (
      !Number.isSafeInteger(c.gold) ||
      !Number.isSafeInteger(c.rice) ||
      c.gold < 0 ||
      c.rice < 0
    ) {
      return { ok: false, reason: 'Invalid amount' };
    }
    if (c.gold > 100 || c.rice > 100) return { ok: false, reason: 'Max 100 gold / 100 rice' };
    if (c.gold > r.ctx.city.gold || c.rice > r.ctx.city.rice)
      return { ok: false, reason: 'Insufficient gold or rice' };
    if (r.ctx.city.order >= 100) return { ok: false, reason: 'Order already maxed' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const g = s.generals[c.generalId];
    if (!city || !g) return invalid();
    const gov = governorOf(s, c.cityId) ?? g;
    const base = Math.round((c.gold / 100) * (gov.virtue / 6) + (c.rice / 100) * (gov.virtue / 9));
    return {
      summary: `统治度 +${Math.max(1, base - 1)}~${base + 2}`,
      odds: 1,
      deltas: { order: `+${Math.max(1, base - 1)}~${base + 2}`, gold: -c.gold, rice: -c.rice },
      why: [`太守德 ${gov.virtue}`, `金 ${c.gold} / 米 ${c.rice}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const gov = governorOf(s, c.cityId) ?? r.ctx.general;
    const gain = randInt(
      s,
      Math.max(
        1,
        Math.round((c.gold / 100) * (gov.virtue / 6) + (c.rice / 100) * (gov.virtue / 9)) - 1,
      ),
      Math.round((c.gold / 100) * (gov.virtue / 6) + (c.rice / 100) * (gov.virtue / 9)) + 2,
    );
    r.ctx.city.gold -= c.gold;
    r.ctx.city.rice -= c.rice;
    r.ctx.city.order = clamp(r.ctx.city.order + gain, 0, 100);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'appease',
      text: `统治度 +${gain}`,
    });
  },
};

const searchHandler: Handler<Extract<Command, { type: 'search' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const g = s.generals[c.generalId];
    if (!city || !g) return invalid();
    const freeHere = s.generals.filter((x) => x.status === 'free' && x.location.cityId === city.id);
    const odds = clamp(0.2 + g.virtue / 220, 0.2, 0.92);
    return {
      summary: `搜索：${Math.round(odds * 100)}% 有收获`,
      odds,
      deltas: {},
      why: [
        `德行 ${g.virtue}`,
        freeHere.length > 0 ? `传闻 ${freeHere[0]!.key} 在此` : '可能有金/米/宝',
      ],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const city = r.ctx.city;
    const g = r.ctx.general;
    const odds = clamp(0.2 + g.virtue / 220, 0.2, 0.92);
    spend(s, r.ctx, c);
    if (nextRandom(s) > odds) {
      ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'nothing' });
      return;
    }
    const freeHere = s.generals.filter((x) => x.status === 'free' && x.location.cityId === city.id);
    // 高德更容易招到在野武将 [V]
    if (freeHere.length > 0 && nextRandom(s) < clamp(0.35 + g.virtue / 200, 0.2, 0.85)) {
      const target = freeHere[Math.floor(nextRandom(s) * freeHere.length)]!;
      target.status = 'active';
      target.factionId = city.ownerId!;
      target.usedThisMonth = true;
      target.loyalty = clamp(50 + Math.round(g.virtue / 3), 50, 90);
      ev.push({
        type: 'search',
        cityId: city.id,
        generalId: g.id,
        found: 'general',
        targetId: target.id,
      });
      return;
    }
    const roll = nextRandom(s);
    const rollItem = (n: number) => nextRandom(s) * n;
    if (roll < 0.45) {
      const amount = randInt(s, 100, 400);
      city.gold = clamp(city.gold + amount, 0, RULES.maxGold);
      ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'gold', amount });
    } else if (roll < 0.8) {
      const amount = randInt(s, 200, 700);
      city.rice = clamp(city.rice + amount, 0, RULES.maxRice);
      ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'rice', amount });
    } else if (roll < 0.9) {
      if (city.treasure < RULES.maxTreasure) {
        city.treasure += 1;
        ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'treasure', amount: 1 });
      } else {
        const amount = randInt(s, 100, 300);
        city.gold = clamp(city.gold + amount, 0, RULES.maxGold);
        ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'gold', amount });
      }
    } else {
      // 探索偶得名马 / 兵书：直接装备在探索者身上 [推定]
      const got = grantTreasureItem(g, rollItem);
      if (got) {
        ev.push({
          type: 'search',
          cityId: city.id,
          generalId: g.id,
          found: 'item',
          itemId: got.id,
        });
      } else {
        const amount = randInt(s, 100, 300);
        city.gold = clamp(city.gold + amount, 0, RULES.maxGold);
        ev.push({ type: 'search', cityId: city.id, generalId: g.id, found: 'gold', amount });
      }
    }
  },
};

const moveGeneralHandler: Handler<Extract<Command, { type: 'moveGeneral' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.fromId, c.generalId);
    if (!r.ok) return r;
    if (c.toId === c.fromId) return { ok: false, reason: 'Same city' };
    const dest = s.cities[c.toId];
    if (!dest) return { ok: false, reason: 'Invalid destination' };
    if (!findEdge(c.fromId, c.toId))
      return { ok: false, reason: 'Cities are not connected by road' };
    if (dest.ownerId !== undefined && dest.ownerId !== r.ctx.city.ownerId) {
      return { ok: false, reason: 'Can only move to your own or empty city' };
    }
    const destGens = cityGenerals(s, dest.id);
    if (destGens.length >= RULES.maxGeneralsPerCity)
      return { ok: false, reason: 'Destination city is full' };
    if (cityGenerals(s, c.fromId).filter((g) => g.status === 'active').length <= 1) {
      return { ok: false, reason: 'Must leave at least 1 general in city' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const dest = s.cities[c.toId];
    if (!g || !dest) return invalid();
    return {
      summary: `移动 ${g.key} → ${dest.key}`,
      odds: 1,
      deltas: {},
      why: [`兵力 ${g.troops}`, '不携带金米'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.fromId, c.generalId);
    if (!r.ok) return;
    const dest = s.cities[c.toId]!;
    r.ctx.general.location = { kind: 'city', cityId: dest.id };
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.fromId,
      generalId: c.generalId,
      kind: 'move',
      text: `→ ${dest.key}`,
    });
  },
};

/* ------------------------------------------------------------------ 人事 */

const rewardGeneralHandler: Handler<Extract<Command, { type: 'rewardGeneral' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!Number.isSafeInteger(c.gold) || c.gold <= 0 || c.gold > r.ctx.city.gold) {
      return { ok: false, reason: 'Insufficient gold' };
    }
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    if (t.loyalty >= RULES.loyaltyRewardThreshold)
      return { ok: false, reason: 'Loyalty already 90+' };
    if (t.id === s.factions[r.ctx.faction.id]?.rulerId)
      return { ok: false, reason: 'Cannot reward the ruler' };
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const t = s.generals[c.targetId];
    if (!g || !t) return invalid();
    const gain = clamp(Math.round(c.gold / 12 + g.virtue / 20), 1, 20);
    return {
      summary: `忠诚 +${gain}`,
      odds: 1,
      deltas: { loyalty: `+${gain}`, gold: -c.gold },
      why: [`君主德 ${g.virtue}`, `当前忠诚 ${t.loyalty}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return;
    const gain = clamp(Math.round(c.gold / 12 + r.ctx.general.virtue / 20), 1, 20);
    r.ctx.city.gold -= c.gold;
    t.loyalty = clamp(t.loyalty + gain, 0, 100);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'reward',
      text: `${t.key} 忠诚 +${gain}`,
    });
  },
};

/** 赏赐宝物：原版宝物价值高于金，一次可大幅提升忠诚 [D] */
const grantTreasureHandler: Handler<Extract<Command, { type: 'grantTreasure' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (r.ctx.city.treasure < 1) return { ok: false, reason: 'Insufficient treasure' };
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    if (t.loyalty >= 100) return { ok: false, reason: 'Loyalty is already 100' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.targetId];
    const city = s.cities[c.cityId];
    if (!t || !city) return invalid();
    return {
      summary: `赏宝：忠诚 +${RULES.treasureLoyaltyGain}`,
      odds: 1,
      deltas: { loyalty: `+${RULES.treasureLoyaltyGain}`, treasure: -1 },
      why: [`当前忠诚 ${t.loyalty}`, `城中有宝 ${city.treasure}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return;
    r.ctx.city.treasure -= 1;
    const gain = RULES.treasureLoyaltyGain;
    t.loyalty = clamp(t.loyalty + gain, 0, 100);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'treasure',
      text: `${t.key} 忠诚 +${gain}`,
    });
  },
};

/** 没收装备：剥夺同城武将的武器/防具（装备作废，忠诚下降）[推定] */
const seizeGearHandler: Handler<Extract<Command, { type: 'seizeGear' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.weaponShop) return { ok: false, reason: 'No armory in this city' };
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    if (t.id === c.generalId) return { ok: false, reason: 'Cannot seize your own gear' };
    if (
      t.weaponId === undefined &&
      t.armorId === undefined &&
      t.horseId === undefined &&
      t.bookId === undefined
    ) {
      return { ok: false, reason: 'Target has no gear' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.targetId];
    if (!t) return invalid();
    const names = [t.weaponId, t.armorId, t.horseId, t.bookId]
      .filter((id): id is number => id !== undefined)
      .map((id) => itemById(id)?.name.zh ?? '装备');
    return {
      summary: `没收 ${names.join('、')}`,
      odds: 1,
      deltas: { loyalty: -8 },
      why: ['装备作废', '被没收者忠诚 -8'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return;
    const got: string[] = [];
    for (const key of ['weaponId', 'armorId', 'horseId', 'bookId'] as const) {
      const id = t[key];
      if (id === undefined) continue;
      got.push(itemById(id)?.name.zh ?? '装备');
      delete t[key];
    }
    t.loyalty = clamp(t.loyalty - 8, 0, 100);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'seize',
      text: `没收 ${t.key} 的 ${got.join('、')}`,
    });
  },
};

const rewardPeopleHandler: Handler<Extract<Command, { type: 'rewardPeople' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (c.gold > 0 || c.rice > 0) {
      if (c.gold > r.ctx.city.gold) return { ok: false, reason: 'Insufficient gold' };
      if (c.rice > r.ctx.city.rice) return { ok: false, reason: 'Insufficient rice' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    if (!city) return invalid();
    return {
      summary: `赏民：金 -${c.gold} 米 -${c.rice}`,
      odds: 1,
      deltas: { gold: -c.gold, rice: -c.rice },
      why: ['与【安抚百姓】同效'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    r.ctx.city.gold = Math.max(0, r.ctx.city.gold - c.gold);
    r.ctx.city.rice = Math.max(0, r.ctx.city.rice - c.rice);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'reward_people',
      text: '民心稍安',
    });
  },
};

const stockpileHandler: Handler<Extract<Command, { type: 'stockpile' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.fromId, c.generalId);
    if (!r.ok) return r;
    if (c.toId === c.fromId) return { ok: false, reason: 'Same city' };
    const dest = s.cities[c.toId];
    if (!dest) return { ok: false, reason: 'Invalid destination' };
    if (!findEdge(c.fromId, c.toId))
      return { ok: false, reason: 'Cities are not connected by road' };
    if (dest.ownerId !== r.ctx.city.ownerId)
      return { ok: false, reason: 'Can only transport to your own city' };
    if (c.gold < 0 || c.rice < 0 || c.treasure < 0) return { ok: false, reason: 'Invalid amount' };
    if (c.gold > r.ctx.city.gold || c.rice > r.ctx.city.rice || c.treasure > r.ctx.city.treasure) {
      return { ok: false, reason: 'Insufficient resources' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const dest = s.cities[c.toId];
    if (!dest) return invalid();
    return {
      summary: `输送至 ${dest.key}: 金${c.gold} 米${c.rice} 宝${c.treasure}`,
      odds: 1,
      deltas: { gold: -c.gold, rice: -c.rice, treasure: -c.treasure },
      why: ['必须道路相连'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.fromId, c.generalId);
    if (!r.ok) return;
    const dest = s.cities[c.toId]!;
    r.ctx.city.gold -= c.gold;
    r.ctx.city.rice -= c.rice;
    r.ctx.city.treasure -= c.treasure;
    dest.gold = clamp(dest.gold + c.gold, 0, RULES.maxGold);
    dest.rice = clamp(dest.rice + c.rice, 0, RULES.maxRice);
    dest.treasure = clamp(dest.treasure + c.treasure, 0, RULES.maxTreasure);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.fromId,
      generalId: c.generalId,
      kind: 'stockpile',
      text: `→ ${dest.key}`,
    });
  },
};

const conscriptHandler: Handler<Extract<Command, { type: 'conscript' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!Number.isSafeInteger(c.amount) || c.amount <= 0)
      return { ok: false, reason: 'Amount must be a positive integer' };
    if (r.ctx.general.troops + c.amount > RULES.maxTroopsPerGeneral) {
      return { ok: false, reason: 'Exceeds troop capacity' };
    }
    const cost = Math.ceil((c.amount / 100) * RULES.goldPer100Troops);
    if (r.ctx.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    const g = s.generals[c.generalId];
    if (!city || !g) return invalid();
    const cost = Math.ceil((c.amount / 100) * RULES.goldPer100Troops);
    return {
      summary: `征兵 +${c.amount}（金 -${cost}）`,
      odds: 1,
      deltas: { troops: c.amount, gold: -cost },
      why: [`每100兵付 ${RULES.goldPer100Troops} 金`, `上限 ${RULES.maxTroopsPerGeneral}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const cost = Math.ceil((c.amount / 100) * RULES.goldPer100Troops);
    r.ctx.city.gold -= cost;
    r.ctx.general.troops = clamp(r.ctx.general.troops + c.amount, 0, RULES.maxTroopsPerGeneral);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'conscript',
      text: `+${c.amount}`,
    });
  },
};

const scoutHandler: Handler<Extract<Command, { type: 'scout' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!s.cities[c.targetCityId]) return { ok: false, reason: 'Invalid target city' };
    if (c.targetCityId === c.cityId)
      return { ok: false, reason: 'Scout your own city is pointless' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.cities[c.targetCityId];
    if (!t) return invalid();
    return {
      summary: `侦察 ${t.key}`,
      odds: 1,
      deltas: {},
      why: ['查明敌方城池与武将'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = s.cities[c.targetCityId]!;
    const gens = cityGenerals(s, t.id);
    t.intel[r.ctx.faction.id] = {
      turn: s.turnSerial,
      gold: t.gold,
      rice: t.rice,
      land: t.land,
      industry: t.industry,
      pop: t.pop,
      order: t.order,
      troops: gens.reduce((a, g) => a + g.troops, 0),
      generals: gens.length,
    };
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'scout',
      text: t.key,
    });
  },
};

const appointGovernorHandler: Handler<Extract<Command, { type: 'appointGovernor' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId, false);
    if (!r.ok) return r;
    const t = targetInCity(s, r.ctx.city, c.governorId);
    if (!t) return { ok: false, reason: 'Invalid governor' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.governorId];
    if (!t) return invalid();
    return {
      summary: `任命 ${t.key} 为太守`,
      odds: 1,
      deltas: {},
      why: ['不消耗命令书', '德高者提升统治度快'],
      cost: 0,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId, false);
    if (!r.ok) return;
    r.ctx.city.governorId = c.governorId;
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'appoint',
      text: `${c.governorId}`,
    });
  },
};

/* ------------------------------------------------------------------ 外交（计谋） */

const allianceHandler: Handler<Extract<Command, { type: 'alliance' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    const target = s.factions[c.targetFactionId];
    if (!target || !target.alive || target.id === r.ctx.faction.id)
      return { ok: false, reason: 'Invalid faction' };
    if (!Number.isSafeInteger(c.giftGold) || c.giftGold < 0 || c.giftGold > r.ctx.city.gold) {
      return { ok: false, reason: 'Insufficient gold' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const target = s.factions[c.targetFactionId];
    if (!g || !target) return invalid();
    const ruler = s.generals[target.rulerId]!;
    const odds = clamp(
      0.18 + g.int / 320 + g.virtue / 420 + c.giftGold / 800 + ruler.virtue / 900,
      0.05,
      0.95,
    );
    return {
      summary: `同盟：${Math.round(odds * 100)}%`,
      odds,
      deltas: { gold: -c.giftGold },
      why: [`智力 ${g.int}`, `德行 ${g.virtue}`, `礼金 ${c.giftGold}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const target = s.factions[c.targetFactionId]!;
    r.ctx.city.gold -= c.giftGold;
    const odds = clamp(
      0.25 + r.ctx.general.int / 300 + r.ctx.general.virtue / 400 + c.giftGold / 800,
      0.05,
      0.95,
    );
    spend(s, r.ctx, c);
    if (nextRandom(s) < odds) {
      r.ctx.faction.alliances[target.id] = { monthsLeft: 12 };
      target.alliances[r.ctx.faction.id] = { monthsLeft: 12 };
      ev.push({ type: 'alliance', a: r.ctx.faction.id, b: target.id, months: 12 });
    } else {
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'alliance_fail',
        text: target.key,
      });
    }
  },
};

const alienateHandler: Handler<Extract<Command, { type: 'alienate' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    const t = s.generals[c.targetGeneralId];
    if (!t || t.status !== 'active' || t.factionId === r.ctx.faction.id)
      return { ok: false, reason: 'Invalid target' };
    if (t.loyalty >= RULES.alienateLoyaltyLimit)
      return { ok: false, reason: 'Loyalty 90+ cannot be alienated' };
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const t = s.generals[c.targetGeneralId];
    if (!g || !t) return invalid();
    const odds = clamp(0.5 + (g.int - t.int) / 200 + (g.virtue - t.loyalty) / 300, 0.1, 0.95);
    const drop = clamp(Math.round((g.int - 20) / 12), 3, 25);
    return {
      summary: `离间 ${t.key}：${Math.round(odds * 100)}%`,
      odds,
      deltas: { loyalty: `-${drop}` },
      why: [`智力 ${g.int} vs ${t.int}`, `目标忠诚 ${t.loyalty}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = s.generals[c.targetGeneralId]!;
    const odds = clamp(
      0.5 +
        (r.ctx.general.int - t.int) / 200 +
        (r.ctx.general.virtue - t.loyalty) / 300 +
        traitEffect(r.ctx.general).charm,
      0.1,
      0.95,
    );
    spend(s, r.ctx, c);
    if (nextRandom(s) < odds) {
      const drop = clamp(Math.round((r.ctx.general.int - 20) / 12), 3, 25);
      t.loyalty = clamp(t.loyalty - drop, 0, 100);
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'alienate',
        text: `${t.key} 忠诚 -${drop}`,
      });
    } else {
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'alienate_fail',
        text: t.key,
      });
    }
  },
};

const wooHandler: Handler<Extract<Command, { type: 'woo' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    const t = s.generals[c.targetGeneralId];
    if (!t || t.status !== 'active' || t.factionId === r.ctx.faction.id)
      return { ok: false, reason: 'Invalid target' };
    if (t.loyalty >= 50) return { ok: false, reason: 'Target loyalty must be below 50' };
    const ruler = s.factions[t.factionId!]?.rulerId;
    if (t.id === ruler) return { ok: false, reason: 'Cannot woo the ruler' };
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const t = s.generals[c.targetGeneralId];
    if (!g || !t) return invalid();
    const odds = clamp(0.35 + (g.virtue - t.loyalty) / 120 + (g.int - t.int) / 300, 0.05, 0.95);
    return {
      summary: `劝降 ${t.key}：${Math.round(odds * 100)}%`,
      odds,
      deltas: {},
      why: [`对方忠诚 ${t.loyalty}`, `德行 ${g.virtue}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = s.generals[c.targetGeneralId]!;
    const odds = clamp(
      0.35 +
        (r.ctx.general.virtue - t.loyalty) / 120 +
        (r.ctx.general.int - t.int) / 300 +
        traitEffect(r.ctx.general).charm,
      0.05,
      0.95,
    );
    spend(s, r.ctx, c);
    if (nextRandom(s) < odds) {
      const from = t.factionId;
      t.factionId = r.ctx.faction.id;
      t.loyalty = 60;
      ev.push({
        type: 'defect',
        generalId: t.id,
        ...(from !== undefined ? { fromFactionId: from } : {}),
        toFactionId: r.ctx.faction.id,
      });
    } else {
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'woo_fail',
        text: t.key,
      });
    }
  },
};

/* ------------------------------------------------------------------ 设施 */

const studyHandler: Handler<Extract<Command, { type: 'study' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.school) return { ok: false, reason: 'No school in this city' };
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    if (t.int >= RULES.studyIntCap) return { ok: false, reason: 'Intelligence is 80 or above' };
    const cost =
      t.int < 30
        ? RULES.studyCostByInt.low
        : t.int < 60
          ? RULES.studyCostByInt.mid
          : RULES.studyCostByInt.high;
    if (r.ctx.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.targetId];
    const city = s.cities[c.cityId];
    if (!t || !city) return invalid();
    const cost =
      t.int < 30
        ? RULES.studyCostByInt.low
        : t.int < 60
          ? RULES.studyCostByInt.mid
          : RULES.studyCostByInt.high;
    return {
      summary: `读书：智力 +5~12（金 -${cost}）`,
      odds: 1,
      deltas: { int: '+5~12', gold: -cost },
      why: [`当前智力 ${t.int}`, '智力 80 后不可再学'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return;
    const cost =
      t.int < 30
        ? RULES.studyCostByInt.low
        : t.int < 60
          ? RULES.studyCostByInt.mid
          : RULES.studyCostByInt.high;
    r.ctx.city.gold -= cost;
    const gain = t.int >= 70 ? randInt(s, 5, 10) : randInt(s, 5, 12);
    t.int = clamp(t.int + gain, 0, 100);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'study',
      text: `${t.key} 智 +${gain}`,
    });
  },
};

const healHandler: Handler<Extract<Command, { type: 'heal' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.hospital) return { ok: false, reason: 'No hospital in this city' };
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    if (!t.wounded) return { ok: false, reason: 'Target is not wounded' };
    if (r.ctx.city.gold < RULES.healCost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.targetId];
    if (!t) return invalid();
    return {
      summary: `疗伤：体力恢复（金 -${RULES.healCost}）`,
      odds: 1,
      deltas: { hp: '+10', gold: -RULES.healCost },
      why: [`当前体力上限 ${t.hp}`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return;
    r.ctx.city.gold -= RULES.healCost;
    t.wounded = false;
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'heal',
      text: t.key,
    });
  },
};

const buyWeaponHandler: Handler<Extract<Command, { type: 'buyWeapon' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.weaponShop)
      return { ok: false, reason: 'No weapon shop in this city' };
    const t = targetInCity(s, r.ctx.city, c.targetId);
    if (!t) return { ok: false, reason: 'Invalid target' };
    const item = itemById(c.itemId);
    if (!item) return { ok: false, reason: 'Invalid item' };
    // 武库等级限制可购装备档次（原版各城武库不同）[V]
    if ((item.atk ?? item.def ?? 0) > weaponTierMax(r.ctx.city.facilities.weaponTier)) {
      return { ok: false, reason: 'Item not sold here' };
    }
    if (r.ctx.city.gold < item.price) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const t = s.generals[c.targetId];
    const item = itemById(c.itemId);
    if (!t || !item) return invalid();
    return {
      summary: `购买 ${item.key}（${item.kind === 'weapon' ? `攻+${item.atk}` : `防+${item.def}`}）`,
      odds: 1,
      deltas: { gold: -item.price },
      why: [`武将 ${t.key}`, `价格 ${item.price} 金`],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const item = itemById(c.itemId);
    if (!item) return;
    r.ctx.city.gold -= item.price;
    const t = s.generals[c.targetId]!;
    if (item.kind === 'weapon') t.weaponId = item.id;
    else t.armorId = item.id;
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'equip',
      text: `${item.key}`,
    });
  },
};

const sellTreasureHandler: Handler<Extract<Command, { type: 'sellTreasure' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.shop) return { ok: false, reason: 'No shop in this city' };
    if (!Number.isSafeInteger(c.amount) || c.amount <= 0 || c.amount > r.ctx.city.treasure) {
      return { ok: false, reason: 'Insufficient treasure' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    return {
      summary: `卖宝 +${c.amount * RULES.treasureGoldRate} 金`,
      odds: 1,
      deltas: { gold: c.amount * RULES.treasureGoldRate, treasure: -c.amount },
      why: ['1宝 = 100金'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const gain = c.amount * RULES.treasureGoldRate;
    r.ctx.city.treasure -= c.amount;
    r.ctx.city.gold = clamp(r.ctx.city.gold + gain, 0, RULES.maxGold);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'sell_treasure',
      text: `+${gain} 金`,
    });
  },
};

const buildFacilityHandler: Handler<Extract<Command, { type: 'buildFacility' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    const f = r.ctx.city.facilities;
    if (c.facility === 'weaponUpgrade') {
      if (!f.weaponShop) return { ok: false, reason: 'No armory in this city' };
      if (f.weaponTier >= 2) return { ok: false, reason: 'Armory is already max tier' };
    } else if (f[c.facility]) {
      return { ok: false, reason: 'Facility already built' };
    }
    if (r.ctx.city.order < RULES.facilityMinOrder)
      return { ok: false, reason: 'Order is too low to build' };
    const cost = buildCost(c.facility, f.weaponTier);
    if (r.ctx.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.cityId];
    if (!city) return invalid();
    const cost = buildCost(c.facility, city.facilities.weaponTier);
    const label =
      c.facility === 'weaponUpgrade'
        ? `武库升至 ${city.facilities.weaponTier + 1} 级`
        : `兴建${FACILITY_NAME[c.facility]}`;
    return {
      summary: `${label}（金 -${cost}）`,
      odds: 1,
      deltas: { gold: -cost, order: '+2' },
      why: [`当前统治度 ${city.order}`, '需统治度 ≥ 40'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const f = r.ctx.city.facilities;
    const cost = buildCost(c.facility, f.weaponTier);
    r.ctx.city.gold -= cost;
    if (c.facility === 'weaponUpgrade') {
      f.weaponTier = clamp(f.weaponTier + 1, 0, 2);
    } else {
      f[c.facility] = true;
    }
    r.ctx.city.order = clamp(r.ctx.city.order + 2, 0, RULES.maxOrder);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'build',
      text:
        c.facility === 'weaponUpgrade'
          ? `武库 ${f.weaponTier} 级`
          : `${FACILITY_NAME[c.facility]}落成`,
    });
  },
};

const FACILITY_NAME: Record<'shop' | 'school' | 'hospital' | 'weaponShop', string> = {
  shop: '商店',
  school: '学校',
  hospital: '医院',
  weaponShop: '武库',
};

function buildCost(
  kind: 'shop' | 'school' | 'hospital' | 'weaponShop' | 'weaponUpgrade',
  tier: number,
): number {
  if (kind === 'weaponUpgrade') return RULES.weaponUpgradeCost[Math.min(2, tier + 1)] ?? 1500;
  return RULES.facilityCost[kind];
}

const buyRiceHandler: Handler<Extract<Command, { type: 'buyRice' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.shop) return { ok: false, reason: 'No shop in this city' };
    if (!Number.isSafeInteger(c.rice) || c.rice <= 0)
      return { ok: false, reason: 'Invalid amount' };
    const cost = Math.ceil(c.rice / 2);
    if (r.ctx.city.gold < cost) return { ok: false, reason: 'Insufficient gold' };
    if (r.ctx.city.rice + c.rice > RULES.maxRice) return { ok: false, reason: 'Granary full' };
    return { ok: true };
  },
  forecast(s, c) {
    const cost = Math.ceil(c.rice / 2);
    return {
      summary: `买米 +${c.rice}（金 -${cost}）`,
      odds: 1,
      deltas: { rice: c.rice, gold: -cost },
      why: ['2金 = 1米'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const cost = Math.ceil(c.rice / 2);
    r.ctx.city.gold -= cost;
    r.ctx.city.rice = clamp(r.ctx.city.rice + c.rice, 0, RULES.maxRice);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'buy_rice',
      text: `+${c.rice}`,
    });
  },
};

const sellRiceHandler: Handler<Extract<Command, { type: 'sellRice' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return r;
    if (!r.ctx.city.facilities.shop) return { ok: false, reason: 'No shop in this city' };
    if (!Number.isSafeInteger(c.rice) || c.rice <= 0 || c.rice > r.ctx.city.rice) {
      return { ok: false, reason: 'Insufficient rice' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const gain = Math.floor(c.rice / 2);
    return {
      summary: `卖米 +${gain} 金`,
      odds: 1,
      deltas: { gold: gain, rice: -c.rice },
      why: ['2米 = 1金'],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId);
    if (!r.ok) return;
    const gain = Math.floor(c.rice / 2);
    r.ctx.city.rice -= c.rice;
    r.ctx.city.gold = clamp(r.ctx.city.gold + gain, 0, RULES.maxGold);
    spend(s, r.ctx, c);
    ev.push({
      type: 'taskDone',
      cityId: c.cityId,
      generalId: c.generalId,
      kind: 'sell_rice',
      text: `+${gain} 金`,
    });
  },
};

/* ------------------------------------------------------------------ 俘虏 */

const captiveHandler: Handler<Extract<Command, { type: 'captiveAction' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.cityId, c.generalId, false);
    if (!r.ok) return r;
    const t = s.generals[c.targetId];
    if (!t || t.status !== 'captured' || t.location.cityId !== c.cityId) {
      return { ok: false, reason: 'Target is not a captive in this city' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const g = s.generals[c.generalId];
    const t = s.generals[c.targetId];
    if (!g || !t) return invalid();
    if (c.action === 'recruit') {
      const odds = clamp(0.2 + (g.virtue - t.loyalty) / 150, 0.05, 0.9);
      return {
        summary: `招降：${Math.round(odds * 100)}%`,
        odds,
        deltas: {},
        why: [`德行 ${g.virtue}`, `忠诚 ${t.loyalty}`],
        cost: 0,
      };
    }
    return {
      summary: c.action === 'release' ? '释放（+德望）' : '处斩（永绝后患）',
      odds: 1,
      deltas: {},
      why: [],
      cost: 0,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.cityId, c.generalId, false);
    if (!r.ok) return;
    const t = s.generals[c.targetId]!;
    if (c.action === 'recruit') {
      const odds = clamp(0.2 + (r.ctx.general.virtue - t.loyalty) / 150, 0.05, 0.9);
      if (nextRandom(s) < odds) {
        t.status = 'active';
        t.factionId = r.ctx.faction.id;
        t.loyalty = 55;
      } else {
        ev.push({
          type: 'recruit',
          cityId: c.cityId,
          generalId: c.generalId,
          targetId: t.id,
          success: false,
        });
        return;
      }
      ev.push({
        type: 'recruit',
        cityId: c.cityId,
        generalId: c.generalId,
        targetId: t.id,
        success: true,
      });
    } else if (c.action === 'release') {
      t.status = 'free';
      delete t.factionId;
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'release',
        text: t.key,
      });
    } else {
      t.status = 'dead';
      delete t.factionId;
      ev.push({
        type: 'taskDone',
        cityId: c.cityId,
        generalId: c.generalId,
        kind: 'execute',
        text: t.key,
      });
    }
  },
};

/* ------------------------------------------------------------------ 出征 */

const marchHandler: Handler<Extract<Command, { type: 'march' }>> = {
  validate(s, c) {
    const r = getCtx(s, c.fromId, c.generalIds[0] ?? (0 as GeneralId));
    if (!r.ok) return r;
    if (c.toId === c.fromId) return { ok: false, reason: 'Cannot march to same city' };
    const dest = s.cities[c.toId];
    if (!dest) return { ok: false, reason: 'Invalid destination city' };
    if (!findEdge(c.fromId, c.toId))
      return { ok: false, reason: 'Cities are not connected by road' };
    if (dest.ownerId === r.ctx.city.ownerId)
      return { ok: false, reason: 'Destination already yours' };
    if ((r.ctx.faction.alliances[dest.ownerId ?? -1]?.monthsLeft ?? 0) > 0) {
      return { ok: false, reason: 'Cannot attack an ally' };
    }
    if (new Set(c.generalIds).size !== c.generalIds.length)
      return { ok: false, reason: 'Duplicate commander' };
    if (c.generalIds.length === 0) return { ok: false, reason: 'Select at least 1 general' };
    if (c.generalIds.length > RULES.maxUnitsPerSide)
      return { ok: false, reason: 'Max 10 generals per battle' };
    for (const gid of c.generalIds) {
      const g = s.generals[gid];
      if (
        !g ||
        g.status !== 'active' ||
        g.factionId !== r.ctx.faction.id ||
        g.location.cityId !== c.fromId
      ) {
        return { ok: false, reason: 'Invalid general' };
      }
      if (g.usedThisMonth) return { ok: false, reason: 'General already acted this month' };
      if (g.troops <= 0) return { ok: false, reason: 'General has no troops' };
    }
    if (!Number.isSafeInteger(c.rice) || c.rice < 0 || c.rice > r.ctx.city.rice) {
      return { ok: false, reason: 'Insufficient rice' };
    }
    if (!Number.isSafeInteger(c.gold) || c.gold < 0 || c.gold > r.ctx.city.gold) {
      return { ok: false, reason: 'Insufficient gold' };
    }
    return { ok: true };
  },
  forecast(s, c) {
    const city = s.cities[c.fromId];
    const dest = s.cities[c.toId];
    if (!city || !dest) return invalid();
    const gens = c.generalIds.map((id) => s.generals[id]).filter(Boolean) as General[];
    const troops = gens.reduce((a, g) => a + g.troops, 0);
    const defGens = cityGenerals(s, dest.id);
    const defTroops = defGens.reduce((a, g) => a + g.troops, 0);
    const power =
      troops * (1 + gens.reduce((a, g) => a + Math.max(g.war, g.int), 0) / gens.length / 200);
    const defPower = defTroops * (1.25 + dest.order / 200);
    const odds = clamp(power / (power + defPower + 1), 0.02, 0.98);
    return {
      summary: `出征 ${dest.key}：${Math.round(odds * 100)}%`,
      odds,
      deltas: { rice: -c.rice, gold: -c.gold },
      why: [
        `我军 ${troops} 兵 ${gens.length} 将`,
        `敌军 ${defTroops} 兵 ${defGens.length} 将`,
        `城防 统治度 ${dest.order}`,
      ],
      cost: 1,
    };
  },
  execute(s, c, ev) {
    const r = getCtx(s, c.fromId, c.generalIds[0]!);
    if (!r.ok) return;
    r.ctx.city.rice -= c.rice;
    r.ctx.city.gold -= c.gold;
    for (const gid of c.generalIds) {
      s.generals[gid]!.usedThisMonth = true;
    }
    if (consumesBook(c))
      r.ctx.faction.commandBooksLeft = Math.max(0, r.ctx.faction.commandBooksLeft - 1);
    ev.push({ type: 'march', fromCityId: c.fromId, toCityId: c.toId, factionId: r.ctx.faction.id });
  },
};

/* ------------------------------------------------------------------ 回合 */

const endTurnHandler: Handler<Extract<Command, { type: 'endTurn' }>> = {
  validate(s) {
    if (s.phase !== 'orders') return phaseError;
    return { ok: true };
  },
  forecast() {
    return { summary: '结束本月，结算内政与 AI', odds: 1, deltas: {}, why: [], cost: 0 };
  },
  execute() {
    /* 由 pipeline 处理 */
  },
};

const endSessionHandler: Handler<Extract<Command, { type: 'endSession' }>> = {
  validate() {
    return { ok: true };
  },
  forecast() {
    return { summary: '结束本月（不消耗命令书）', odds: 1, deltas: {}, why: [], cost: 0 };
  },
  execute() {
    /* 由 pipeline 处理 */
  },
};

/* ------------------------------------------------------------------ 注册表 */

export type Registry = { [K in Command['type']]: Handler<Extract<Command, { type: K }>> };

export const registry: Registry = {
  develop: developHandler as Handler<Command>,
  floodControl: floodControlHandler as Handler<Command>,
  appease: appeaseHandler as Handler<Command>,
  search: searchHandler as Handler<Command>,
  moveGeneral: moveGeneralHandler as Handler<Command>,
  rewardGeneral: rewardGeneralHandler as Handler<Command>,
  grantTreasure: grantTreasureHandler as Handler<Command>,
  seizeGear: seizeGearHandler as Handler<Command>,
  rewardPeople: rewardPeopleHandler as Handler<Command>,
  stockpile: stockpileHandler as Handler<Command>,
  conscript: conscriptHandler as Handler<Command>,
  scout: scoutHandler as Handler<Command>,
  appointGovernor: appointGovernorHandler as Handler<Command>,
  march: marchHandler as Handler<Command>,
  alliance: allianceHandler as Handler<Command>,
  alienate: alienateHandler as Handler<Command>,
  woo: wooHandler as Handler<Command>,
  study: studyHandler as Handler<Command>,
  heal: healHandler as Handler<Command>,
  buyWeapon: buyWeaponHandler as Handler<Command>,
  sellTreasure: sellTreasureHandler as Handler<Command>,
  buyRice: buyRiceHandler as Handler<Command>,
  sellRice: sellRiceHandler as Handler<Command>,
  buildFacility: buildFacilityHandler as Handler<Command>,
  captiveAction: captiveHandler as Handler<Command>,
  endTurn: endTurnHandler as Handler<Command>,
  endSession: endSessionHandler as Handler<Command>,
} as Registry;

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
