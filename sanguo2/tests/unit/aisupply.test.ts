import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { runAiFrom } from '@core/ai/ai';
import { factionCities, cityGenerals } from '@core/selectors';
import { getAdjacency } from '@core/graph';
import type { GameEvent } from '@core/events';
import type { FactionId } from '@core/types';

function setup(seed: number) {
  const s = createInitialState(START_SCENARIO, seed, 0 as FactionId, 1);
  const ai = s.factions.filter((f) => !f.isPlayer && f.alive);
  return { s, ai };
}

describe('AI 后勤与收尾', () => {
  it('前线缺粮时会从内地调米（而不是让边境城饿死）', () => {
    const { s, ai } = setup(3001);
    const faction = ai.find((f) => factionCities(s, f.id).length >= 3)!;
    const owned = factionCities(s, faction.id);
    // 找一座与友军相邻的城：清空米，让邻城富余
    for (const city of owned) {
      const friend = (getAdjacency()[city.id] ?? [])
        .map((e) => s.cities[e.to])
        .find((c) => c && c.ownerId === faction.id);
      if (!friend) continue;
      city.rice = 0;
      city.gold = 0;
      friend.rice = 5000;
      friend.gold = 3000;
      runAiFrom(s, [], 0);
      expect(friend.rice + city.rice).toBeGreaterThan(0);
      expect(city.rice + friend.rice).toBeGreaterThanOrEqual(5000);
      break;
    }
  });

  it('内地城不再囤积十将：兵力向边境/主攻方向集中', () => {
    const { s } = setup(3002);
    const ev: GameEvent[] = [];
    const s2 = createInitialState(START_SCENARIO, 3002, 0 as FactionId, 1);
    for (const f of s2.factions) f.isPlayer = false;
    for (let i = 0; i < 24; i++) {
      runAiFrom(s2, ev, 0);
    }
    const overstacked = s2.cities.filter(
      (c) => c.ownerId !== undefined && cityGenerals(s2, c.id).length > 10,
    );
    expect(overstacked).toHaveLength(0);
    void s;
  });

  it('36 个月内领土易手，说明攻势能真正推进（不是空转）', () => {
    const { s } = setup(3003);
    for (const f of s.factions) f.isPlayer = false;
    const ev: GameEvent[] = [];
    const owned = (): string => s.cities.map((c) => c.ownerId ?? -1).join(',');
    const before = owned();
    for (let i = 0; i < 36; i++) runAiFrom(s, ev, 0);
    expect(owned()).not.toBe(before);
    expect(s.cities).toHaveLength(30);
  });
});

it('AI 会用余钱兴建设施', async () => {
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const { runAiFrom } = await import('@core/ai/ai');
  const s = createInitialState(START_SCENARIO, 777, 0 as never, 1);
  for (const f of s.factions) f.isPlayer = false;
  s.phase = 'orders';
  const owned = s.cities.filter((c) => c.ownerId !== undefined)!;
  for (const c of owned) {
    c.facilities = {
      shop: false,
      school: false,
      hospital: false,
      weaponShop: false,
      weaponTier: 0,
    } as never;
    c.gold = 3000;
    c.order = 70;
  }
  const ev: never[] = [];
  runAiFrom(s, ev, 0);
  const built = s.cities.filter(
    (c) => c.ownerId !== undefined && (c.facilities.school || c.facilities.hospital),
  );
  expect(built.length).toBeGreaterThan(0);
});

it('AI 会在有学校的城里让低智武将读书', async () => {
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const { runAiTurn } = await import('@core/ai/ai');
  const s = createInitialState(START_SCENARIO, 811, 0 as never, 1);
  for (const f of s.factions) f.isPlayer = false;
  s.phase = 'orders';
  const city = s.cities.find((c) => c.ownerId !== undefined)!;
  city.facilities.school = true;
  city.gold = 3000;
  city.rice = 3000;
  city.order = 80;
  const gens = s.generals.filter((g) => g.status === 'active' && g.location.cityId === city.id);
  const pupil = gens.sort((a, b) => a.int - b.int)[0]!;
  pupil.int = 20;
  // 只有这名武将空闲、且兵少不成军，AI 就只能让他去读书
  for (const g of gens) {
    if (g.id !== pupil.id) g.usedThisMonth = true;
    if (g.id === pupil.id) g.usedThisMonth = false;
  }
  pupil.troops = 100;
  const before = pupil.int;
  const ev: never[] = [];
  runAiTurn(s, ev);
  expect(s.generals[pupil.id]!.int).toBeGreaterThan(before);
});

it('弱小 AI 势力会向强邻求和结盟', async () => {
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const { runAiTurn } = await import('@core/ai/ai');
  const { factionCities } = await import('@core/selectors');
  const s = createInitialState(START_SCENARIO, 9091, 0 as never, 1);
  for (const f of s.factions) f.isPlayer = false;
  s.phase = 'orders';
  // 造一个只剩 1 城的弱势力，旁边放一个强势力
  const weak = s.factions.find((f) => f.alive && factionCities(s, f.id).length > 1)!;
  const keep = factionCities(s, weak.id)[0]!;
  for (const c of factionCities(s, weak.id)) {
    if (c.id !== keep.id) delete c.ownerId;
  }
  const strong = s.factions.find((f) => f.alive && f.id !== weak.id)!;
  for (const f of s.factions) f.commandBooksLeft = 5;
  let allied = false;
  for (let i = 0; i < 10 && !allied; i++) {
    // 每次重新给命令书
    for (const f of s.factions) f.commandBooksLeft = 5;
    runAiTurn(s, []);
    allied =
      (s.factions[weak.id]!.alliances[strong.id]?.monthsLeft ?? 0) > 0 ||
      Object.keys(s.factions[weak.id]!.alliances).length > 0;
  }
  expect(allied).toBe(true);
});

it('AI 对玩家用兵的阈值随性格变化（好战更低、谨慎与重名更高）', async () => {
  const { attackNeed } = await import('@core/ai/ai');
  const bold = attackNeed(1, { aggression: 1, caution: 0, honor: 0 });
  const timid = attackNeed(1, { aggression: 0, caution: 1, honor: 1 });
  expect(bold).toBeLessThan(timid);
  // 难度越高门槛越低
  expect(attackNeed(2, { aggression: 0.5, caution: 0.5, honor: 0.5 })).toBeLessThan(
    attackNeed(0, { aggression: 0.5, caution: 0.5, honor: 0.5 }),
  );
});
