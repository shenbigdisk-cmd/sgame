import { describe, expect, it } from 'vitest';
import { createInitialState, START_SCENARIO } from '@content/load';
import { TRAIT_EFFECTS, traitEffect } from '@core/traits';

describe('武将特性', () => {
  it('没有特性时全部为中性值', () => {
    const e = traitEffect(undefined);
    expect(e).toEqual({ atk: 1, guard: 1, move: 0, tactic: 0, duel: 1, charm: 0 });
  });

  it('吕布的飞将同时提升攻击与单挑伤害', () => {
    const s = createInitialState(START_SCENARIO, 6001);
    const lvbu = s.generals.find((g) => g.key === 'lvbu')!;
    const e = traitEffect(lvbu);
    expect(e.atk).toBeGreaterThan(1);
    expect(e.duel).toBeGreaterThan(1);
    expect(e.move).toBeGreaterThan(0);
  });

  it('智力型称号增加开局战术值', () => {
    const s = createInitialState(START_SCENARIO, 6002);
    const zhuge =
      s.generals.find((g) => g.key === 'zhugeliang') ??
      s.generals.find((g) => g.traits.includes('卧龙'));
    expect(zhuge).toBeDefined();
    expect(traitEffect(zhuge).tactic).toBeGreaterThan(0);
  });

  it('每个特性都有可用数值，且不会离谱', () => {
    for (const [name, e] of Object.entries(TRAIT_EFFECTS)) {
      expect(name.length).toBeGreaterThan(0);
      if (e.atk) expect(e.atk).toBeLessThanOrEqual(1.2);
      if (e.guard) expect(e.guard).toBeGreaterThanOrEqual(0.85);
      if (e.move) expect(e.move).toBeLessThanOrEqual(2);
    }
  });
});
