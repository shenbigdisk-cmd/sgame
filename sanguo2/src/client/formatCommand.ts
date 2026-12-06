/** Translate engine-facing explanations at the presentation boundary. */
const phrases: Array<[RegExp, string]> = [
  [/find officer\/gold/g, '发现武将或金钱'], [/find gold/g, '发现金钱'],
  [/General Loyalty/g, '武将忠诚'], [/Enemy troops/g, '敌军兵力'],
  [/gold\/troop/g, '金／兵'], [/gold gift/g, '金赏赐'], [/food\/mo/g, '粮／月'],
  [/Transfer/g, '调动'], [/Attack/g, '进攻'], [/win/g, '胜率'], [/chance/g, '成功率'],
  [/Troops/g, '兵力'], [/troops/g, '兵力'], [/Gold/g, '金'], [/Food/g, '粮'],
  [/Loyalty/g, '忠诚'], [/Training/g, '训练'], [/Morale/g, '士气'],
  [/Current/g, '当前'], [/Cost/g, '花费'], [/gold/g, '金'], [/Upkeep/g, '消耗'],
  [/days/g, '日'],
  [/\bINT\b/g, '智'], [/\bCHA\b/g, '德'], [/\bPOL\b/g, '政'], [/\bLEA\b/g, '统'],
  [/\broad\b/g, '道路'], [/\bmountain\b/g, '山路'], [/\briver\b/g, '水路'], [/\bpass\b/g, '关隘'],
];
const reasons: Record<string, string> = {
  'Turn is not in orders phase': '当前不能下达指令',
  'General is not employed': '该武将未出仕',
  'General is not in this city': '武将不在本城',
  'General does not belong to city owner': '该武将不属于本城势力',
  'General already has a task this month': '该武将本月已执行任务',
  'City order cap reached for this month': '本城本月指令已用完',
  'Insufficient gold': '金不足或数量无效',
  'Insufficient food': '粮不足',
  'Amount must be a positive integer': '请输入正整数',
  'Exceeds max conscriptable population': '超过可征兵人口',
  'No troops to train': '没有可训练的兵力',
  'Target unavailable': '该对象无法招揽',
  'Target already in your faction': '该武将已属于本势力',
  'Insufficient gold for gift': '礼金不足或数量无效',
  'Must leave at least 1 general in city': '城中至少须留一名武将',
  'Must march with at least 1 troop': '出征兵力不能为零',
  'Insufficient food supplies': '随军粮草不足或数量无效',
  'Cities are not connected by road': '两城之间没有道路',
  'Cannot end turn right now': '当前不能结束回合',
};

export function formatCommandText(text: string, chinese: boolean): string {
  if (!chinese) return text;
  if (reasons[text]) return reasons[text];
  let result = text.replace(/\((\d+)d\)/g, '（$1日）');
  for (const [pattern, replacement] of phrases) result = result.replace(pattern, replacement);
  return result;
}
