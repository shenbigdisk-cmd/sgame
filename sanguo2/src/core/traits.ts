import type { General } from './types';

/**
 * 武将特性 [推定]：原版没有独立的技能系统，这里把 76 名武将的
 * 「称号」整理成少量可计算的加成，让特色武将在战场/单挑里真有区别。
 * 数值刻意克制，避免特性压过武智德基本盘。
 */
export interface TraitEffect {
  /** 战场攻击倍率 */
  atk?: number;
  /** 战场受到的伤害倍率（<1 更耐打） */
  guard?: number;
  /** 战场机动力 +N */
  move?: number;
  /** 开局战术值 +N */
  tactic?: number;
  /** 单挑伤害倍率 */
  duel?: number;
  /** 招降/笼络成功率 +N（百分点除以 100） */
  charm?: number;
}

export const TRAIT_EFFECTS: Record<string, TraitEffect> = {
  神将: { atk: 1.12, duel: 1.1 },
  飞将: { atk: 1.08, move: 1, duel: 1.06 },
  猛将: { atk: 1.08, duel: 1.08 },
  虎痴: { atk: 1.06, guard: 0.94 },
  古之恶来: { atk: 1.1, guard: 0.92 },
  骁将: { atk: 1.05 },
  锦马超: { atk: 1.08, duel: 1.08 },
  锦帆: { atk: 1.04, move: 1 },
  小霸王: { atk: 1.07 },
  江东之虎: { atk: 1.05, guard: 0.96 },
  威震: { atk: 1.04 },
  河北名将: { atk: 1.05 },
  先登: { atk: 1.06 },
  长驱: { move: 1 },
  疾行: { move: 2 },
  白马: { move: 1, atk: 1.04 },
  白马义从: { move: 1, atk: 1.05 },
  守城: { guard: 0.88 },
  猿臂: { duel: 1.08 },
  暴虐: { atk: 1.06, charm: -0.05 },
  仁德: { charm: 0.08, guard: 0.97 },
  卧龙: { tactic: 3, atk: 1.03 },
  凤雏: { tactic: 3 },
  鬼才: { tactic: 2 },
  王佐: { tactic: 2, charm: 0.04 },
  毒士: { tactic: 2 },
  鹰视: { tactic: 1, duel: 1.03 },
  美周郎: { tactic: 2, atk: 1.03 },
  白衣渡江: { tactic: 1, charm: 0.05 },
  名门: { charm: 0.05 },
  老当益壮: { guard: 0.96, duel: 1.04 },
  常山赵子龙: { atk: 1.07, guard: 0.95, duel: 1.06 },
  枭雄: { atk: 1.03, charm: 0.03 },
};

/** 合并该武将所有特性，缺省为中性值 */
export function traitEffect(g: General | undefined): Required<TraitEffect> {
  const out: Required<TraitEffect> = { atk: 1, guard: 1, move: 0, tactic: 0, duel: 1, charm: 0 };
  if (!g) return out;
  for (const t of g.traits ?? []) {
    const e = TRAIT_EFFECTS[t];
    if (!e) continue;
    if (e.atk) out.atk *= e.atk;
    if (e.guard) out.guard *= e.guard;
    if (e.move) out.move += e.move;
    if (e.tactic) out.tactic += e.tactic;
    if (e.duel) out.duel *= e.duel;
    if (e.charm) out.charm += e.charm;
  }
  return out;
}
