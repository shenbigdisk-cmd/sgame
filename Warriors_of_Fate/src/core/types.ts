export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 360;
export const FIXED_DT = 1 / 60;

export const Z_MIN = 195;
export const Z_MAX = 335;
export const GRAVITY = 980; // px/s^2

export type Facing = 1 | -1;

export type HeroId = 'guanyu' | 'zhaoyun' | 'zhangfei' | 'huangzhong' | 'weiyan';

export type EnemyArchetype = 'grunt' | 'archer' | 'heavy' | 'boss';

export type GameScreenState = 'TITLE' | 'SELECT' | 'PLAYING' | 'BONUS' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export interface Box3D {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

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
  | 'ATTACK_FINISHER'
  | 'DODGE'
  | 'SPECIAL'
  | 'MUSOU'
  | 'GRAB_HOLD'
  | 'GRAB_PUMMEL'
  | 'THROW'
  | 'MOUNTED_IDLE'
  | 'MOUNTED_MOVE'
  | 'MOUNTED_ATTACK'
  | 'MOUNTED_CHARGE'
  | 'HURT'
  | 'KNOCKDOWN'
  | 'GETUP'
  | 'DEAD';

export interface AttackFrameData {
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstunFrames: number;
  hitstopFrames: number;
  knockdown: boolean;
  startupFrames: number;
  activeFrames: number;
  recoveryFrames: number;
  hitboxOffsetX: number;
  hitboxWidth: number;
  hitboxHeight: number;
  hitboxDepth: number;
  hitboxOffsetY?: number;
  isHeavy?: boolean;
  isFinisher?: boolean;
}

export interface HeroConfig {
  id: HeroId;
  name: string;
  title: string;
  cnName: string;
  colorPrimary: number;
  colorSecondary: number;
  colorAccent: number;
  weaponType: 'fist_blade' | 'spear_sword' | 'club_fists' | 'bow' | 'saber';
  maxHp: number;
  walkSpeed: number;
  dashSpeed: number;
  jumpForce: number;
  damageMultiplier: number;
  reachBonus: number;
  specialName: string;
  musouName: string;
  description: string;
}

export const HERO_CONFIGS: Record<HeroId, HeroConfig> = {
  guanyu: {
    id: 'guanyu',
    name: 'Guan Yu',
    title: 'God of War',
    cnName: '关羽',
    colorPrimary: 0x1e824c,
    colorSecondary: 0xd4af37,
    colorAccent: 0xc0392b,
    weaponType: 'fist_blade',
    maxHp: 140,
    walkSpeed: 138,
    dashSpeed: 245,
    jumpForce: 375,
    damageMultiplier: 1.08,
    reachBonus: 4,
    specialName: 'Flying Dragon Elbow',
    musouName: 'Green Dragon Tempest',
    description: 'Balanced powerhouse. Strong combos & lunging elbow special.',
  },
  zhaoyun: {
    id: 'zhaoyun',
    name: 'Zhao Yun',
    title: 'Silver Dragon',
    cnName: '赵云',
    colorPrimary: 0xdbe9f4,
    colorSecondary: 0x2e86de,
    colorAccent: 0xf1c40f,
    weaponType: 'spear_sword',
    maxHp: 120,
    walkSpeed: 162,
    dashSpeed: 280,
    jumpForce: 395,
    damageMultiplier: 0.96,
    reachBonus: 14,
    specialName: 'Rising Dragon Slash',
    musouName: 'Seven-Star Flurry',
    description: 'Fast agile swordsman. Long reach & rising anti-air slash.',
  },
  zhangfei: {
    id: 'zhangfei',
    name: 'Zhang Fei',
    title: 'Fierce Tiger',
    cnName: '張飛',
    colorPrimary: 0xd4ac0d,
    colorSecondary: 0xc0392b,
    colorAccent: 0xe74c3c,
    weaponType: 'club_fists',
    maxHp: 165,
    walkSpeed: 122,
    dashSpeed: 220,
    jumpForce: 355,
    damageMultiplier: 1.24,
    reachBonus: 0,
    specialName: 'Whirlwind Smash',
    musouName: 'Earthshaker Roar',
    description: 'Heavy grappler. Massive knockback & devastating piledriver throws.',
  },
  huangzhong: {
    id: 'huangzhong',
    name: 'Huang Zhong',
    title: 'Veteran Sharpshooter',
    cnName: '黄忠',
    colorPrimary: 0xf1c40f,
    colorSecondary: 0xecf0f1,
    colorAccent: 0xe74c3c,
    weaponType: 'bow',
    maxHp: 110,
    walkSpeed: 146,
    dashSpeed: 250,
    jumpForce: 375,
    damageMultiplier: 0.95,
    reachBonus: 0,
    specialName: 'Triple Arrow Volley',
    musouName: 'Arrow Rain Storm',
    description: 'Ranged archer. Fires arrows across the lane & triple-shot special.',
  },
  weiyan: {
    id: 'weiyan',
    name: 'Wei Yan',
    title: 'Fierce Maverick',
    cnName: '魏延',
    colorPrimary: 0x27ae60,
    colorSecondary: 0xf1c40f,
    colorAccent: 0x1e8449,
    weaponType: 'saber',
    maxHp: 125,
    walkSpeed: 158,
    dashSpeed: 270,
    jumpForce: 405,
    damageMultiplier: 1.02,
    reachBonus: 8,
    specialName: 'Inverted Flash Kick',
    musouName: 'Crimson Whirlwind',
    description: 'Combo specialist. High-flying Flash Kick & rapid saber strikes.',
  },
};
