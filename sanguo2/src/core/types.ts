export type Id<T extends string> = number & { readonly __brand: T };
export type CityId = Id<'city'>;
export type GeneralId = Id<'general'>;
export type FactionId = Id<'faction'>;

/** 部队特性：平军 / 水军 / 山军 [V] */
export type TerrainAffinity = 'plain' | 'water' | 'mountain';

/** 战场地形 */
export type FieldTerrain = 'plain' | 'forest' | 'hill' | 'water' | 'city' | 'road' | 'desert';

export type TroopBranch = 'inf' | 'archer' | 'cav';

export type Formation = 'snake' | 'crane' | 'arrow' | 'iron';

export type GeneralStatus = 'free' | 'active' | 'captured' | 'dead';

export interface GeneralLocation {
  kind: 'city';
  cityId: CityId;
}

/**
 * 武将。属性沿用原版：体（HP）/ 武 / 智 / 德 / 忠 / 经 [V]
 * 兵的归属也在武将身上（每将 0~1000），城池不单独存兵 [V]
 */
export interface General {
  id: GeneralId;
  key: string;
  hp: number; // 体力上限，战斗中会下降到 0 即阵亡
  war: number;
  int: number;
  virtue: number; // 德
  loyalty: number; // 忠
  exp: number; // 经
  terrain: TerrainAffinity;
  troops: number; // 当前兵力 0~1000
  wounded: boolean; // 伤兵/受伤，需医院或休养
  status: GeneralStatus;
  factionId?: FactionId;
  location: GeneralLocation;
  weaponId?: number;
  armorId?: number;
  /** 名马（探索所得宝物，战场移动 +move） */
  horseId?: number;
  /** 兵书（探索所得宝物，开局战术值 +tactics） */
  bookId?: number;
  usedThisMonth: boolean;
  appearYear?: number;
  appearCityKey?: string;
  traits: string[];
}

export interface CityIntel {
  turn: number;
  gold: number;
  rice: number;
  land: number;
  industry: number;
  pop: number;
  order: number;
  troops: number;
  generals: number;
}

export interface CityFacilities {
  shop: boolean; // 商店（买卖米、卖宝）
  school: boolean; // 学校（读书）
  hospital: boolean; // 医院（疗伤）
  weaponShop: boolean; // 武库
  weaponTier: number; // 武库等级 0~2，决定可购买的最强装备
}

export interface City {
  id: CityId;
  key: string;
  ownerId?: FactionId;
  governorId?: GeneralId; // 太守
  order: number; // 统治度 0~100
  gold: number; // 金 0~9999
  rice: number; // 米 0~9999
  land: number; // 土地 0~999
  industry: number; // 产业 0~999
  pop: number; // 人口
  treasure: number; // 宝 0~99
  floodCtrl: number; // 防灾 0~99
  terrain: 'plain' | 'mountain' | 'water' | 'desert' | 'pass';
  facilities: CityFacilities;
  intel: Record<number, CityIntel>;
}

export interface Treaty {
  monthsLeft: number;
}

export interface Faction {
  id: FactionId;
  key: string;
  rulerId: GeneralId;
  capitalId: CityId;
  color: number;
  personality: {
    aggression: number;
    greed: number;
    honor: number;
    caution: number;
  };
  isPlayer: boolean;
  alive: boolean;
  commandBooksLeft: number;
  alliances: Record<number, Treaty>;
}

/** 战场单位（一名武将与他的部队） */
export interface BattleUnit {
  id: number;
  generalId: GeneralId;
  factionId: FactionId;
  side: 'attacker' | 'defender';
  commander: boolean; // 主将，主将败则全军败 [V]
  troops: number;
  startTroops: number;
  hp: number;
  q: number;
  r: number;
  formation: Formation;
  /** 兵种配比（步兵/弓兵/骑兵，各 0~10），由武将等级推导 [V] */
  mix: { inf: number; archer: number; cav: number };
  tacticPoints: number;
  moved: boolean;
  acted: boolean;
  stunned: number; // 咒缚/连环剩余回合
  /** 伏兵：藏于山林，首个来袭之敌伤害锐减并被牵制 [推定] */
  ambush?: boolean;
  guard?: boolean;
  buff: { moraleUp: number; fireArrow: number; strongBow: number; fireField: number };
}

export interface FieldBattle {
  id: number;
  attackerFactionId: FactionId;
  defenderFactionId?: FactionId;
  cityId: CityId;
  fromCityId: CityId;
  day: number;
  maxDays: number;
  terrain: FieldTerrain[][];
  units: BattleUnit[];
  attackerRice: number; // 攻方携粮
  attackerArrived: boolean;
  log: string[];
  phase: 'field' | 'duel' | 'done';
  outcome?: 'attacker' | 'defender';
  duel?: DuelState;
  pendingDuelLoser?: { side: 'attacker' | 'defender'; generalId: GeneralId };
  /** AI 发起的挑战：等 store 决定是进交互单挑还是自动结算 */
  pendingDuel?: { attackerId: GeneralId; defenderId: GeneralId };
}

export type DuelMove = 'probe' | 'attack' | 'reckless' | 'tactic' | 'flee' | 'truce' | 'surrender';

export interface DuelState {
  attackerId: GeneralId;
  defenderId: GeneralId;
  attackerHp: number;
  attackerMax: number;
  defenderHp: number;
  defenderMax: number;
  round: number;
  winner?: 'attacker' | 'defender' | 'draw';
  log: string[];
  /** 单挑结果对战场的影响与后续处置 */
  surrender?: GeneralId;
  /** 主动撤退的一方（判负但不致残） */
  retreated?: 'attacker' | 'defender';
}

export type TurnPhase = 'orders' | 'battle' | 'over';

export interface TurnLogEntry {
  turn: number;
  key: string;
  params?: Record<string, string | number>;
}

export interface GameState {
  schema: number;
  seed: number;
  rngState: number;
  date: { year: number; month: number };
  scenarioId: string;
  phase: TurnPhase;
  difficulty: number; // 0/1/2
  cities: City[];
  generals: General[];
  factions: Faction[];
  battle?: FieldBattle;
  flags: Record<string, number | boolean | string>;
  log: TurnLogEntry[];
  turnSerial: number;
  /** 本月天气：每月月初由 runWeather 掷出（旧档可能缺失，按晴处理） */
  weather?: 'clear' | 'rain' | 'storm';
}
