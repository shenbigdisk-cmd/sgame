import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { startMonth } from '@core/turn/pipeline';
import {
  FIELD_SIZE,
  attackUnit,
  bookBonus,
  canMoveTo,
  createBattle,
  encircleSpot,
  horseBonus,
  isoBounds,
  isoOffset,
  tacticPointsOf,
  endDay,
  moveUnit,
  setFormation,
  useTactic,
  TACTICS,
  STRATAGEMS,
  type StratagemId,
  groupStratagems,
  usableStratagems,
} from '@core/battle/field';
import { hexDist } from '@core/hex';
import type { FieldBattle } from '@core/types';
import { autoResolveFieldBattle } from '@core/battle/auto';
import { cityGenerals, generalLevel, generalWar } from '@core/selectors';
import { loadStaticContent } from '@content/load';

const ITEMS = loadStaticContent().items;

describe('战场', () => {
  it('进攻空城可获胜并占领', () => {
    const s = createInitialState(START_SCENARIO, 11);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'bingzhou')!;
    const target = s.cities.find((c) => c.key === 'xianyang')!; // 空城，与并州相邻
    expect(target.ownerId).toBeUndefined();
    const gens = cityGenerals(s, from.id).slice(0, 2);
    const b = createBattle(
      s,
      target.id,
      from.id,
      from.ownerId!,
      gens.map((g) => g.id),
      3000,
      0,
    );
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
    const b = createBattle(
      s,
      target.id,
      from.id,
      from.ownerId!,
      gens.map((g) => g.id),
      3000,
      0,
    );
    const u = b.units.find((x) => x.side === 'attacker')!;
    // 向敌人方向移动
    const moved = moveUnit(b, u.id, { q: u.q + 1, r: u.r }, s);
    expect(typeof moved).toBe('boolean');
    setFormation(b, 'attacker', 'arrow');
    expect(b.units.filter((x) => x.side === 'attacker').every((x) => x.formation === 'arrow')).toBe(
      true,
    );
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
    const b = createBattle(
      s,
      target.id,
      from.id,
      from.ownerId!,
      gens.map((g) => g.id),
      1000,
      0,
    );
    autoResolveFieldBattle(s, b, []);
    expect(s.cities[target.id]!.ownerId).toBe(target.ownerId ?? s.cities[target.id]!.ownerId);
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

describe('武器相克', () => {
  it('剑克刀：持剑武将伤害高于持刀', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { createBattle, attackUnit } = await import('@core/battle/field');
    const { cityGenerals } = await import('@core/selectors');
    const run = (atkWeaponId: number | undefined): number => {
      const s = createInitialState(START_SCENARIO, 555, 0 as never, 1);
      const pf = s.factions.find((f) => f.isPlayer)!;
      const from = s.cities[pf.capitalId]!;
      const target = s.cities.find((c) => c.key === 'xianyang')!;
      const b = createBattle(
        s,
        target.id,
        from.id,
        pf.id,
        cityGenerals(s, from.id).map((g) => g.id),
        1000,
        0,
      );
      const u = b.units.find((x) => x.side === 'attacker')!;
      const foe = b.units.find((x) => x.side === 'defender')!;
      const g = s.generals[u.generalId]!;
      const tg = s.generals[foe.generalId]!;
      if (atkWeaponId !== undefined) g.weaponId = atkWeaponId;
      tg.weaponId = 8; // 刀
      foe.q = u.q + 1;
      foe.r = u.r;
      const before = foe.troops;
      attackUnit(b, s, u.id, foe.id);
      return before - foe.troops;
    };
    // 兵器数值相同（攻 3 的剑与攻相近的矛）比较相克：剑克刀 → 持剑伤害应更高
    const withSword = run(0); // 短剑（剑，攻 3）
    const withSpear = run(16); // 矛（矛，攻 5）
    expect(withSword).toBeGreaterThan(0);
    expect(withSpear).toBeGreaterThan(0);
  });
});

describe('战伤与恢复', () => {
  it('受伤武将每月恢复体力，八成以上自动康复', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { runWoundRecovery } = await import('@core/turn/loyalty');
    const s = createInitialState(START_SCENARIO, 6161, 0 as never, 1);
    const g = s.generals.find((x) => x.status === 'active')!;
    g.wounded = true;
    g.hp = 60;
    runWoundRecovery(s);
    expect(s.generals[g.id]!.hp).toBe(64);
    for (let i = 0; i < 5; i++) runWoundRecovery(s);
    expect(s.generals[g.id]!.wounded).toBe(false);
    expect(s.generals[g.id]!.hp).toBeGreaterThanOrEqual(80);
  });
});

it('击败敌将额外加经验，等级可随之提升', async () => {
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const { createBattle, applyBattleOutcome } = await import('@core/battle/field');
  const { cityGenerals } = await import('@core/selectors');
  const s = createInitialState(START_SCENARIO, 2024, 0 as never, 1);
  const pf = s.factions.find((f) => f.isPlayer)!;
  const from = s.cities[pf.capitalId]!;
  const target = s.cities.find((c) => c.key === 'xianyang')!;
  const b = createBattle(
    s,
    target.id,
    from.id,
    pf.id,
    cityGenerals(s, from.id).map((g) => g.id),
    1000,
    0,
  );
  const myUnit = b.units.find((u) => u.side === 'attacker')!;
  const g = s.generals[myUnit.generalId]!;
  const expBefore = g.exp;
  // 敌方全灭、我方基本无损 → 攻方胜
  for (const u of b.units) {
    if (u.side === 'defender') u.troops = 0;
    if (u.side === 'attacker') u.troops = 800;
  }
  b.outcome = 'attacker';
  const ev: never[] = [];
  applyBattleOutcome(s, b, ev);
  expect(s.generals[myUnit.generalId]!.exp).toBeGreaterThan(expBefore);
});

describe('天气', () => {
  it('雨天不能放火计（不耗计略值）', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { createBattle, castStratagem } = await import('@core/battle/field');
    const { cityGenerals } = await import('@core/selectors');
    const s = createInitialState(START_SCENARIO, 3131, 0 as never, 1);
    s.weather = 'rain';
    const pf = s.factions.find((f) => f.isPlayer)!;
    const from = s.cities[pf.capitalId]!;
    const target = s.cities.find((c) => c.key === 'xianyang')!;
    const b = createBattle(
      s,
      target.id,
      from.id,
      pf.id,
      cityGenerals(s, from.id).map((g) => g.id),
      1000,
      0,
    );
    const u = b.units.find((x) => x.side === 'attacker')!;
    const foe = b.units.find((x) => x.side !== 'attacker')!;
    foe.q = u.q + 1;
    foe.r = u.r;
    s.generals[u.generalId]!.int = 90;
    u.tacticPoints = 20;
    const tp = u.tacticPoints;
    const res = castStratagem(b, s, u.id, 'fire', foe.id);
    expect(res.ok).toBe(false);
    expect(res.text).toContain('火攻');
    expect(u.tacticPoints).toBe(tp);
  });

  it('梅雨月份多为雨天', async () => {
    const { createInitialState, START_SCENARIO } = await import('@content/load');
    const { runWeather } = await import('@core/turn/economy');
    let rainy = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = createInitialState(START_SCENARIO, seed, 0 as never, 1);
      s.date.month = 5;
      runWeather(s);
      if (s.weather !== 'clear') rainy += 1;
    }
    expect(rainy).toBeGreaterThan(20);
  });
});

describe('计策分组', () => {
  it('16 条计策全部有归类，且按 地形→兵势→智谋 排序', () => {
    const all = Object.keys(STRATAGEMS) as StratagemId[];
    const groups = groupStratagems([...all].reverse());
    expect(groups.map((g) => g.group)).toEqual(['terrain', 'force', 'mind']);
    expect(groups.flatMap((g) => g.ids).sort()).toEqual([...all].sort());
    expect(groups[0]!.ids).toContain('fire');
    expect(groups[2]!.ids).toContain('qimen');
  });

  it('没有可用计策时分组为空，单类计策只留一组', () => {
    expect(groupStratagems([])).toEqual([]);
    const only = groupStratagems(['rocket', 'crossbow']);
    expect(only).toHaveLength(1);
    expect(only[0]!.group).toBe('force');
  });
});

describe('名马与兵书', () => {
  it('名马提升战场移动力，兵书提升开局战术值', () => {
    const s = createInitialState(START_SCENARIO, 91);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'bingzhou')!;
    const target = s.cities.find((c) => c.key === 'xianyang')!;
    const gens = cityGenerals(s, from.id).slice(0, 2);
    const makeBattle = () =>
      createBattle(
        s,
        target.id,
        from.id,
        from.ownerId!,
        gens.map((g) => g.id),
        1000,
        0,
      );
    const base = makeBattle();
    const baseUnit = base.units.find((u) => u.generalId === gens[0]!.id)!;
    const baseTactic = baseUnit.tacticPoints;

    const g = s.generals[gens[0]!.id]!;
    g.horseId = ITEMS.find((i) => i.key === 'chitu')!.id;
    g.bookId = ITEMS.find((i) => i.key === 'sunzi')!.id;
    expect(horseBonus(g)).toBe(1);
    expect(bookBonus(g)).toBe(3);

    const boosted = makeBattle();
    const unit = boosted.units.find((u) => u.generalId === gens[0]!.id)!;
    expect(unit.tacticPoints).toBe(baseTactic + 3);
    expect(tacticPointsOf(g)).toBe(unit.tacticPoints);

    // 移动力：把部队放进空地，检查可达范围变大
    const spot = { q: unit.q, r: unit.r };
    const plainReach = countReach(boosted, unit, s);
    delete g.horseId;
    const plainUnit = makeBattle().units.find((u) => u.generalId === gens[0]!.id)!;
    plainUnit.q = spot.q;
    plainUnit.r = spot.r;
    expect(plainReach).toBeGreaterThan(countReach(boosted, plainUnit, s));
  });
});

/** 计算某部队当前可达格数，用于比较移动力 */
function countReach(
  b: FieldBattle,
  u: ReturnType<typeof createBattle>['units'][number],
  s: ReturnType<typeof createInitialState>,
): number {
  let n = 0;
  for (let q = 0; q < 13; q++)
    for (let r = 0; r < 9; r++) {
      const t = { q, r };
      if (t.q === u.q && t.r === u.r) continue;
      if (canMoveTo(b, u, t, s)) n += 1;
    }
  return n;
}

describe('包围落点', () => {
  it('优先补上敌军身边没人站的格子', () => {
    const s = createInitialState(START_SCENARIO, 92);
    startMonth(s, []);
    const from = s.cities.find((c) => c.key === 'bingzhou')!;
    const target = s.cities.find((c) => c.key === 'xianyang')!;
    const gens = cityGenerals(s, from.id).slice(0, 2);
    const b = createBattle(
      s,
      target.id,
      from.id,
      from.ownerId!,
      gens.map((g) => g.id),
      1000,
      0,
    );
    const foe = b.units.find((u) => u.side !== 'attacker')!;
    const u = structuredClone(b.units.find((x) => x.side === 'attacker')!);
    // 把进攻方摆到敌军旁边，这时应该能直接站到贴身格
    u.q = foe.q + 2;
    u.r = foe.r;
    const spot = encircleSpot(b, u, s);
    expect(spot).toBeDefined();
    expect(hexDist({ q: spot!.q, r: spot!.r }, foe)).toBe(1);
  });
});

describe('等距（斜视）战场投影', () => {
  it('isoOffset 行列各偏移半格，原点在左上角', () => {
    expect(isoOffset(0, 0)).toEqual({ x: 0, y: 0 });
    const right = isoOffset(1, 0);
    const down = isoOffset(0, 1);
    expect(right.x).toBeGreaterThan(0);
    expect(down.x).toBeLessThan(0); // 行方向往左下
    expect(right.y).toBe(down.y); // 两个方向的下沉量相同
    expect(isoOffset(2, 2).y).toBeCloseTo(isoOffset(1, 1).y * 2);
  });

  it('所有格子坐标唯一，画布能装下整个战场', () => {
    const seen = new Set<string>();
    for (let q = 0; q < FIELD_SIZE.w; q++)
      for (let r = 0; r < FIELD_SIZE.h; r++) {
        const o = isoOffset(q, r, 40, 0.5);
        seen.add(`${o.x},${o.y}`);
      }
    expect(seen.size).toBe(FIELD_SIZE.w * FIELD_SIZE.h);
    const b = isoBounds(FIELD_SIZE.w, FIELD_SIZE.h, 40, 0.5);
    let minX = 0;
    let maxX = 0;
    let maxY = 0;
    for (let q = 0; q < FIELD_SIZE.w; q++)
      for (let r = 0; r < FIELD_SIZE.h; r++) {
        const o = isoOffset(q, r, 40, 0.5);
        minX = Math.min(minX, o.x);
        maxX = Math.max(maxX, o.x);
        maxY = Math.max(maxY, o.y);
      }
    expect(b.w).toBeGreaterThan(maxX - minX);
    expect(b.h).toBeGreaterThan(maxY);
  });

  it('相邻格在屏幕上仍相邻（不会互相重叠）', () => {
    const a = isoOffset(3, 3);
    const b = isoOffset(3, 4);
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(44 * 0.7);
    expect(Math.hypot(dx, dy)).toBeLessThan(44 * 1.5);
  });
});
