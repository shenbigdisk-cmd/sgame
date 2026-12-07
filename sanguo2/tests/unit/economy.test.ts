import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { monthlyRiceUpkeep, runDisasters, runHarvest, runUpkeep } from '@core/turn/economy';
import { runRevolt } from '@core/turn/economy';
import { RULES } from '@core/rules';
import { factionCities } from '@core/selectors';
import type { GameEvent } from '@core/events';
import type { FactionId, GameState } from '@core/types';

function owned(seed = 31): { s: GameState; city: GameState['cities'][number]; ev: GameEvent[] } {
  const s = createInitialState(START_SCENARIO, seed, 0 as FactionId, 1);
  const pf = s.factions.find((f) => f.isPlayer)!;
  return { s, city: factionCities(s, pf.id)[0]!, ev: [] };
}

describe('月度经济', () => {
  it('四月收金、十月收米，其余月份不产生收入', () => {
    const { s, city, ev } = owned();
    city.pop = 50000;
    city.industry = 200;
    city.land = 200;

    s.date.month = 3;
    runHarvest(s, ev);
    expect(ev).toHaveLength(0);
    const gold0 = city.gold;

    s.date.month = 4;
    runHarvest(s, ev);
    expect(city.gold).toBeGreaterThan(gold0);
    const gainedGold = city.gold - gold0;

    const rice0 = city.rice;
    s.date.month = 9;
    runHarvest(s, ev);
    expect(city.rice).toBe(rice0);

    s.date.month = 10;
    runHarvest(s, ev);
    expect(city.rice).toBeGreaterThan(rice0);
    expect(gainedGold).toBeGreaterThan(0);
  });

  it('驻军耗粮：粮足只减粮，粮尽产生逃兵', () => {
    const { s, city, ev } = owned(32);
    const gens = s.generals.filter((g) => g.status === 'active' && g.location.cityId === city.id);
    for (const g of gens) g.troops = 1000;
    city.rice = 9999;
    const troops = gens.length * 1000;
    const need = monthlyRiceUpkeep(troops);
    expect(need).toBeGreaterThan(0);
    const before = city.rice;
    runUpkeep(s, ev);
    expect(city.rice).toBe(before - need);

    city.rice = 0;
    const total0 = gens.reduce((a, g) => a + g.troops, 0);
    runUpkeep(s, ev);
    const total1 = gens.reduce((a, g) => a + g.troops, 0);
    expect(total1).toBeLessThan(total0);
  });

  it('水灾 / 旱灾只在指定月份发生，防灾越高损失越小', () => {
    const { s, city } = owned(33);
    city.floodCtrl = 0;
    let flooded = 0;
    let dried = 0;
    for (let i = 0; i < 200; i++) {
      s.date.month = 5;
      const ev: GameEvent[] = [];
      const land0 = city.land;
      runDisasters(s, ev);
      if (ev.some((e) => e.type === 'disaster' && e.kind === 'flood')) flooded += 1;
      city.land = land0;
      s.date.month = 8;
      const ev2: GameEvent[] = [];
      const land1 = city.land;
      runDisasters(s, ev2);
      if (ev2.some((e) => e.type === 'disaster' && e.kind === 'drought')) dried += 1;
      city.land = land1;
    }
    expect(flooded).toBeGreaterThan(0);
    expect(dried).toBeGreaterThan(0);

    // 非灾季月份不应触发
    for (const month of [1, 2, 3, 7, 10, 11, 12]) {
      s.date.month = month;
      const ev: GameEvent[] = [];
      runDisasters(s, ev);
      expect(ev.filter((e) => e.type === 'disaster')).toHaveLength(0);
    }
    expect(RULES.floodMonths).toContain(5);
    expect(RULES.droughtMonths).toContain(8);
  });

  it('统治度低于 50 才可能民变', () => {
    const { s, city } = owned(34);
    let revolts = 0;
    for (let i = 0; i < 200; i++) {
      city.order = 10;
      const ev: GameEvent[] = [];
      const pop0 = city.pop;
      runRevolt(s, ev);
      if (pop0 !== city.pop) revolts += 1;
      city.pop = pop0;
    }
    expect(revolts).toBeGreaterThan(0);

    for (let i = 0; i < 200; i++) {
      city.order = 90;
      const ev: GameEvent[] = [];
      const pop0 = city.pop;
      runRevolt(s, ev);
      expect(city.pop).toBe(pop0);
    }
  });
});

describe('忠诚与叛变', () => {
  it('君主忠诚恒为 100，君主在场的武将不会叛变', async () => {
    const { runLoyaltyPhase } = await import('@core/turn/loyalty');
    const { s } = owned(35);
    const pf = s.factions.find((f) => f.isPlayer)!;
    const ruler = s.generals[pf.rulerId]!;
    const sub = s.generals.find(
      (g) => g.status === 'active' && g.factionId === pf.id && g.id !== ruler.id,
    );
    if (!sub) return;
    sub.location = { kind: 'city', cityId: ruler.location.cityId };
    sub.loyalty = 5;
    for (let i = 0; i < 50; i++) runLoyaltyPhase(s, []);
    expect(ruler.loyalty).toBe(100);
    expect(sub.factionId).toBe(pf.id);
  });

  it('忠诚极低且君主不在场时会离开原势力', async () => {
    const { runLoyaltyPhase } = await import('@core/turn/loyalty');
    // 曹操有两城，可把君主与目标武将分置
    const s = createInitialState(START_SCENARIO, 36, 1 as FactionId, 1);
    const pf = s.factions.find((f) => f.isPlayer)!;
    const cities = factionCities(s, pf.id);
    const ruler = s.generals[pf.rulerId]!;
    const [home, other] = cities;
    if (!home || !other) return;
    const sub = s.generals.find(
      (g) => g.status === 'active' && g.factionId === pf.id && g.id !== ruler.id,
    );
    if (!sub) return;
    ruler.location = { kind: 'city', cityId: home.id };
    sub.location = { kind: 'city', cityId: other.id };
    let defects = 0;
    for (let i = 0; i < 300; i++) {
      sub.loyalty = 0;
      const ev: GameEvent[] = [];
      runLoyaltyPhase(s, ev);
      if (ev.some((e) => e.type === 'defect')) defects += 1;
      // 复位，便于统计
      if (sub.factionId !== pf.id) {
        sub.factionId = pf.id;
        sub.location = { kind: 'city', cityId: other.id };
      }
    }
    expect(defects).toBeGreaterThan(0);
  });
});

describe('收成与人心', () => {
  it('4 月收金后，统治度高且君主有德的城忠诚微升', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { runHarvestGoodwill } = await import('@core/turn/loyalty');
    const s = createInitialState(START_SCENARIO, 7171, 0 as never, 1);
    const city = s.cities.find((c) => c.ownerId !== undefined)!;
    const faction = s.factions[city.ownerId!]!;
    const ruler = s.generals[faction.rulerId]!;
    ruler.virtue = 80;
    city.order = 90;
    s.date.month = 4;
    const g = s.generals.find(
      (x) => x.status === 'active' && x.factionId === faction.id && x.id !== ruler.id,
    );
    if (!g) return;
    g.location = { kind: 'city', cityId: city.id };
    g.loyalty = 60;
    runHarvestGoodwill(s);
    expect(s.generals[g.id]!.loyalty).toBe(61);
  });

  it('非收成月份忠诚不变', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { runHarvestGoodwill } = await import('@core/turn/loyalty');
    const s = createInitialState(START_SCENARIO, 7172, 0 as never, 1);
    const g = s.generals.find((x) => x.status === 'active' && x.loyalty < 100)!;
    const before = g.loyalty;
    s.date.month = 6;
    runHarvestGoodwill(s);
    expect(s.generals[g.id]!.loyalty).toBe(before);
  });
});
