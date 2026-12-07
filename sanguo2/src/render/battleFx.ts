/**
 * 战场打击飘字（第十九批）。
 *
 * 原版每次交手都会在受击格上冒出「-123」的白色数字，玩家不看战报也知道伤害多少。
 * 这里把「状态量」和「显示文本」分开：store 里只放数字，文本由这个纯函数生成，方便单测。
 */

export type FxKind = 'hit' | 'strat' | 'miss' | 'heal';

/** 飘字文本：伤害带负号，治疗带正号，未命中/纯控制不带数字 */
export function damageText(kind: FxKind, amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const n = Math.round(amount);
  if (n <= 0) return '';
  return kind === 'heal' ? `+${n}` : `-${n}`;
}

/** 飘字的配色类名（与 CSS 里的 .fx-num-* 对应） */
export function damageClass(kind: FxKind): string {
  switch (kind) {
    case 'heal':
      return 'fx-num-heal';
    case 'strat':
      return 'fx-num-strat';
    case 'miss':
      return 'fx-num-miss';
    case 'hit':
    default:
      return 'fx-num-hit';
  }
}
