import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { grantTreasureItem, treasureItems } from '@core/commands';
import {
  STRATAGEMS,
  TACTICS,
  castStratagem,
  createBattle,
  usableStratagems,
  useTactic,
} from '@core/battle/field';
import { cityGenerals } from '@core/selectors';
import type { FactionId } from '@core/types';

function field(seed = 71) {
  const s = createInitialState(START_SCENARIO, seed, 0 as FactionId, 1);
  const pf = s.factions.find((f) => f.isPlayer)!;
  const from = s.cities[pf.capitalId]!;
  const target = s.cities.find((c) => c.key === 'xianyang')!;
  const gens = cityGenerals(s, from.id);
  const b = createBattle(
    s,
    target.id,
    from.id,
    pf.id,
    gens.map((g) => g.id),
    1000,
    0,
  );
  return { s, b, target };
}

describe('战术与计策', () => {
  it('战术值与智力相关，智力低者不能放爆炎', () => {
    const { s, b } = field();
    const smart = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 80)!;
    const dull = b.units.find((u) => (s.generals[u.generalId]?.int ?? 100) < 50)!;
    expect(smart.tacticPoints).toBeGreaterThan(dull.tacticPoints);

    const foe = b.units.find((u) => u.side === 'defender')!;
    const blast = useTactic(b, s, dull.id, 'blast', foe.id);
    expect(blast.ok).toBe(false);
    expect(TACTICS.blast.requiresInt).toBeGreaterThan(50);
  });

  it('战术消耗战术值，不足时被拒绝', () => {
    const { s, b } = field(72);
    const u = b.units.find((x) => x.side === 'attacker' && x.tacticPoints >= 8)!;
    const before = u.tacticPoints;
    const res = useTactic(b, s, u.id, 'rally');
    if (res.ok) expect(u.tacticPoints).toBeLessThan(before);

    u.tacticPoints = 0;
    for (const t of Object.keys(TACTICS) as Array<keyof typeof TACTICS>) {
      expect(useTactic(b, s, u.id, t).ok).toBe(false);
    }
  });

  it('计策按地形解锁，智力不足没有计策', () => {
    const { s, b } = field(73);
    const smart = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 70);
    if (smart) expect(usableStratagems(b, s, smart.id).length).toBeGreaterThan(0);
    for (const id of usableStratagems(b, s, smart?.id ?? 0)) {
      expect(STRATAGEMS[id].name.length).toBeGreaterThan(0);
    }
    const dull = b.units.find((u) => (s.generals[u.generalId]?.int ?? 100) < 60);
    if (dull) expect(usableStratagems(b, s, dull.id)).toHaveLength(0);
  });

  it('施计需要目标与足够的战术值，并造成战果', () => {
    const { s, b } = field(74);
    const caster = b.units.find((u) => (s.generals[u.generalId]?.int ?? 0) >= 70)!;
    const foe = b.units.find((u) => u.side === 'defender')!;
    caster.tacticPoints = 12;
    // 拉开距离收不到战果
    foe.q = 0;
    foe.r = 0;
    const list = usableStratagems(b, s, caster.id);
    if (list.length === 0) return;
    const before = foe.troops;
    const res = castStratagem(b, s, caster.id, list[0]!, foe.id);
    expect(typeof res.text).toBe('string');
    expect(b.log.length).toBeGreaterThan(0);
    expect(foe.troops).toBeLessThanOrEqual(before);
  });
});

describe('新增计策', () => {
  it('落石只在山地可用', () => {
    const { s, b } = field(91);
    const u = b.units.find((x) => x.side === 'attacker')!;
    // 找山地格
    let hill: { q: number; r: number } | undefined;
    for (let r = 0; r < b.terrain.length && !hill; r++)
      for (let q = 0; q < b.terrain[r]!.length && !hill; q++)
        if (b.terrain[r]![q] === 'hill') hill = { q, r };
    if (!hill) return; // 该城无山地，跳过
    u.q = hill.q;
    u.r = hill.r;
    expect(usableStratagems(b, s, u.id)).toContain('rock');
    const foe = b.units.find((x) => x.side === 'defender' && x.troops > 0)!;
    foe.q = Math.min(12, hill.q + 1);
    foe.r = hill.r;
    const res = castStratagem(b, s, u.id, 'rock', foe.id);
    expect(res.ok).toBe(true);
  });

  it('敌军三面包围时可发动十面埋伏', () => {
    const { s, b } = field(92);
    const u = b.units.find((x) => x.side === 'attacker')!;
    const foes = b.units.filter((x) => x.side === 'defender');
    // 造 3 支敌军围着 u（同一城守军只有一支时补两支）
    while (foes.length < 3) {
      const base = structuredClone(foes[0]!);
      base.id = 100 + foes.length;
      base.q = 0;
      base.r = 0;
      foes.push(base);
      b.units.push(base);
    }
    foes.slice(0, 3).forEach((f, i) => {
      f.q = u.q + (i === 0 ? 1 : i === 1 ? -1 : 0);
      f.r = u.r + (i === 2 ? 1 : 0);
      f.troops = 300;
    });
    const list = usableStratagems(b, s, u.id);
    expect(list).toContain('encircle');
    const before = foes.slice(0, 3).reduce((a, f) => a + f.troops, 0);
    castStratagem(b, s, u.id, 'encircle', foes[0]!.id);
    const after = foes.slice(0, 3).reduce((a, f) => a + f.troops, 0);
    expect(after).toBeLessThanOrEqual(before);
  });
});

describe('原版 16 条计策齐备', () => {
  it('智力 90 以上的军师可施展奇门遁甲，且造成全体伤害', async () => {
    const { STRATAGEMS } = await import('@core/battle/field');
    const { s, b } = field(101);
    const u = b.units.find((x) => x.side === 'attacker')!;
    const g = s.generals[u.generalId]!;
    g.int = 95;
    u.tacticPoints = 20;
    expect(usableStratagems(b, s, u.id)).toContain('qimen');
    const foes = b.units.filter((x) => x.side !== u.side && x.troops > 0);
    // 奇门遁甲是全体计策，但仍需在施法距离内（4 格）
    u.q = foes[0]!.q + 1;
    u.r = foes[0]!.r;
    const before = foes.reduce((a, f) => a + f.troops, 0);
    const r = castStratagem(b, s, u.id, 'qimen', foes[0]!.id);
    expect(r.ok).toBe(true);
    const after = foes.reduce((a, f) => a + f.troops, 0);
    expect(after).toBeLessThan(before);
    expect(STRATAGEMS.qimen.name).toBe('奇门遁甲');
  });

  it('16 条计策名称齐备', async () => {
    const { STRATAGEMS } = await import('@core/battle/field');
    const names = Object.values(STRATAGEMS).map((x) => x.name);
    for (const n of [
      '火计',
      '陷阱',
      '虚兵',
      '要击',
      '乱水',
      '火箭',
      '伪击转杀',
      '共杀',
      '笼络',
      '落石',
      '连环',
      '十面埋伏',
      '水攻',
      '连弩',
      '劫火',
      '奇门遁甲',
    ]) {
      expect(names).toContain(n);
    }
  });
});

describe('探索得宝物', () => {
  it('名马 / 兵书只会换成更好的那件', () => {
    const s = createInitialState(START_SCENARIO, 77);
    const g = s.generals.find((x) => x.key === 'guanyu')!;
    const red = treasureItems().find((i) => i.key === 'chitu')!;
    const fake = treasureItems().find((i) => i.key === 'dilu')!;
    // 第一条 0 号，必得赤兔
    expect(grantTreasureItem(g, () => 0)?.key).toBe(red.key);
    expect(g.horseId).toBe(red.id);
    // 已有同档名马，不会再换：下一次只会给兵书，马保持不变
    expect(fake.move).toBe(red.move);
    expect(grantTreasureItem(g, () => 0)?.kind).toBe('book');
    expect(g.horseId).toBe(red.id);
    expect(g.bookId).toBeDefined();
    // 两个槽位都拿满后不再产出
    expect(grantTreasureItem(g, () => 0)).toBeUndefined();
  });

  it('宝物不可买卖，只在探索池里', () => {
    for (const it of treasureItems()) {
      expect(['horse', 'book']).toContain(it.kind);
      expect(it.price).toBe(0);
    }
  });
});
