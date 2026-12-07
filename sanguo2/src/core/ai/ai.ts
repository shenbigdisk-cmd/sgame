import { RULES, clamp } from '../rules';
import type { GameEvent } from '../events';
import { getAdjacency } from '../graph';
import { cityGenerals, factionCities, generalWar, governorOf } from '../selectors';
import type { City, Faction, FactionId, GameState, General } from '../types';
import { nextRandom } from '../rng';
import { quickResolve } from '../battle/auto';
import itemsRaw from '../../../content/base/items.json';
import type { ItemDef } from '@content/schemas';

const ITEMS = itemsRaw as ItemDef[];
/** 武库档次 → 可买装备上限（与 commands 的 weaponTierMax 一致） */
const TIER_TOP = [7, 13, 20] as const;

interface Plan {
  city: City;
  general: General;
  score: number;
}

/**
 * 对玩家用兵所需优势 [推定]：
 * 难度基数（2.4 / 1.9 / 1.5）再按性格修正——好战降低门槛，谨慎与重名提高门槛。
 */
export function attackNeed(
  difficulty: number,
  p: { aggression: number; caution: number; honor: number },
): number {
  const base = [2.4, 1.9, 1.5][clamp(difficulty, 0, 2)] ?? 1.9;
  return base - p.aggression * 0.25 + p.caution * 0.15 - p.honor * 0.05;
}

/** 边境城：与不同势力（含空城）的城池相邻 */
function borderCities(s: GameState, faction: Faction): City[] {
  return factionCities(s, faction.id).filter((city) =>
    (getAdjacency()[city.id] ?? []).some((e) => {
      const n = s.cities[e.to];
      return n && n.ownerId !== faction.id;
    }),
  );
}

export interface MarchOrder {
  from: number;
  to: number;
  factionId: number;
  generalIds: number[];
}

/** 由 AI 发起一场战斗：玩家为目标时返回给 UI 处理，否则快速结算 */
export function launchAiBattle(
  s: GameState,
  ev: GameEvent[],
  order: MarchOrder,
): { battle: boolean } {
  const city = s.cities[order.from]!;
  const rice = Math.min(city.rice, Math.max(300, 500));
  city.rice -= rice;
  ev.push({
    type: 'march',
    fromCityId: order.from as never,
    toCityId: order.to as never,
    factionId: order.factionId as never,
  });
  const target = s.cities[order.to]!;
  const targetIsPlayer =
    target.ownerId !== undefined && s.factions[target.ownerId]?.isPlayer === true;
  if (targetIsPlayer) {
    s.flags.pendingAiMarch = JSON.stringify(order);
    return { battle: true };
  }
  // 非玩家目标 → 快速结算
  quickResolve(
    s,
    order.to as never,
    order.factionId as never,
    order.generalIds as never[],
    ev,
    order.from as never,
  );
  return { battle: false };
}

/**
 * 依次让 AI 势力行动，命令书用尽为止。
 * 若需要玩家介入战斗，则记录进度并返回 battle=true。
 */
export function runAiFrom(s: GameState, ev: GameEvent[], startIndex: number): { battle: boolean } {
  const factions = s.factions;
  for (let i = startIndex; i < factions.length; i++) {
    const faction = factions[i]!;
    if (!faction.alive || faction.isPlayer) continue;
    s.flags.aiResumeFrom = i;
    rebalanceGarrisons(s, faction);
    supplyFrontline(s, faction);
    buildFacilities(s, faction);
    let guard = 0;
    while (faction.commandBooksLeft > 0 && guard < 40) {
      guard += 1;
      if (s.flags.gameOver) return { battle: false };
      const order = bestMarch(s, faction);
      if (order && nextRandom(s) < 0.95) {
        faction.commandBooksLeft -= 1;
        for (const gid of order.generalIds) {
          const g = s.generals[gid];
          if (g) g.usedThisMonth = true;
        }
        const res = launchAiBattle(s, ev, order);
        if (res.battle) return { battle: true };
        continue;
      }
      if (nextRandom(s) < 0.25 && runDiplomacy(s, faction)) {
        faction.commandBooksLeft -= 1;
        continue;
      }
      const plan = bestPlan(s, faction);
      if (!plan) break;
      faction.commandBooksLeft -= 1;
      plan.general.usedThisMonth = true;
      runPlan(s, faction, plan);
    }
    // 势力行动完毕
    s.flags.aiResumeFrom = i + 1;
  }
  return { battle: false };
}

export function runAiTurn(s: GameState, ev: GameEvent[]): void {
  runAiFrom(s, ev, 0);
}

/**
 * AI 兵力调度：把内地多余的武将调往守备薄弱的城池。
 * 原版里没有“调派”以外的自动机制，但 AI 不做这一步就会永远卡在
 * 「一城十将、其余空城」的状态，无法形成攻势。
 */
function rebalanceGarrisons(s: GameState, faction: Faction): void {
  const border = new Set(borderCities(s, faction).map((c) => c.id));
  const owned = factionCities(s, faction.id);
  const group = (city: City): General[] =>
    cityGenerals(s, city.id).filter((g) => g.factionId === faction.id);

  // 收尾阶段：与「只剩一两城的敌人」接壤的城作为主攻方向，尽量堆兵
  const weakFoes = new Set(
    s.factions
      .filter((f) => f.alive && f.id !== faction.id && factionCities(s, f.id).length <= 2)
      .map((f) => f.id),
  );
  const focus = owned.filter((c) =>
    (getAdjacency()[c.id] ?? []).some((e) => {
      const n = s.cities[e.to];
      return n && n.ownerId !== undefined && weakFoes.has(n.ownerId);
    }),
  );
  const maxPerCity = Math.max(1, Math.min(RULES.maxGeneralsPerCity, 10));

  const receivers = [
    ...focus.filter((c) => group(c).length < maxPerCity),
    ...owned
      .filter((c) => group(c).length < 3 && (!border.has(c.id) || group(c).length < 2))
      .sort((a, b) => group(a).length - group(b).length),
  ];
  // 内地（非边境）城只留 1~2 将守备，其余全部调往主攻方向 / 边境
  const donors = owned
    .filter((c) => !focus.includes(c) && group(c).length > (border.has(c.id) ? 2 : 1))
    .sort((a, b) => group(b).length - group(a).length);

  for (const to of receivers) {
    const from = donors.find((c) => group(c).length > (border.has(c.id) ? 2 : 1));
    if (!from) break;
    const pool = group(from)
      .filter((g) => g.id !== faction.rulerId && !g.usedThisMonth)
      .sort((a, b) => b.troops - a.troops);
    const mover = pool[0];
    if (!mover) continue;
    mover.location = { kind: 'city', cityId: to.id };
    mover.usedThisMonth = true;
  }
}

/**
 * 前线补给 [推定]：AI 只会把钱粮留在「开发得最好」的城里，
 * 边境城一旦米为 0 就既买不了米也征不了兵，导致攻势耗尽、
 * 长期对局退化成两三强边界拉锯。这里沿道路把内地余粮调入前线。
 */
function supplyFrontline(s: GameState, faction: Faction): void {
  const owned = factionCities(s, faction.id);
  const border = new Set(borderCities(s, faction).map((c) => c.id));
  const cities = owned;
  for (const to of cities) {
    const isFront = border.has(to.id);
    const riceNeed = isFront ? 900 : 0;
    const goldNeed = isFront ? 400 : 0;
    if (to.rice >= riceNeed && to.gold >= goldNeed) continue;
    const donors = (getAdjacency()[to.id] ?? [])
      .map((e) => s.cities[e.to])
      .filter((c): c is City => Boolean(c) && c!.ownerId === faction.id)
      .filter((c) => !border.has(c.id) || cities.length <= 2)
      .sort((a, b) => b.rice - a.rice);
    for (const from of donors) {
      const riceGive = Math.min(Math.max(0, riceNeed - to.rice), Math.max(0, from.rice - 700));
      const goldGive = Math.min(Math.max(0, goldNeed - to.gold), Math.max(0, from.gold - 300));
      if (riceGive < 200 && goldGive < 100) continue;
      from.rice -= riceGive;
      to.rice += riceGive;
      from.gold -= goldGive;
      to.gold += goldGive;
      break;
    }
  }
}

/**
 * 设施建设 [推定]：AI 以前永远不建学校/医院/武库，占领新城后设施全空，
 * 长期对局里 AI 的武将无法读书、伤兵无法治疗。这里让 AI 每回合最多建一处。
 */
function buildFacilities(s: GameState, faction: Faction): void {
  const order: Array<'school' | 'hospital' | 'weaponShop' | 'shop'> = [
    'school',
    'hospital',
    'weaponShop',
    'shop',
  ];
  const cans = factionCities(s, faction.id)
    .filter((c) => c.order >= RULES.facilityMinOrder + 10)
    .sort((a, b) => b.gold - a.gold);
  for (const city of cans) {
    for (const kind of order) {
      if (city.facilities[kind]) continue;
      const cost = RULES.facilityCost[kind];
      if (city.gold < cost + 600) continue;
      city.gold -= cost;
      city.facilities[kind] = true;
      city.order = Math.min(RULES.maxOrder, city.order + 2);
      return; // 每回合最多一处，避免一瞬间把金花光
    }
    // 武库升到 2 级：装备更好，AI 部队战力随之提升
    if (city.facilities.weaponShop && city.facilities.weaponTier < 2) {
      const cost = RULES.weaponUpgradeCost[city.facilities.weaponTier + 1] ?? 1500;
      if (city.gold >= cost + 800) {
        city.gold -= cost;
        city.facilities.weaponTier += 1;
        return;
      }
    }
  }
}

/**
 * AI 外交 [推定]：原版 AI 也会结盟与离间。
 * - 弱小势力（≤2 城）主动向接壤的强邻求和，双方各得 12 个月同盟；
 * - 有余力时离间接壤敌城中忠诚最低的武将，削弱对手。
 * 每势力每月最多一次，避免外交刷屏。
 */
function runDiplomacy(s: GameState, faction: Faction): boolean {
  const mine = factionCities(s, faction.id);
  const neighbors = new Map<FactionId, number>(); // factionId → 接壤城数
  for (const city of mine) {
    for (const e of getAdjacency()[city.id] ?? []) {
      const n = s.cities[e.to];
      if (!n || n.ownerId === undefined || n.ownerId === faction.id) continue;
      if (!s.factions[n.ownerId]?.alive) continue;
      neighbors.set(n.ownerId, (neighbors.get(n.ownerId) ?? 0) + 1);
    }
  }
  if (neighbors.size === 0) return false;

  // 结盟：自己弱小、对面强大，且还没有同盟
  if (mine.length <= 2) {
    const strong = [...neighbors.entries()]
      .map(([fid, n]) => ({ fid, cities: factionCities(s, fid).length, n }))
      .filter(
        (x) =>
          x.cities >= mine.length + 2 &&
          (faction.alliances[x.fid]?.monthsLeft ?? 0) <= 0 &&
          (s.factions[x.fid]!.alliances[faction.id]?.monthsLeft ?? 0) <= 0,
      )
      .sort((a, b) => b.cities - a.cities)[0];
    if (strong && nextRandom(s) < 0.5) {
      faction.alliances[strong.fid] = { monthsLeft: 12 };
      s.factions[strong.fid]!.alliances[faction.id] = { monthsLeft: 12 };
      return true;
    }
  }

  // 离间：挑接壤敌城中忠诚 < 70 的武将
  if (faction.commandBooksLeft > 1) {
    for (const city of mine) {
      if (nextRandom(s) > 0.35) continue;
      for (const e of getAdjacency()[city.id] ?? []) {
        const n = s.cities[e.to];
        if (!n || n.ownerId === undefined || n.ownerId === faction.id) continue;
        const target = cityGenerals(s, n.id)
          .filter((g) => g.factionId === n.ownerId && g.loyalty < RULES.alienateLoyaltyLimit)
          .sort((a, b) => a.loyalty - b.loyalty)[0];
        if (!target) continue;
        const actor = cityGenerals(s, city.id)
          .filter((g) => g.factionId === faction.id && g.int >= 60)
          .sort((a, b) => b.int - a.int)[0];
        if (!actor) continue;
        const odds = clamp(0.3 + (actor.int - 60) / 100, 0.15, 0.75);
        if (nextRandom(s) >= odds) continue;
        target.loyalty = clamp(target.loyalty - 8 - Math.floor(nextRandom(s) * 8), 0, 100);
        return true;
      }
    }
  }
  return false;
}

/** AI 的出征规划 */
function bestMarch(s: GameState, faction: Faction): MarchOrder | null {
  const p = faction.personality;
  const border = borderCities(s, faction);
  for (const city of border) {
    const gens = cityGenerals(s, city.id).filter(
      (g) => g.factionId === faction.id && !g.usedThisMonth,
    );
    const troops = gens.reduce((a, g) => a + g.troops, 0);
    if (troops < 1500 || city.rice < 500) continue;
    // 原版一方最多 10 队；留 1 将守城（若有余力）
    const sorted = gens
      .slice()
      .sort((a, b) => generalWar(b) + b.troops - (generalWar(a) + a.troops))
      .filter((g) => g.troops >= 200);
    const maxSend = RULES.maxUnitsPerSide;
    const attackers = sorted.length > maxSend ? sorted.slice(0, maxSend) : sorted;
    if (attackers.length === 0) continue;
    const send = attackers.reduce((a, g) => a + g.troops, 0);
    if (send < 1200) continue;

    for (const edge of getAdjacency()[city.id] ?? []) {
      const target = s.cities[edge.to];
      if (!target || target.ownerId === faction.id) continue;
      if ((faction.alliances[target.ownerId ?? -1]?.monthsLeft ?? 0) > 0) continue;
      const isEmpty = target.ownerId === undefined;
      const targetIsPlayer =
        target.ownerId !== undefined && s.factions[target.ownerId]?.isPlayer === true;
      if (targetIsPlayer) {
        if (p.aggression < 0.55) continue; // 谨慎的 AI 不轻易开战
        // 开局宽限期（按难度）：低难度给玩家更多时间经营
        const graceMonths = s.difficulty <= 0 ? 12 : s.difficulty === 1 ? 6 : 0;
        const monthsPlayed = (s.date.year - 189) * 12 + s.date.month;
        if (monthsPlayed <= graceMonths) continue;
        // 玩家只剩最后一座城时，AI 需压倒性优势才进攻
        const playerCities = s.cities.filter((c) => c.ownerId === target.ownerId).length;
        if (playerCities <= 1 && p.aggression < 0.8) continue;
      }
      const defGens =
        target.ownerId !== undefined
          ? cityGenerals(s, target.id).filter((g) => g.factionId === target.ownerId)
          : [];
      // 收尾：敌势力只剩一两城时不计代价猛攻；自己只剩一城则倾巢而出 [推定]
      const foeCities = target.ownerId !== undefined ? factionCities(s, target.ownerId).length : 0;
      const myCities = factionCities(s, faction.id).length;
      const finishNeed =
        foeCities > 0 && foeCities <= 2 ? 0.85 : myCities <= 1 ? 0.6 : Number.POSITIVE_INFINITY;
      const defTroops =
        defGens.reduce((a, g) => a + g.troops, 0) + (defGens.length === 0 ? 400 : 0);
      const advantage = send / Math.max(1, defTroops + target.order);
      // 对玩家用兵更谨慎：玩家会亲自指挥，AI 需要压倒性优势
      if (targetIsPlayer) {
        if (advantage < attackNeed(s.difficulty, p)) continue;
      }
      // 空城优先，且要求明显优势
      if (isEmpty && advantage > 0.8) {
        return {
          from: city.id,
          to: target.id,
          factionId: faction.id,
          generalIds: attackers.map((g) => g.id),
        };
      }
      const need = Math.min(1.2 - p.aggression * 0.45, finishNeed);
      if (!isEmpty && advantage > need) {
        return {
          from: city.id,
          to: target.id,
          factionId: faction.id,
          generalIds: attackers.map((g) => g.id),
        };
      }
    }
  }
  return null;
}

function bestPlan(s: GameState, faction: Faction): Plan | null {
  const plans: Plan[] = [];
  const border = new Set(borderCities(s, faction).map((c) => c.id));

  for (const city of factionCities(s, faction.id)) {
    const gens = cityGenerals(s, city.id).filter(
      (g) => g.factionId === faction.id && !g.usedThisMonth,
    );
    if (gens.length === 0) continue;
    const isBorder = border.has(city.id);
    const idle = gens.slice();

    for (const g of idle) {
      const cap = 1000;
      // 缺粮时优先屯粮，而不是继续扩军
      if (city.rice < 400 && city.gold >= 300) {
        plans.push({ city, general: g, score: 70 });
        continue;
      }
      if (g.troops < cap && city.gold >= 60 && city.rice >= 300) {
        const amount = Math.min(
          cap - g.troops,
          Math.floor((city.gold / RULES.goldPer100Troops) * 100),
        );
        if (amount >= 100) {
          plans.push({ city, general: g, score: 45 + (isBorder ? 15 : 0) + (cap - g.troops) / 40 });
        }
      }
    }

    const clever = idle.slice().sort((a, b) => b.int - a.int)[0];
    if (clever && city.gold > 200) {
      plans.push({ city, general: clever, score: 20 + (isBorder ? -6 : 8) });
    }
    // 有学校时，让智力最低的武将去读书（否则学校形同虚设）
    const pupil = city.facilities.school
      ? idle.filter((x) => x.int < RULES.studyIntCap).sort((a, b) => a.int - b.int)[0]
      : undefined;
    if (pupil && city.gold >= 40) {
      plans.push({ city, general: pupil, score: 26 + (RULES.studyIntCap - pupil.int) / 4 });
    }
    // 有医院时先治伤兵
    const hurt = city.facilities.hospital
      ? idle.find((x) => x.wounded && city.gold >= RULES.healCost)
      : undefined;
    if (hurt) plans.push({ city, general: hurt, score: 30 });
    if (clever && city.floodCtrl < 70) {
      plans.push({ city, general: clever, score: 18 + (100 - city.floodCtrl) / 8 });
    }
    const virtuous = idle.slice().sort((a, b) => b.virtue - a.virtue)[0];
    if (virtuous && city.order > 40) {
      plans.push({ city, general: virtuous, score: 22 });
    }
    if (city.order < 60 && city.gold > 300 && virtuous) {
      plans.push({ city, general: virtuous, score: 32 + (60 - city.order) });
    }
  }

  if (plans.length === 0) return null;
  plans.sort((a, b) => b.score - a.score);
  return plans[0]!;
}

function runPlan(s: GameState, faction: Faction, plan: Plan): void {
  const { city, general: g } = plan;
  const month = s.date.month;
  // 设施消费 [推定]：有学校就让智低的武将读书，有医院就治伤兵，
  // 有武库就买得起的好装备，有宝物且有人忠诚低就赏下去。
  // 以前 AI 从不进城里的设施，学校医院等于白建。
  if (city.facilities.hospital) {
    const hurt = cityGenerals(s, city.id).find((x) => x.factionId === faction.id && x.wounded);
    if (hurt && city.gold >= RULES.healCost) {
      city.gold -= RULES.healCost;
      hurt.wounded = false;
      hurt.hp = Math.min(100, hurt.hp + 20);
      return;
    }
  }
  if (city.facilities.school && city.gold >= 40) {
    const pupil = cityGenerals(s, city.id)
      .filter((x) => x.factionId === faction.id && x.int < RULES.studyIntCap)
      .sort((a, b) => a.int - b.int)[0];
    if (pupil) {
      const cost = pupil.int < 30 ? 30 : pupil.int < 60 ? 20 : 10;
      if (city.gold >= cost) {
        city.gold -= cost;
        pupil.int = Math.min(RULES.studyIntCap, pupil.int + 5 + Math.floor(nextRandom(s) * 8));
        return;
      }
    }
  }
  if (city.facilities.weaponShop) {
    const gearNeeded = cityGenerals(s, city.id)
      .filter((x) => x.factionId === faction.id)
      .find((x) => {
        const own = x.weaponId !== undefined ? (ITEMS[x.weaponId]?.atk ?? 0) : 0;
        return own < TIER_TOP[Math.min(2, city.facilities.weaponTier)]!;
      });
    if (gearNeeded && city.gold > 400) {
      const cap = TIER_TOP[Math.min(2, city.facilities.weaponTier)]!;
      const best = ITEMS.filter(
        (it) => it.kind === 'weapon' && (it.atk ?? 0) <= cap && it.price > 0,
      ).sort((a, b) => (b.atk ?? 0) - (a.atk ?? 0))[0];
      if (best && city.gold >= best.price) {
        city.gold -= best.price;
        gearNeeded.weaponId = best.id;
        return;
      }
    }
  }
  if (city.treasure > 0) {
    const sulk = cityGenerals(s, city.id).find(
      (x) => x.factionId === faction.id && x.loyalty < 60 && x.id !== faction.rulerId,
    );
    if (sulk) {
      city.treasure -= 1;
      sulk.loyalty = Math.min(100, sulk.loyalty + RULES.treasureLoyaltyGain);
      return;
    }
  }

  const disasterSeason =
    (RULES.floodMonths as readonly number[]).includes(month) ||
    (RULES.droughtMonths as readonly number[]).includes(month);

  // 缺粮时买米（2 金 = 1 米）；边境大军更要多囤，否则打不动也守不住 [推定]
  if (city.rice < 800 && city.gold >= 300) {
    const want = Math.min(RULES.maxRice - city.rice, 1600);
    const buy = Math.min(want, Math.floor(city.gold / 2));
    if (buy >= 100) {
      city.gold -= Math.ceil(buy / 2);
      city.rice = Math.min(RULES.maxRice, city.rice + buy);
      return;
    }
  }
  // 统治度太低 → 安抚民心
  if (city.order < 60 && city.gold > 300) {
    const gov = governorOf(s, city.id);
    const gold = Math.min(100, city.gold);
    const rice = Math.min(100, city.rice);
    city.gold -= gold;
    city.rice -= rice;
    const gain = Math.round(
      (gold / 100) * ((gov?.virtue ?? 60) / 6) + (rice / 100) * ((gov?.virtue ?? 60) / 9),
    );
    city.order = Math.min(100, city.order + Math.max(1, gain));
    return;
  }
  // 灾季前修防灾
  const fcTarget = disasterSeason ? 85 : 55;
  if (city.floodCtrl < fcTarget) {
    city.floodCtrl = Math.min(RULES.maxFloodCtrl, city.floodCtrl + Math.round(g.int * 0.35 + 5));
    return;
  }
  // 征兵
  if (g.troops < 1000 && city.gold >= 60 && city.rice >= 300) {
    const amount = Math.min(
      1000 - g.troops,
      Math.floor((city.gold / RULES.goldPer100Troops) * 100),
    );
    if (amount >= 100) {
      city.gold -= Math.ceil((amount / 100) * RULES.goldPer100Troops);
      g.troops = Math.min(1000, g.troops + amount);
      return;
    }
  }
  // 开发：先补土地（10 月收米），再补产业，最后人口
  if (city.gold > 150) {
    const gain = Math.round(g.int * 2.2 + 8) + Math.round(nextRandom(s) * 10);
    if (city.land < 600) city.land = Math.min(RULES.maxLand, city.land + gain);
    else if (city.industry < RULES.maxIndustry)
      city.industry = Math.min(RULES.maxIndustry, city.industry + gain);
    else city.pop = Math.min(RULES.maxPop, city.pop + gain * 60);
    city.order = Math.min(100, city.order + 1);
    return;
  }
  // 搜索
  if (city.order > 40 && g.virtue > 60) {
    const odds = clamp(0.2 + g.virtue / 220, 0.2, 0.92);
    if (nextRandom(s) > odds) return;
    const free = s.generals.filter((x) => x.status === 'free' && x.location.cityId === city.id);
    if (free.length > 0 && nextRandom(s) < clamp(0.35 + g.virtue / 200, 0.2, 0.85)) {
      const pick = free[0]!;
      pick.status = 'active';
      pick.factionId = faction.id;
      pick.usedThisMonth = true;
      return;
    }
    city.gold = Math.min(RULES.maxGold, city.gold + Math.round(nextRandom(s) * 300 + 100));
  }
}
