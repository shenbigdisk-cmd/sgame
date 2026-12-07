/* Core shared types & tuning constants for the Warriors of Fate remake. */

export const VIEW_WIDTH = 384;
export const VIEW_HEIGHT = 216;
export const FIXED_DT = 1 / 60;

/** Walkable belt (depth lanes). z=far ... near */
export const Z_MIN = 146;
export const Z_MAX = 200;
/** Ground horizon used by the stage painter (y where the floor begins). */
export const HORIZON_Y = 116;

export const GRAVITY = 900;

export type Facing = 1 | -1;
export type HeroId = 'guanyu' | 'zhangfei' | 'zhaoyun' | 'huangzhong' | 'weiyan';

export type EnemyKind =
  | 'soldier'
  | 'spearman'
  | 'archer'
  | 'brute'
  | 'lidian'
  | 'xiahoudun'
  | 'xuchu'
  | 'caoren'
  | 'chunyu'
  | 'yanming'
  | 'xiahoujie'
  | 'zhangliao'
  | 'xuhuang'
  | 'lubu'
  | 'assassin'
  | 'caocao';

export type FighterState =
  | 'IDLE'
  | 'WALK'
  | 'DASH'
  | 'JUMP'
  | 'JUMP_ATTACK'
  | 'DASH_ATTACK'
  | 'ATTACK_1'
  | 'ATTACK_2'
  | 'ATTACK_3'
  | 'FINISHER'
  | 'SPECIAL'
  | 'MUSOU'
  | 'GRAB'
  | 'GRAB_HIT'
  | 'THROW'
  | 'MOUNTED_IDLE'
  | 'MOUNTED_WALK'
  | 'MOUNTED_ATTACK'
  | 'MOUNTED_CHARGE'
  | 'MOUNTED_HURT'
  | 'HURT'
  | 'DOWN'
  | 'GETUP'
  | 'DEAD'
  | 'INTRO'
  | 'VICTORY';

export interface AttackData {
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstun: number;
  hitstop: number;
  knockdown: boolean;
  startup: number;
  active: number;
  recovery: number;
  reach: number;
  height: number;
  depth: number;
  offsetY: number;
  heavy?: boolean;
  launch?: boolean;
  /** distance the attacker slides forward during startup+active */
  lunge?: number;
  sound?: 'swing' | 'thud' | 'slash' | 'heavy' | 'none';
  /** optional extra tag used by VFX/UI */
  headshot?: boolean;
}

export interface Box3D {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface HeroConfig {
  id: HeroId;
  name: string;
  cn: string;
  title: string;
  /** base stats tuned after the arcade original */
  hp: number;
  walkSpeed: number;
  damage: number;
  reach: number;
  jumps: number;
  weaponReachOnHorse: number;
  specialName: string;
  specialCn: string;
  musouName: string;
  colorA: number;
  colorB: number;
}

export const HEROES: HeroConfig[] = [
  {
    id: 'guanyu',
    name: 'GUAN YU',
    cn: '关羽',
    title: 'GOD OF WAR',
    hp: 210,
    walkSpeed: 92,
    damage: 1.06,
    reach: 1.0,
    jumps: 1,
    weaponReachOnHorse: 1.25,
    specialName: 'DBL. EDGE DASH',
    specialCn: '青龍偃月',
    musouName: 'DRAGON TEMPEST',
    colorA: 0x2f7d4f,
    colorB: 0xf2c544,
  },
  {
    id: 'zhangfei',
    name: 'ZHANG FEI',
    cn: '张飞',
    title: 'FIERCE TIGER',
    hp: 244,
    walkSpeed: 84,
    damage: 1.22,
    reach: 0.88,
    jumps: 1,
    weaponReachOnHorse: 1.1,
    specialName: 'SPIN PILEDRIVER',
    specialCn: '燕人咆哮',
    musouName: 'EARTHSHAKER',
    colorA: 0x4a4f5e,
    colorB: 0xd4a017,
  },
  {
    id: 'zhaoyun',
    name: 'ZHAO YUN',
    cn: '赵云',
    title: 'SILVER DRAGON',
    hp: 192,
    walkSpeed: 112,
    damage: 0.94,
    reach: 1.12,
    jumps: 2,
    weaponReachOnHorse: 1.2,
    specialName: 'RISING DRAGON',
    specialCn: '常山趙子龍',
    musouName: 'SEVEN STAR FLURRY',
    colorA: 0xdfe7f2,
    colorB: 0x2c5f9e,
  },
  {
    id: 'huangzhong',
    name: 'HUANG ZHONG',
    cn: '黄忠',
    title: 'VETERAN ARCHER',
    hp: 172,
    walkSpeed: 100,
    damage: 0.86,
    reach: 1.16,
    jumps: 1,
    weaponReachOnHorse: 1.0,
    specialName: 'TRIPLE VOLLEY',
    specialCn: '百步穿楊',
    musouName: 'ARROW STORM',
    colorA: 0xc9a227,
    colorB: 0xbf4a2a,
  },
  {
    id: 'weiyan',
    name: 'WEI YAN',
    cn: '魏延',
    title: 'WILD MAVERICK',
    hp: 200,
    walkSpeed: 104,
    damage: 1.0,
    reach: 1.02,
    jumps: 1,
    weaponReachOnHorse: 1.15,
    specialName: 'FLASH KICK',
    specialCn: '倒掛金鉤',
    musouName: 'CRIMSON WHIRL',
    colorA: 0x8f2f28,
    colorB: 0xf2c544,
  },
];

export const heroConfig = (id: HeroId): HeroConfig => HEROES.find((h) => h.id === id)!;

export interface BossDef {
  kind: EnemyKind;
  name: string;
  cn: string;
  hp: number;
  weapon: 'halberd' | 'guandao' | 'hammer' | 'sword' | 'twinblade' | 'whipsword';
  /** extra grunts around the boss */
  guards: number;
}
