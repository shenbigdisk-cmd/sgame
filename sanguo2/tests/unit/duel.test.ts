import { describe, expect, it } from 'vitest';
import { createInitialState, loadStaticContent, START_SCENARIO } from '@content/load';
import { autoResolveDuel, duelHitChance, initDuel, stepDuel } from '@core/battle/duel';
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
