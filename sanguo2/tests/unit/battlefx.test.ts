import { describe, expect, it } from 'vitest';
import { damageClass, damageText } from '@render/battleFx';

describe('战场打击飘字', () => {
  it('伤害带负号、治疗带正号、取整', () => {
    expect(damageText('hit', 123)).toBe('-123');
    expect(damageText('hit', 122.6)).toBe('-123');
    expect(damageText('strat', 300)).toBe('-300');
    expect(damageText('heal', 40)).toBe('+40');
  });

  it('零伤害 / 非数值不显示数字（未命中、纯控制）', () => {
    expect(damageText('miss', 0)).toBe('');
    expect(damageText('strat', -5)).toBe('');
    expect(damageText('hit', Number.NaN)).toBe('');
    expect(damageText('hit', 0.2)).toBe('');
  });

  it('配色类名按类型区分', () => {
    expect(damageClass('hit')).toBe('fx-num-hit');
    expect(damageClass('strat')).toBe('fx-num-strat');
    expect(damageClass('heal')).toBe('fx-num-heal');
    expect(damageClass('miss')).toBe('fx-num-miss');
  });
});
