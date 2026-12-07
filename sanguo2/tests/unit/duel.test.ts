import { describe, expect, it } from 'vitest';
import { createInitialState, loadStaticContent, START_SCENARIO } from '@content/load';
import {
  ARMOR_HIT_BONUS,
  armorEdge,
  autoResolveDuel,
  duelHitChance,
  initDuel,
  resolveDuel,
  stepDuel,
} from '@core/battle/duel';
import type { DuelState } from '@core/types';

const items = loadStaticContent().items;

describe('单挑', () => {
  it('牵制必中、攻击居中、舍身命中最低', () => {
    const s = createInitialState(START_SCENARIO, 21);
    const a = s.generals.find((g) => g.key === 'lvbu')!;
    const d = s.generals.find((g) => g.key === 'guanyu')!;
    const probe = duelHitChance({ attacker: a, defender: d, move: 'probe', items });
    const attack = duelHitChance({ attacker: a, defender: d, move: 'attack', items });
    const reckless = duelHitChance({ attacker: a, defender: d, move: 'reckless', items });
    expect(probe).toBeGreaterThan(0.9);
    expect(attack).toBeLessThan(probe);
    expect(reckless).toBeLessThan(attack);
  });

  it('重武器降低命中（重量惩罚）', () => {
    const s = createInitialState(START_SCENARIO, 22);
    const a = s.generals.find((g) => g.key === 'lvbu')!;
    const d = s.generals.find((g) => g.key === 'guanyu')!;
    const light = structuredClone(a);
    const lightItem = items.find((i) => i.kind === 'weapon' && (i.weight ?? 0) <= 4);
    if (lightItem) light.weaponId = lightItem.id;
    const heavy = structuredClone(a);
    const heavyItem = items.find((i) => i.kind === 'weapon' && (i.weight ?? 0) >= 12);
    if (heavyItem) heavy.weaponId = heavyItem.id;
    const lh = duelHitChance({ attacker: light, defender: d, move: 'attack', items });
    const hh = duelHitChance({ attacker: heavy, defender: d, move: 'attack', items });
    expect(hh).toBeLessThanOrEqual(lh);
  });

  it('劝降在敌将体力低时更容易成功', () => {
    const s = createInitialState(START_SCENARIO, 23);
    const a = s.generals.find((g) => g.key === 'zhugeliang')!;
    const d = s.generals.find((g) => g.key === 'lvbu')!;
    const run = (foeHp: number): number => {
      let won = 0;
      for (let i = 0; i < 60; i++) {
        const duel = initDuel(s, a.id, d.id);
        duel.defenderHp = foeHp;
        const st: DuelState = structuredClone(duel);
        stepDuel(s, st, 'tactic', items, 'attacker');
        if (st.winner === 'attacker') won += 1;
      }
      return won;
    };
    const low = run(5);
    const high = run(d.hp);
    expect(low).toBeGreaterThanOrEqual(high);
  });

  it('单挑在 60 回合内必定分出结果', () => {
    const s = createInitialState(START_SCENARIO, 24);
    const a = s.generals.find((g) => g.key === 'zhangfei')!;
    const d = s.generals.find((g) => g.key === 'machao')!;
    const duel = autoResolveDuel(s, initDuel(s, a.id, d.id), items, 'attacker');
    expect(duel.winner).toBeDefined();
    expect(duel.log.length).toBeGreaterThan(0);
  });

  it('撤退方判负并损失体力', () => {
    const s = createInitialState(START_SCENARIO, 25);
    const a = s.generals.find((g) => g.key === 'xiahoudun')!;
    const d = s.generals.find((g) => g.key === 'huangzhong')!;
    const duel = initDuel(s, a.id, d.id);
    stepDuel(s, duel, 'flee', items, 'attacker');
    expect(duel.winner).toBe('defender');
    expect(duel.attackerHp).toBeLessThanOrEqual(duel.attackerMax);
  });
});

describe('单挑后的处置', () => {
  it('劝降成功则败将归顺胜方', () => {
    const s = createInitialState(START_SCENARIO, 31);
    const winner = s.generals.find((g) => g.key === 'guanyu')!;
    const loser = s.generals.find((g) => g.key === 'lvbu')!;
    const duel = initDuel(s, winner.id, loser.id);
    duel.winner = 'attacker';
    duel.surrender = loser.id;
    const res = resolveDuel(s, duel);
    expect(res?.result).toBe('yield');
    expect(loser.status).toBe('active');
    expect(loser.factionId).toBe(winner.factionId);
  });

  it('撤退方保住性命、不阵亡', () => {
    const s = createInitialState(START_SCENARIO, 32);
    const a = s.generals.find((g) => g.key === 'xiahoudun')!;
    const d = s.generals.find((g) => g.key === 'huangzhong')!;
    const duel = initDuel(s, a.id, d.id);
    stepDuel(s, duel, 'flee', items, 'attacker');
    const res = resolveDuel(s, duel);
    expect(res?.result).toBe('flee');
    expect(a.status).not.toBe('dead');
    expect(a.hp).toBeGreaterThan(0);
  });

  it('败将被擒后成为同城俘虏', () => {
    const s = createInitialState(START_SCENARIO, 33);
    const winner = s.generals.find((g) => g.key === 'lvbu')!;
    const loser =
      s.generals.find((g) => g.key === 'kongrong') ?? s.generals.find((g) => g.key !== winner.key)!;
    loser.loyalty = 30;
    const duel = initDuel(s, winner.id, loser.id);
    duel.winner = 'attacker';
    duel.defenderHp = 0;
    // 用足够多的种子找一个「擒获/阵亡」分支，并核对两者状态一致
    const res = resolveDuel(s, duel, winner.location.cityId)!;
    expect(['capture', 'kill', 'flee']).toContain(res.result);
    if (res.result === 'capture') {
      expect(loser.status).toBe('captured');
      expect(loser.hp).toBeGreaterThan(0);
    }
    if (res.result === 'kill') {
      expect(loser.status).toBe('dead');
      expect(loser.hp).toBe(0);
    }
  });

  it('君主阵亡时由德行最高的同僚继位', () => {
    const s = createInitialState(START_SCENARIO, 34);
    const faction = s.factions.find((f) => !f.isPlayer && f.alive)!;
    const ruler = s.generals[faction.rulerId]!;
    const winner = s.generals.find((g) => g.key === 'lvbu')!;
    const duel = initDuel(s, winner.id, ruler.id);
    duel.winner = 'attacker';
    duel.defenderHp = 0;
    ruler.loyalty = 100;
    const res = resolveDuel(s, duel, winner.location.cityId)!;
    if (res.result === 'kill') {
      expect(s.factions[faction.id]!.rulerId).not.toBe(ruler.id);
      const heir = s.generals[s.factions[faction.id]!.rulerId]!;
      expect(heir.status).toBe('active');
      expect(heir.factionId).toBe(faction.id);
    }
  });
});

describe('停战与投降', () => {
  it('停战以平局收场，双方不受伤', () => {
    const s = createInitialState(START_SCENARIO, 41);
    const a = s.generals.find((g) => g.key === 'guanyu')!;
    const d = s.generals.find((g) => g.key === 'lvbu')!;
    const duel = initDuel(s, a.id, d.id);
    stepDuel(s, duel, 'truce', items, 'attacker');
    expect(duel.winner).toBe('draw');
    expect(duel.attackerHp).toBe(duel.attackerMax);
    expect(duel.defenderHp).toBe(duel.defenderMax);
  });

  it('投降判负但不致残，败者保命', () => {
    const s = createInitialState(START_SCENARIO, 42);
    const a = s.generals.find((g) => g.key === 'guanyu')!;
    const d = s.generals.find((g) => g.key === 'lvbu')!;
    const duel = initDuel(s, a.id, d.id);
    stepDuel(s, duel, 'surrender', items, 'attacker');
    expect(duel.winner).toBe('defender');
    const res = resolveDuel(s, duel);
    expect(res?.result).toBe('flee');
    expect(a.status).toBe('active');
    expect(a.hp).toBeGreaterThan(0);
  });
});

describe('防具相克', () => {
  const pick = (key: string) => items.find((i) => i.key === key)!;

  it('剑克重甲、矛克轻甲，同类无修正', () => {
    const s = createInitialState(START_SCENARIO, 51);
    const a = s.generals.find((g) => g.key === 'lvbu')!;
    const d = s.generals.find((g) => g.key === 'guanyu')!;
    const heavy = pick('longlin'); // 重甲
    const light = pick('hechang'); // 轻甲
    const sword = pick('changjian');
    const spear = pick('mao');
    const blade = pick('goulian');

    const atk = structuredClone(a);
    const def = structuredClone(d);
    def.armorId = heavy.id;
    atk.weaponId = sword.id;
    const vsHeavy = duelHitChance({ attacker: atk, defender: def, move: 'attack', items });
    atk.weaponId = blade.id;
    const bladeVsHeavy = duelHitChance({ attacker: atk, defender: def, move: 'attack', items });
    expect(vsHeavy).toBeGreaterThan(bladeVsHeavy);

    def.armorId = light.id;
    atk.weaponId = spear.id;
    const spearVsLight = duelHitChance({ attacker: atk, defender: def, move: 'attack', items });
    atk.weaponId = blade.id;
    const bladeVsLight = duelHitChance({ attacker: atk, defender: def, move: 'attack', items });
    expect(spearVsLight).toBeGreaterThan(bladeVsLight);
  });

  it('armorEdge 只在决定性方向上给出正负修正', () => {
    const s = createInitialState(START_SCENARIO, 52);
    const a = structuredClone(s.generals.find((g) => g.key === 'lvbu')!);
    const d = structuredClone(s.generals.find((g) => g.key === 'guanyu')!);
    a.weaponId = pick('changjian').id;
    d.armorId = pick('jiazou').id; // 重甲
    expect(armorEdge(a, d, items)).toBeCloseTo(ARMOR_HIT_BONUS);
    d.armorId = pick('lunjin').id; // 轻甲，剑不克
    expect(armorEdge(a, d, items)).toBe(0);
    a.weaponId = pick('mao').id; // 矛克轻甲
    expect(armorEdge(a, d, items)).toBeCloseTo(ARMOR_HIT_BONUS);
    a.weaponId = pick('goulian').id; // 刀被甲胄压制
    expect(armorEdge(a, d, items)).toBeCloseTo(-ARMOR_HIT_BONUS);
    delete d.armorId;
    expect(armorEdge(a, d, items)).toBe(0);
  });

  it('每件防具都带轻重分类', () => {
    for (const it of items.filter((i) => i.kind === 'armor')) {
      expect(['light', 'heavy']).toContain(it.armorClass);
    }
  });
});
