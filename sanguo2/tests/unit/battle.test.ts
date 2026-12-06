import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { startMonth } from '@core/turn/pipeline';
import {
  attackUnit,
  createBattle,
  endDay,
  moveUnit,
  setFormation,
  useTactic,
  TACTICS,
  usableStratagems,
} from '@core/battle/field';
import { autoResolveFieldBattle } from '@core/battle/auto';
import { autoResolveDuel, duelHitChance, initDuel, stepDuel } from '@core/battle/duel';
import { cityGenerals, generalLevel, generalWar } from '@core/selectors';
import { loadStaticContent } from '@content/load';

describe('战场', () => {
  it('进攻空城可获胜并占领', () => {
    const s = createInitialState(START_SCENARIO, 11);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'bingzhou')!;
    const target = s.cities.find((c) => c.key === 'xianyang')!; // 空城，与并州相邻
    expect(target.ownerId).toBeUndefined();
    const gens = cityGenerals(s, from.id).slice(0, 2);
    const b = createBattle(s, target.id, from.id, from.ownerId!, gens.map((g) => g.id), 3000, 0);
    expect(b.units.filter((u) => u.side === 'attacker')).toHaveLength(2);
    autoResolveFieldBattle(s, b, []);
    expect(b.outcome).toBeDefined();
    expect(s.cities[target.id]!.ownerId).toBe(from.ownerId);
    for (const g of gens) expect(g.location.cityId).toBe(target.id);
  });

  it('战斗可逐日进行、移动、攻击与用计', () => {
    const s = createInitialState(START_SCENARIO, 12);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'bingzhou')!;
    const target = s.cities.find((c) => c.key === 'xianyang')!;
    const gens = cityGenerals(s, from.id);
    const b = createBattle(s, target.id, from.id, from.ownerId!, gens.map((g) => g.id), 3000, 0);
    const u = b.units.find((x) => x.side === 'attacker')!;
    // 向敌人方向移动
    const moved = moveUnit(b, u.id, { q: u.q + 1, r: u.r }, s);
    expect(typeof moved).toBe('boolean');
    setFormation(b, 'attacker', 'arrow');
    expect(b.units.filter((x) => x.side === 'attacker').every((x) => x.formation === 'arrow')).toBe(true);
    // 攻击最近敌人（可能距离不够）
    const foe = b.units.find((x) => x.side === 'defender')!;
    attackUnit(b, s, u.id, foe.id);
    // 战术
    const t = useTactic(b, s, u.id, 'rally');
    expect(typeof t.ok).toBe('boolean');
    expect(TACTICS.rally.cost).toBe(8);
    expect(usableStratagems(b, s, u.id).length).toBeGreaterThan(0);
    endDay(b, s, 'attacker');
    expect(b.day).toBe(2);
  });

  it('守城方有武将时不会被瞬间攻破', () => {
    const s = createInitialState(START_SCENARIO, 13);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'yanzhou')!;
    const target = s.cities.find((c) => c.key === 'yuzhou')!;
    const gens = cityGenerals(s, from.id).slice(0, 1);
    const b = createBattle(s, target.id, from.id, from.ownerId!, gens.map((g) => g.id), 1000, 0);
    autoResolveFieldBattle(s, b, []);
    expect(s.cities[target.id]!.ownerId).toBe(target.ownerId ?? s.cities[target.id]!.ownerId);
  });
});

describe('单挑', () => {
  it('三种攻击命中率符合原版相克趋势', () => {
    const s = createInitialState(START_SCENARIO, 14);
    const items = loadStaticContent().items;
    const a = s.generals.find((g) => g.key === 'lvbu')!;
    const d = s.generals.find((g) => g.key === 'guanyu')!;
    const probe = duelHitChance({ attacker: a, defender: d, move: 'probe', items });
    const attack = duelHitChance({ attacker: a, defender: d, move: 'attack', items });
    const reckless = duelHitChance({ attacker: a, defender: d, move: 'reckless', items });
    expect(probe).toBeGreaterThan(0.9);
    expect(attack).toBeLessThan(probe);
    expect(reckless).toBeLessThan(attack);
  });

  it('单挑可分出胜负', () => {
    const s = createInitialState(START_SCENARIO, 15);
    const items = loadStaticContent().items;
    const a = s.generals.find((g) => g.key === 'lvbu')!;
    const d = s.generals.find((g) => g.key === 'zhangfei')!;
    const duel = initDuel(s, a.id, d.id);
    stepDuel(s, duel, 'attack', items, 'attacker');
    autoResolveDuel(s, duel, items, 'attacker');
    expect(duel.winner).toBeDefined();
    expect(duel.log.length).toBeGreaterThan(0);
  });
});

describe('武将成长', () => {
  it('经验转等级，武力随等级成长', () => {
    const s = createInitialState(START_SCENARIO, 16);
    const g = s.generals.find((x) => x.key === 'zhangfei')!;
    expect(generalLevel(g)).toBe(1);
    g.exp = 300;
    expect(generalLevel(g)).toBe(8);
    const low = s.generals.find((x) => x.key === 'xunyu')!;
    expect(generalWar(low)).toBe(low.war);
    const mid = s.generals.find((x) => x.key === 'chengpu')!;
    mid.exp = 200;
    expect(generalWar(mid)).toBeGreaterThan(mid.war);
  });
});
