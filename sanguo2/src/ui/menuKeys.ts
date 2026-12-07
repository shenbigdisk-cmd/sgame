/**
 * FC 式键盘导航：指令菜单里 ↑↓ 移动光标、Enter 确认、Esc 回退一级。
 * 逻辑放在纯函数里（`nextIndex` / `stepStage`），DOM 绑定只负责转事件。
 */

/** 环形移动光标：dir=+1 下移，-1 上移；长度为 0 时返回 0 */
export function nextIndex(current: number, len: number, dir: 1 | -1): number {
  if (len <= 0) return 0;
  return (current + dir + len) % len;
}

export type CmdStage = 'officer' | 'order';

/** Esc 的回退规则：指令页 → 武将页；武将页已在最上则原地 */
export function stepStage(stage: CmdStage): CmdStage {
  return stage === 'order' ? 'officer' : 'officer';
}

/** Enter 的行为：武将页确认进入指令页，指令页确认即下单 */
export function enterBehaviour(stage: CmdStage): 'to-orders' | 'submit' {
  return stage === 'officer' ? 'to-orders' : 'submit';
}
