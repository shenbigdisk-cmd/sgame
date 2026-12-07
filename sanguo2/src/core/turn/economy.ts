import { RULES, clamp } from '../rules';
import type { GameEvent } from '../events';
import { cityGenerals } from '../selectors';
import type { GameState } from '../types';
import { rngInt } from '../rng';

/**
 * 每月粮食消耗。
 * 原作中粮草主要用于出阵（战场每日消耗），驻防部队消耗很轻，
 * 因此这里按 1000 兵 / 2 米折算，避免长期驻军把城池拖垮。
 */
export function monthlyRiceUpkeep(troops: number): number {
  return Math.round((troops / 1000) * 2);
}

/**
 * 月度经济结算：
 * - 4 月按 产业 × 人口 收金，10 月按 土地 × 人口 收米 [V]
 * - 每月扣除驻军粮草 [D]
 */
export function runHarvest(s: GameState, ev: GameEvent[]): void {
  const month = s.date.month;
  for (const city of s.cities) {
    if (city.ownerId === undefined) continue;
    if (month === RULES.goldHarvestMonth) {
      const gold = Math.round(city.industry * city.pop * RULES.goldPerIndustryPop);
      city.gold = clamp(city.gold + gold, 0, RULES.maxGold);
      ev.push({ type: 'economy', cityId: city.id, gold, kind: 'gold' });
    }
    if (month === RULES.riceHarvestMonth) {
      const rice = Math.round(city.land * city.pop * RULES.ricePerLandPop);
      city.rice = clamp(city.rice + rice, 0, RULES.maxRice);
      ev.push({ type: 'economy', cityId: city.id, rice, kind: 'rice' });
    }
  }
}

/** 每月驻军耗粮，粮尽则逃兵 [D] */
export function runUpkeep(s: GameState, ev: GameEvent[]): void {
  for (const city of s.cities) {
    if (city.ownerId === undefined) continue;
    const gens = cityGenerals(s, city.id);
    const troops = gens.reduce((a, g) => a + g.troops, 0);
    if (troops <= 0) continue;
    const need = monthlyRiceUpkeep(troops);
    if (city.rice >= need) {
      city.rice -= need;
      continue;
    }
    const shortfall = need - city.rice;
    city.rice = 0;
    const desertFrac = clamp(shortfall / Math.max(1, need), 0, 1) * 0.25;
    for (const g of gens) {
      const lost = Math.floor(g.troops * desertFrac);
      g.troops = Math.max(0, g.troops - lost);
      if (lost > 0) {
        ev.push({
          type: 'taskDone',
          cityId: city.id,
          generalId: g.id,
          kind: 'desert',
          text: `-${lost}`,
        });
      }
    }
  }
}

/**
 * 月度天气 [推定]：原版战场受天气影响（雨天火计难成）。
 * 5、6 月梅雨多雨，其余月份晴朗为主，偶有暴雨。
 */
export function runWeather(s: GameState): void {
  const month = s.date.month;
  const wet = (RULES.floodMonths as readonly number[]).includes(month);
  const roll = rngInt(s, 0, 99);
  if (wet) {
    s.weather = roll < 65 ? 'rain' : roll < 78 ? 'storm' : 'clear';
  } else {
    s.weather = roll < 18 ? 'rain' : roll < 24 ? 'storm' : 'clear';
  }
}

/** 5、6 月水灾；8、9 月旱灾 [V] */
export function runDisasters(s: GameState, ev: GameEvent[]): void {
  const month = s.date.month;
  const isFlood = (RULES.floodMonths as readonly number[]).includes(month);
  const isDrought = (RULES.droughtMonths as readonly number[]).includes(month);
  if (!isFlood && !isDrought) return;

  for (const city of s.cities) {
    if (city.ownerId === undefined) continue;
    const shield = city.floodCtrl / RULES.maxFloodCtrl;
    if (shield >= 1 && rngInt(s, 0, 99) < RULES.maxFloodCtrl) {
      city.floodCtrl = Math.max(0, city.floodCtrl - rngInt(s, 5, 15));
      continue;
    }
    const chance = RULES.disasterBaseChance * (1 - shield * 0.85);
    if (rngInt(s, 0, 999) / 1000 >= chance) continue;

    if (isFlood) {
      const landLoss = Math.round(RULES.floodLandLoss * (1 - shield));
      const goldLoss = Math.round(city.gold * RULES.floodGoldLossFrac * (1 - shield));
      const riceLoss = Math.round(city.rice * 0.05 * (1 - shield));
      city.land = Math.max(0, city.land - landLoss);
      city.gold = Math.max(0, city.gold - goldLoss);
      city.rice = Math.max(0, city.rice - riceLoss);
      city.floodCtrl = Math.max(0, city.floodCtrl - rngInt(s, 10, 25));
      ev.push({
        type: 'disaster',
        cityId: city.id,
        kind: 'flood',
        landLoss,
        riceLoss,
        troopLoss: 0,
      });
    } else {
      const landLoss = Math.round(RULES.droughtLandLoss * (1 - shield));
      const riceLoss = Math.round(city.rice * RULES.droughtRiceLossFrac * (1 - shield));
      let troopLoss = 0;
      for (const g of cityGenerals(s, city.id)) {
        const lost = Math.min(
          g.troops,
          Math.round(RULES.droughtTroopLossPerGeneral * (1 - shield)),
        );
        g.troops -= lost;
        troopLoss += lost;
      }
      city.land = Math.max(0, city.land - landLoss);
      city.rice = Math.max(0, city.rice - riceLoss);
      city.floodCtrl = Math.max(0, city.floodCtrl - rngInt(s, 5, 15));
      ev.push({
        type: 'disaster',
        cityId: city.id,
        kind: 'drought',
        landLoss,
        riceLoss,
        troopLoss,
      });
    }
  }
}

/** 统治度 < 50 时换季可能暴动 [V] */
export function runRevolt(s: GameState, ev: GameEvent[]): void {
  for (const city of s.cities) {
    if (city.ownerId === undefined) continue;
    if (city.order >= RULES.revoltOrderThreshold) continue;
    const chance = RULES.revoltChance * (1 - city.order / RULES.revoltOrderThreshold);
    if (rngInt(s, 0, 999) / 1000 >= chance) continue;
    const len = Math.round((RULES.revoltOrderThreshold - city.order) / 2);
    city.land = Math.max(0, city.land - len * 2);
    city.industry = Math.max(0, city.industry - len * 2);
    city.pop = Math.max(1000, city.pop - len * 40);
    city.gold = Math.max(0, city.gold - len * 4);
    city.rice = Math.max(0, city.rice - len * 4);
    let troopLoss = 0;
    for (const g of cityGenerals(s, city.id)) {
      const lost = Math.min(g.troops, len * 2);
      g.troops -= lost;
      troopLoss += lost;
    }
    ev.push({
      type: 'disaster',
      cityId: city.id,
      kind: 'revolt',
      landLoss: len * 2,
      riceLoss: len * 4,
      troopLoss,
    });
  }
}

/** 人口自然增长 [D] */
export function runPopulation(s: GameState): void {
  for (const city of s.cities) {
    if (city.ownerId === undefined) continue;
    const growth = clamp(((city.order - 50) / 50) * 0.004 + 0.001, -0.002, 0.006);
    city.pop = clamp(Math.round(city.pop * (1 + growth)), 1000, RULES.maxPop);
  }
}
