import { localeSignal } from '@client/store';

export function zh(): boolean {
  return localeSignal.value === 'zh-Hans';
}

/** 把引擎的英文原因翻成中文，便于玩家理解 */
const REASONS: Record<string, string> = {
  'Turn is not in orders phase': '当前不能下达指令',
  'Invalid city': '城池无效',
  'City has no owner': '该城无人占领',
  'Faction not alive': '势力已覆灭',
  'Not your faction': '不是你的势力',
  'General is not serving': '该武将未出仕',
  'General does not belong to city owner': '该武将不属于本城势力',
  'General is not in this city': '武将不在本城',
  'General already acted this month': '该武将本月已行动',
  'No command books left': '命令书已用完',
  'Already at maximum': '已达上限',
  'Flood control already maxed': '防灾已满',
  'Invalid amount': '数量无效',
  'Max 100 gold / 100 rice': '赏赐上限 100金/100米',
  'Insufficient gold or rice': '金或米不足',
  'Order already maxed': '统治度已满',
  'Same city': '同一座城',
  'Invalid destination': '目标城池无效',
  'Cities are not connected by road': '两城之间没有道路',
  'Can only move to your own or empty city': '只能移往己方或空城',
  'Destination city is full': '目标城武将已满（上限10）',
  'Must leave at least 1 general in city': '城中至少须留一名武将',
  'Insufficient gold': '金不足',
  'Invalid target': '目标无效',
  'Loyalty already 90+': '忠诚已达90，无需赏赐',
  'Cannot reward the ruler': '不能赏赐君主',
  'Can only transport to your own city': '只能运往己方城池',
  'Insufficient resources': '资源不足',
  'Insufficient treasure': '宝物不足',
  'Item not sold here': '本城武库没有这种装备',
  'Invalid destination city': '目标城池无效',
  'Amount must be a positive integer': '请输入正整数',
  'Troops already at capacity': '兵力已满',
  'Exceeds troop capacity': '超过带兵上限',
  'Scout your own city is pointless': '不必侦察己方城池',
  'Invalid governor': '太守人选无效',
  'Invalid faction': '势力无效',
  'Invalid target city': '目标城池无效',
  'Loyalty 90+ cannot be alienated': '忠诚90以上无法离间',
  'Target loyalty must be below 50': '目标忠诚须低于50',
  'Cannot woo the ruler': '无法劝降君主',
  'No school in this city': '此城没有学校',
  'Intelligence is 80 or above': '智力已达80，不能再学',
  'No hospital in this city': '此城没有医院',
  'Target is not wounded': '该武将没有受伤',
  'No weapon shop in this city': '此城没有武库',
  'No shop in this city': '此城没有商店',
  'Target is not a captive in this city': '该武将不是本城俘虏',
  'Cannot march to same city': '不能出征本城',
  'Destination already yours': '目标已属我方',
  'Cannot attack an ally': '不能攻击同盟',
  'Duplicate commander': '武将重复',
  'Select at least 1 general': '请选择出征武将',
  'Max 10 generals per battle': '一场战斗最多10名武将',
  'Granary full': '粮仓已满',
  'Invalid item': '装备无效',
  'General has no troops': '该武将没有兵',
  'Insufficient rice': '米不足',
  'Invalid general': '武将无效',
};

export function reasonText(reason: string): string {
  if (!zh()) return reason;
  return REASONS[reason] ?? reason;
}
