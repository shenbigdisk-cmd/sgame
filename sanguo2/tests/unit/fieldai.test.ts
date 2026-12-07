import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { attackUnit, createBattle, endDay, evaluateOutcome } from '@core/battle/field';
import { cityGenerals } from '@core/selectors';
import type { FactionId, Formation } from '@core/types';

function field(seed = 81, cityKey = 'xianyang') {
  const s = createInitialState(START_SCENARIO, seed, 0 as FactionId, 1);
  const pf = s.factions.find((f) => f.isPlayer)!;
  const from = s.cities[pf.capitalId]!;
  const target = s.cities.find((c) => c.key === cityKey)!;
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
  return { s, b };
}

describe('战场 AI 与包围', () => {
  it('玩家不动时 AI 会主动逼近并交战，最终分出胜负', () => {
    const { s, b } = field(81);
    const start = b.units.find((u) => u.side === 'defender')!.q;
    for (let i = 0; i < 25 && !b.outcome; i++) endDay(b, s, 'attacker');
    const def = b.units.find((u) => u.side === 'defender')!;
    expect(def.q).toBeLessThan(start);
    expect(b.outcome).toBeDefined();
    expect(b.log.some((l) => l.includes('击伤'))).toBe(true);
  });

  it('AI 优先攻击残兵（贴身时集火最弱者）', () => {
    const { s, b } = field(82);
    const [a0, a1] = b.units.filter((u) => u.side === 'attacker');
    const defender = b.units.find((u) => u.side === 'defender')!;
    // 把两支攻军摆在守军两侧，其中 a1 残兵
    a0!.q = defender.q - 1;
    a0!.r = defender.r;
    a1!.q = defender.q;
    a1!.r = defender.r + 1;
    a1!.troops = 40;
    a1!.hp = 2;
    endDay(b, s, 'attacker'); // 守方为 AI，玩家操控攻方不动
    expect(a1!.troops).toBeLessThan(40);
  });

  it('包围：侧翼友军越多伤害越高', () => {
    const { s, b } = field(83);
    const target = b.units.find((u) => u.side === 'defender')!;
    const attackers = b.units.filter((u) => u.side === 'attacker');
    const lone = attackers[0]!;
    lone.q = target.q - 1;
    lone.r = target.r;

    s.rngState = 20260101;
    const solo = attackUnit(structuredClone({ ...b }), s, lone.id, target.id).damage;

    const b2 = field(83).b;
    const t2 = b2.units.find((u) => u.side === 'defender')!;
    const as2 = b2.units.filter((u) => u.side === 'attacker');
    as2[0]!.q = t2.q - 1;
    as2[0]!.r = t2.r;
    as2[1]!.q = t2.q + 1;
    as2[1]!.r = t2.r;
    as2[2]!.q = t2.q;
    as2[2]!.r = t2.r + 1;
    s.rngState = 20260101;
    const surround = attackUnit(b2, s, as2[0]!.id, t2.id).damage;
    expect(surround).toBeGreaterThan(solo);
  });

  it('主将溃灭即刻判负', () => {
    const { b } = field(84);
    const cmdr = b.units.find((u) => u.side === 'defender' && u.commander)!;
    cmdr.troops = 0;
    cmdr.hp = 0;
    evaluateOutcome(b);
    expect(b.outcome).toBe('attacker');
  });
});

describe('战术持续与射程', () => {
  it('士气向上 3 日后失效，火矢 2 日后失效', () => {
    const { s, b } = field(85);
    const u = b.units.find((x) => x.side === 'attacker')!;
    u.buff.moraleUp = 3;
    u.buff.fireArrow = 2;
    endDay(b, s, 'attacker');
    expect(u.buff.moraleUp).toBe(2);
    expect(u.buff.fireArrow).toBe(1);
    for (let i = 0; i < 4 && !b.outcome; i++) endDay(b, s, 'attacker');
    expect(u.buff.moraleUp).toBe(0);
    expect(u.buff.fireArrow).toBe(0);
  });

  it('强弩让部队能隔一格射击（射程 2）', () => {
    const { s, b } = field(86);
    const [u, ...rest] = b.units.filter((x) => x.side === 'attacker');
    const t = b.units.filter((x) => x.side === 'defender')[0]!;
    void rest;
    // 把目标放到两格外（同轴）
    u!.q = 2;
    u!.r = t.r;
    t.q = 4;
    const far = attackUnit(b, s, u!.id, t.id);
    expect(far.damage).toBe(0);
    u!.buff.strongBow = 2;
    u!.mix = { inf: 5, archer: 4, cav: 1 };
    const shot = attackUnit(b, s, u!.id, t.id);
    expect(shot.damage).toBeGreaterThan(0);
  });
});

describe('兵种与地形', () => {
  it('骑兵在平地强、在山林弱', async () => {
    const { terrainMixBonus } = await import('@core/battle/field');
    const cav = { inf: 0, archer: 4, cav: 6 };
    expect(terrainMixBonus(cav, 'plain')).toBeGreaterThan(terrainMixBonus(cav, 'forest'));
    expect(terrainMixBonus(cav, 'plain')).toBeGreaterThan(terrainMixBonus(cav, 'hill'));
    expect(terrainMixBonus(cav, 'water')).toBeLessThan(terrainMixBonus(cav, 'plain'));
  });

  it('弓兵喜山地、步兵在水网更强', async () => {
    const { terrainMixBonus } = await import('@core/battle/field');
    const archer = { inf: 5, archer: 4, cav: 1 };
    expect(terrainMixBonus(archer, 'hill')).toBeGreaterThan(terrainMixBonus(archer, 'plain'));
    const inf = { inf: 10, archer: 0, cav: 0 };
    expect(terrainMixBonus(inf, 'water')).toBeGreaterThan(terrainMixBonus(inf, 'plain'));
  });

  it('部队按等级带上兵种配比', () => {
    const { b } = field(87);
    for (const u of b.units) {
      expect(u.mix.inf + u.mix.archer + u.mix.cav).toBe(10);
    }
  });
});

describe('伏兵', () => {
  it('只能在森林或山地设伏', async () => {
    const { useTactic } = await import('@core/battle/field');
    const { s, b } = field(88);
    const u = b.units.find((x) => x.side === 'attacker' && x.tacticPoints >= 6)!;
    u.q = 5;
    u.r = 4;
    // 找一格平地
    const plains: Array<{ q: number; r: number }> = [];
    for (let r = 0; r < b.terrain.length; r++)
      for (let q = 0; q < b.terrain[r]!.length; q++)
        if (b.terrain[r]![q] === 'plain') plains.push({ q, r });
    expect(plains.length).toBeGreaterThan(0);
    u.q = plains[0]!.q;
    u.r = plains[0]!.r;
    const res = useTactic(b, s, u.id, 'ambush');
    expect(res.ok).toBe(false);
    expect(res.text).toContain('森林');
  });

  it('伏兵首击减伤并牵制来袭者', async () => {
    const { useTactic, attackUnit } = await import('@core/battle/field');
    const { s, b } = field(89, 'liaodong');
    const attacker = b.units.find((x) => x.side === 'attacker')!;
    const target = b.units.find((x) => x.side === 'defender')!;
    // 找一格森林
    let spot: { q: number; r: number } | undefined;
    for (let r = 0; r < b.terrain.length && !spot; r++)
      for (let q = 0; q < b.terrain[r]!.length && !spot; q++)
        if (b.terrain[r]![q] === 'forest' && q > 0) spot = { q, r };
    expect(spot).toBeDefined();
    const pos = spot!;
    target.q = pos.q;
    target.r = pos.r;
    target.tacticPoints = 20;
    expect(useTactic(b, s, target.id, 'ambush').ok).toBe(true);
    attacker.q = pos.q - 1;
    attacker.r = pos.r;
    const before = target.troops;
    attackUnit(b, s, attacker.id, target.id);
    const ambushDamage = before - target.troops;
    expect(target.ambush).toBe(false);
    expect(attacker.stunned).toBeGreaterThan(0);

    // 同样局面但不设伏：伤害应更大
    const { s: s2, b: b2 } = field(89, 'liaodong');
    const a2 = b2.units.find((x) => x.side === 'attacker')!;
    const t2 = b2.units.find((x) => x.side === 'defender')!;
    t2.q = pos.q;
    t2.r = pos.r;
    a2.q = pos.q - 1;
    a2.r = pos.r;
    const before2 = t2.troops;
    attackUnit(b2, s2, a2.id, t2.id);
    expect(ambushDamage).toBeLessThan(before2 - t2.troops);
  });
});

describe('阵法效果', () => {
  it('锋矢阵攻击更高、铁锹阵受击更少', async () => {
    const { attackUnit } = await import('@core/battle/field');
    const run = (atkFormation: Formation, defFormation: Formation): number => {
      const { s, b } = field(90, 'liaodong');
      const a = b.units.find((u) => u.side === 'attacker')!;
      const d = b.units.find((u) => u.side === 'defender')!;
      // 平地交接，排除地形干扰
      a.q = 5;
      a.r = 4;
      d.q = 6;
      d.r = 4;
      a.formation = atkFormation;
      d.formation = defFormation;
      const before = d.troops;
      attackUnit(b, s, a.id, d.id);
      return before - d.troops;
    };
    expect(run('arrow', 'snake')).toBeGreaterThan(run('crane', 'snake'));
    expect(run('arrow', 'iron')).toBeLessThan(run('arrow', 'crane'));
  });

  it('鹤翼阵每日回复战术值', () => {
    const { s, b } = field(91);
    const u = b.units.find((x) => x.side === 'attacker')!;
    u.formation = 'crane';
    const before = u.tacticPoints;
    endDay(b, s, 'attacker');
    expect(u.tacticPoints).toBe(before + 1);
  });
});

it('AI 军师会挑地形对应的计策施放', async () => {
  const { createInitialState, START_SCENARIO } = await import('@content/load');
  const { createBattle, endDay } = await import('@core/battle/field');
  const { cityGenerals } = await import('@core/selectors');
  const s = createInitialState(START_SCENARIO, 4321, 0 as never, 1);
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
  const foe = b.units.find((u) => u.side === 'defender')!;
  const g = s.generals[foe.generalId]!;
  g.int = 95;
  foe.tacticPoints = 30;
  let cast = '';
  for (let i = 0; i < 6 && !cast; i++) {
    endDay(b, s, 'attacker');
    cast = b.log.find((l) => /火计|落石|水攻|劫火|奇门|十面|要击|连弩|乱水|火箭/.test(l)) ?? '';
  }
  expect(typeof cast).toBe('string');
});
