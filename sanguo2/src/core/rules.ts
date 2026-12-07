/**
 * 全部数值规则集中于此，便于按目标汉化版本校正。
 * 带 [V] 的条目来自《霸王的大陆》攻略与资料（见 docs/RULES-RESEARCH.md）；
 * 带 [D] 的是本次复刻的推定值。
 */

export const RULES = {
  // 时间
  startYear: 189,
  monthsPerYear: 12,

  // 命令书 [V]
  commandBooksMin: 3,
  commandBooksMax: 13,
  citiesPerExtraBook: 3,

  // 城池上限 [V]
  maxGold: 9999,
  maxRice: 9999,
  maxLand: 999,
  maxIndustry: 999,
  maxPop: 999900,
  maxTreasure: 99,
  maxFloodCtrl: 99,
  maxOrder: 100,

  // 武将 [V]
  maxGeneralsPerCity: 10,
  maxTroopsPerGeneral: 1000,
  maxLevel: 8,
  levelExp: [0, 20, 40, 70, 100, 150, 200, 300] as const,
  loyaltyRewardThreshold: 90,
  treasureLoyaltyGain: 22, // 赏赐宝物：一次大幅提忠（原版宝物即最高级赏赐）[D]
  // 原版武器额外命中修正：剑克刀、刀克矛、矛克剑 [V]
  weaponClassBonus: 0.06,
  defectionLoyalty: 50,
  alienateLoyaltyLimit: 90,
  battleWooLoyaltyLimit: 70,

  // 经济 [V] 4 月收金、10 月收米
  goldHarvestMonth: 4,
  riceHarvestMonth: 10,
  goldPerIndustryPop: 1 / 100000,
  ricePerLandPop: 1.25 / 100000,

  // 灾害 [V] 5、6 月水灾；8、9 月旱灾
  floodMonths: [5, 6] as const,
  droughtMonths: [8, 9] as const,
  disasterBaseChance: 0.55,

  // 征兵 [V] 每 100 兵 20 金，不减少人口
  goldPer100Troops: 20,

  // 战争
  fieldDays: 30, // 30 天内攻不下则撤兵 [V]
  ricePerThousandTroopsPerDay: 4, // 1000 兵一天消耗 4 米 [V]
  fieldWidth: 13,
  fieldHeight: 9,
  maxUnitsPerSide: 10, // [V] 一方最多 10 支部队（一名武将一支）
  tacticPointsBase: 10, // [D] 战术值 ≈ 智/10，见 tacticPoints()

  // 单挑 [V]
  duelBaseHp: 40, // 体力即为血量，武将 体 30~99
  duelMaxRounds: 30,

  // 设施 [V]
  studyCostByInt: { low: 30, mid: 20, high: 10 } as const, // 智<30:30; 30~59:20; >=60:10
  studyIntCap: 80,
  healCost: 50,
  // 武将寿命 [D]：登场时按 20 岁计，寿命 46~78 年 → 终年 66~98 岁
  appearAge: 20,
  lifespanMin: 46,
  lifespanMax: 78,

  // 设施建设 [D]：需统治度达标，一次性花费金
  facilityMinOrder: 40,
  facilityCost: { shop: 300, school: 500, hospital: 400, weaponShop: 600 } as const,
  weaponUpgradeCost: [0, 800, 1500] as const, // 武库升到 1 级 / 2 级
  treasureGoldRate: 100,

  // 灾害损失 [D]
  floodLandLoss: 40,
  floodGoldLossFrac: 0.08,
  droughtLandLoss: 25,
  droughtRiceLossFrac: 0.1,
  droughtTroopLossPerGeneral: 150, // [V] 旱灾每个武将减少约 150 兵

  // 暴动 [V] 统治度 < 50 时换季可能暴动
  revoltOrderThreshold: 50,
  revoltChance: 0.3,
} as const;

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

/** 命令书数量：城池越多越多，下限 3，上限 13 [V] */
export function commandBooksFor(cityCount: number, difficulty: number): number {
  const raw = RULES.commandBooksMin + Math.floor(cityCount / RULES.citiesPerExtraBook);
  return clamp(raw - difficulty, RULES.commandBooksMin, RULES.commandBooksMax);
}

/** 等级由经验推导 [V] */
export function levelForExp(exp: number): number {
  let lv = 1;
  for (let i = 0; i < RULES.levelExp.length; i++) {
    if (exp >= RULES.levelExp[i]!) lv = i + 1;
  }
  return Math.min(RULES.maxLevel, lv);
}

/** 下一级所需经验，满级返回 null */
export function nextLevelExp(exp: number): number | null {
  for (const need of RULES.levelExp) {
    if (exp < need) return need;
  }
  return null;
}

/** 武力成长：90 以下随等级提升，武力越低每级成长越多 [V] */
export function effectiveWar(baseWar: number, level: number): number {
  if (baseWar >= 90) return baseWar;
  const perLevel = Math.max(2, Math.min(6, Math.round((90 - baseWar) / 10) + 2));
  return Math.min(90, baseWar + (level - 1) * perLevel);
}

/** 战术值：智力越高可用战术越多，智 93 以上可用爆炎 [V] */
export function tacticPoints(int: number, level: number): number {
  return Math.floor((int + level * 4) / 8);
}

/** 带兵上限由等级决定 [V] 满级 1000 */
export function troopCapacity(level: number): number {
  return clamp(300 + level * 100, 400, RULES.maxTroopsPerGeneral);
}

/** 兵种配比：等级越高骑兵/弓兵越多 [V] */
export function troopMix(level: number): { cav: number; archer: number; inf: number } {
  if (level >= 8) return { cav: 6, archer: 4, inf: 0 };
  const cav = Math.min(6, Math.floor(level * 0.8));
  const archer = Math.min(4, Math.floor(level * 0.5));
  return { cav, archer, inf: Math.max(0, 10 - cav - archer) };
}

/** 单挑武器相克命中率 [V]，单位 % */
export const WEAPON_HIT: Record<string, Record<string, number>> = {
  sword: { sword: 70, blade: 75, spear: 60 },
  blade: { sword: 55, blade: 60, spear: 70 },
  spear: { sword: 80, blade: 50, spear: 60 },
};

export const MONTH_NAMES = [
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
];
