import { AttackData, HeroId } from '../core/types';

export interface HeroMoves {
  attack1: AttackData;
  attack2: AttackData;
  attack3: AttackData;
  finisher: AttackData;
  dash: AttackData;
  jumpAttack: AttackData;
  special: AttackData;
  musou: AttackData;
  grabHit: AttackData;
  mountedAttack: AttackData;
  mountedCharge: AttackData;
}

const base = (o: Partial<AttackData>): AttackData => ({
  damage: 6,
  knockbackX: 40,
  knockbackY: 0,
  hitstun: 12,
  hitstop: 3,
  knockdown: false,
  startup: 5,
  active: 5,
  recovery: 8,
  reach: 34,
  height: 44,
  depth: 30,
  offsetY: 0,
  lunge: 0,
  heavy: false,
  launch: false,
  ...o,
});

/**
 * Per-hero frame data. Reach / damage / knockback are hand-tuned so each of the
 * five generals has its own rhythm: Guan Yu heavy and balanced, Zhang Fei slow
 * and devastating, Zhao Yun fast with extra reach, Huang Zhong a zoner, and
 * Wei Yan the flashy combo specialist.
 */
export const HERO_MOVES: Record<HeroId, HeroMoves> = {
  guanyu: {
    attack1: base({ damage: 9, startup: 5, active: 5, recovery: 9, reach: 46, height: 48, hitstop: 4, lunge: 30 }),
    attack2: base({ damage: 11, startup: 6, active: 5, recovery: 10, reach: 48, height: 52, hitstop: 4, lunge: 26 }),
    attack3: base({ damage: 13, startup: 6, active: 6, recovery: 11, reach: 50, height: 54, hitstop: 5, lunge: 26, heavy: true }),
    finisher: base({
      damage: 18,
      startup: 8,
      active: 7,
      recovery: 16,
      reach: 52,
      height: 56,
      hitstop: 7,
      knockbackX: 190,
      knockbackY: 210,
      knockdown: true,
      heavy: true,
      launch: true,
      lunge: 34,
    }),
    dash: base({ damage: 15, startup: 3, active: 8, recovery: 12, reach: 52, knockbackX: 160, knockbackY: 150, knockdown: true, heavy: true }),
    jumpAttack: base({ damage: 13, startup: 2, active: 10, recovery: 6, reach: 42, height: 56, knockbackX: 120, knockbackY: 130, knockdown: true, heavy: true }),
    special: base({ damage: 15, startup: 4, active: 18, recovery: 12, reach: 56, height: 56, knockbackX: 170, knockbackY: 180, knockdown: true, heavy: true, hitstop: 5 }),
    musou: base({ damage: 14, startup: 4, active: 10, recovery: 14, reach: 62, height: 60, knockbackX: 200, knockbackY: 220, knockdown: true, heavy: true, hitstop: 4 }),
    grabHit: base({ damage: 10, startup: 2, active: 6, recovery: 8, reach: 26, height: 46, hitstop: 4 }),
    mountedAttack: base({ damage: 18, startup: 3, active: 8, recovery: 9, reach: 62, height: 56, knockbackX: 170, knockbackY: 160, knockdown: true, heavy: true }),
    mountedCharge: base({ damage: 14, startup: 2, active: 20, recovery: 6, reach: 54, height: 52, knockbackX: 200, knockbackY: 180, knockdown: true, heavy: true, hitstop: 3 }),
  },
  zhangfei: {
    attack1: base({ damage: 12, startup: 7, active: 5, recovery: 11, reach: 38, height: 50, hitstop: 5, lunge: 22 }),
    attack2: base({ damage: 14, startup: 8, active: 5, recovery: 12, reach: 40, height: 52, hitstop: 5, lunge: 20 }),
    attack3: base({ damage: 17, startup: 9, active: 6, recovery: 14, reach: 42, height: 54, hitstop: 6, heavy: true, lunge: 22 }),
    finisher: base({
      damage: 26,
      startup: 11,
      active: 7,
      recovery: 20,
      reach: 44,
      height: 58,
      hitstop: 9,
      knockbackX: 230,
      knockbackY: 240,
      knockdown: true,
      heavy: true,
      launch: true,
      lunge: 30,
    }),
    dash: base({ damage: 20, startup: 4, active: 8, recovery: 14, reach: 44, knockbackX: 200, knockbackY: 170, knockdown: true, heavy: true }),
    jumpAttack: base({ damage: 18, startup: 2, active: 10, recovery: 8, reach: 38, height: 58, knockbackX: 150, knockbackY: 160, knockdown: true, heavy: true }),
    special: base({ damage: 22, startup: 6, active: 16, recovery: 16, reach: 52, height: 60, knockbackX: 210, knockbackY: 200, knockdown: true, heavy: true, hitstop: 6 }),
    musou: base({ damage: 20, startup: 5, active: 10, recovery: 16, reach: 56, height: 62, knockbackX: 240, knockbackY: 240, knockdown: true, heavy: true, hitstop: 5 }),
    grabHit: base({ damage: 14, startup: 3, active: 6, recovery: 9, reach: 24, height: 48, hitstop: 5 }),
    mountedAttack: base({ damage: 22, startup: 4, active: 8, recovery: 10, reach: 56, height: 58, knockbackX: 190, knockbackY: 180, knockdown: true, heavy: true }),
    mountedCharge: base({ damage: 18, startup: 2, active: 20, recovery: 8, reach: 50, height: 54, knockbackX: 220, knockbackY: 190, knockdown: true, heavy: true, hitstop: 3 }),
  },
  zhaoyun: {
    attack1: base({ damage: 7, startup: 3, active: 4, recovery: 6, reach: 50, height: 48, hitstun: 14, lunge: 34 }),
    attack2: base({ damage: 8, startup: 3, active: 4, recovery: 7, reach: 52, height: 50, hitstun: 14, lunge: 30 }),
    attack3: base({ damage: 10, startup: 4, active: 5, recovery: 8, reach: 54, height: 52, hitstun: 15, lunge: 30 }),
    finisher: base({
      damage: 15,
      startup: 5,
      active: 7,
      recovery: 12,
      reach: 56,
      height: 56,
      hitstop: 6,
      knockbackX: 180,
      knockbackY: 200,
      knockdown: true,
      heavy: true,
      launch: true,
      lunge: 38,
    }),
    dash: base({ damage: 12, startup: 2, active: 9, recovery: 10, reach: 56, knockbackX: 150, knockbackY: 150, knockdown: true, heavy: true }),
    jumpAttack: base({ damage: 10, startup: 2, active: 10, recovery: 6, reach: 46, height: 56, knockbackX: 120, knockbackY: 140, knockdown: true }),
    special: base({ damage: 12, startup: 3, active: 16, recovery: 10, reach: 54, height: 64, knockbackX: 160, knockbackY: 210, knockdown: true, heavy: true, hitstop: 5 }),
    musou: base({ damage: 11, startup: 3, active: 10, recovery: 12, reach: 60, height: 58, knockbackX: 190, knockbackY: 200, knockdown: true, heavy: true, hitstop: 4 }),
    grabHit: base({ damage: 8, startup: 2, active: 6, recovery: 7, reach: 26, height: 46 }),
    mountedAttack: base({ damage: 15, startup: 2, active: 8, recovery: 8, reach: 66, height: 56, knockbackX: 160, knockbackY: 150, knockdown: true, heavy: true }),
    mountedCharge: base({ damage: 12, startup: 2, active: 20, recovery: 5, reach: 58, height: 52, knockbackX: 190, knockbackY: 170, knockdown: true, heavy: true, hitstop: 3 }),
  },
  huangzhong: {
    attack1: base({ damage: 8, startup: 4, active: 4, recovery: 9, reach: 44, height: 48, lunge: 22 }),
    attack2: base({ damage: 9, startup: 5, active: 4, recovery: 10, reach: 46, height: 50, lunge: 20 }),
    attack3: base({ damage: 11, startup: 5, active: 5, recovery: 11, reach: 48, height: 52, lunge: 20 }),
    finisher: base({
      damage: 16,
      startup: 6,
      active: 6,
      recovery: 14,
      reach: 50,
      height: 54,
      hitstop: 6,
      knockbackX: 200,
      knockbackY: 190,
      knockdown: true,
      heavy: true,
      launch: true,
      lunge: 26,
    }),
    dash: base({ damage: 13, startup: 3, active: 8, recovery: 12, reach: 48, knockbackX: 150, knockbackY: 140, knockdown: true, heavy: true }),
    jumpAttack: base({ damage: 11, startup: 2, active: 10, recovery: 6, reach: 42, height: 56, knockbackX: 110, knockbackY: 130, knockdown: true }),
    special: base({ damage: 10, startup: 4, active: 14, recovery: 14, reach: 46, height: 50, knockbackX: 130, knockbackY: 120, knockdown: true }),
    musou: base({ damage: 12, startup: 4, active: 10, recovery: 14, reach: 52, height: 54, knockbackX: 180, knockbackY: 170, knockdown: true, heavy: true, hitstop: 4 }),
    grabHit: base({ damage: 8, startup: 2, active: 6, recovery: 8, reach: 24, height: 46 }),
    mountedAttack: base({ damage: 14, startup: 3, active: 8, recovery: 9, reach: 58, height: 54, knockbackX: 150, knockbackY: 140, knockdown: true, heavy: true }),
    mountedCharge: base({ damage: 11, startup: 2, active: 20, recovery: 6, reach: 52, height: 50, knockbackX: 180, knockbackY: 160, knockdown: true, heavy: true, hitstop: 3 }),
  },
  weiyan: {
    attack1: base({ damage: 8, startup: 4, active: 4, recovery: 7, reach: 44, height: 48, lunge: 30 }),
    attack2: base({ damage: 9, startup: 4, active: 4, recovery: 8, reach: 46, height: 50, lunge: 28 }),
    attack3: base({ damage: 11, startup: 5, active: 5, recovery: 9, reach: 48, height: 52, lunge: 28 }),
    finisher: base({
      damage: 16,
      startup: 6,
      active: 7,
      recovery: 13,
      reach: 50,
      height: 56,
      hitstop: 6,
      knockbackX: 190,
      knockbackY: 210,
      knockdown: true,
      heavy: true,
      launch: true,
      lunge: 32,
    }),
    dash: base({ damage: 13, startup: 2, active: 9, recovery: 11, reach: 50, knockbackX: 160, knockbackY: 160, knockdown: true, heavy: true }),
    jumpAttack: base({ damage: 12, startup: 2, active: 10, recovery: 6, reach: 44, height: 58, knockbackX: 130, knockbackY: 150, knockdown: true }),
    special: base({ damage: 16, startup: 3, active: 18, recovery: 12, reach: 50, height: 68, knockbackX: 170, knockbackY: 220, knockdown: true, heavy: true, hitstop: 5 }),
    musou: base({ damage: 13, startup: 3, active: 10, recovery: 13, reach: 58, height: 60, knockbackX: 200, knockbackY: 210, knockdown: true, heavy: true, hitstop: 4 }),
    grabHit: base({ damage: 9, startup: 2, active: 6, recovery: 8, reach: 26, height: 46 }),
    mountedAttack: base({ damage: 16, startup: 3, active: 8, recovery: 9, reach: 60, height: 56, knockbackX: 170, knockbackY: 160, knockdown: true, heavy: true }),
    mountedCharge: base({ damage: 13, startup: 2, active: 20, recovery: 6, reach: 54, height: 52, knockbackX: 200, knockbackY: 180, knockdown: true, heavy: true, hitstop: 3 }),
  },
};

export interface EnemyMove {
  data: AttackData;
  anim: 'attack1' | 'attack2' | 'special';
  /** idle frames before the swing (telegraph) */
  telegraph: number;
}

const e = (o: Partial<AttackData>): AttackData => base(o);

export const ENEMY_MOVES: Record<string, EnemyMove[]> = {
  soldier: [
    { data: e({ damage: 7, startup: 12, active: 4, recovery: 16, reach: 34, height: 44, knockbackX: 60, hitstun: 14, sound: 'swing' }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 9, startup: 14, active: 5, recovery: 18, reach: 36, height: 46, knockbackX: 90, hitstun: 16 }), anim: 'attack2', telegraph: 16 },
  ],
  spearman: [
    { data: e({ damage: 9, startup: 14, active: 5, recovery: 18, reach: 52, height: 46, knockbackX: 80, hitstun: 16 }), anim: 'attack2', telegraph: 16 },
    { data: e({ damage: 11, startup: 16, active: 6, recovery: 20, reach: 56, height: 48, knockbackX: 110, hitstun: 18, knockdown: false }), anim: 'attack1', telegraph: 18 },
  ],
  archer: [
    { data: e({ damage: 8, startup: 20, active: 4, recovery: 22, reach: 30, height: 44, knockbackX: 50, hitstun: 12 }), anim: 'attack1', telegraph: 22 },
  ],
  brute: [
    { data: e({ damage: 13, startup: 20, active: 6, recovery: 24, reach: 42, height: 54, knockbackX: 140, knockbackY: 120, knockdown: true, heavy: true }), anim: 'attack2', telegraph: 22 },
    { data: e({ damage: 16, startup: 26, active: 6, recovery: 28, reach: 44, height: 42, knockbackX: 180, knockbackY: 170, knockdown: true, heavy: true }), anim: 'attack1', telegraph: 28 },
  ],
  assassin: [
    { data: e({ damage: 7, startup: 8, active: 4, recovery: 12, reach: 36, height: 44, knockbackX: 60, hitstun: 12 }), anim: 'attack1', telegraph: 9 },
    { data: e({ damage: 9, startup: 10, active: 5, recovery: 14, reach: 38, height: 46, knockbackX: 80, hitstun: 14 }), anim: 'attack2', telegraph: 11 },
  ],
  lidian: [
    { data: e({ damage: 12, startup: 14, active: 5, recovery: 16, reach: 62, height: 52, knockbackX: 120, hitstun: 18, heavy: true }), anim: 'attack1', telegraph: 16 },
    { data: e({ damage: 16, startup: 20, active: 8, recovery: 22, reach: 74, height: 54, knockbackX: 190, knockbackY: 160, knockdown: true, heavy: true }), anim: 'special', telegraph: 16 },
  ],
  xiahoudun: [
    { data: e({ damage: 14, startup: 12, active: 6, recovery: 16, reach: 66, height: 54, knockbackX: 130, hitstun: 18, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 20, startup: 22, active: 8, recovery: 24, reach: 70, height: 60, knockbackX: 210, knockbackY: 190, knockdown: true, heavy: true }), anim: 'special', telegraph: 18 },
  ],
  xuchu: [
    { data: e({ damage: 16, startup: 18, active: 6, recovery: 20, reach: 52, height: 56, knockbackX: 170, knockbackY: 150, knockdown: true, heavy: true }), anim: 'attack2', telegraph: 20 },
    { data: e({ damage: 22, startup: 26, active: 8, recovery: 26, reach: 54, height: 46, knockbackX: 220, knockbackY: 190, knockdown: true, heavy: true }), anim: 'attack1', telegraph: 24 },
  ],
  caoren: [
    { data: e({ damage: 13, startup: 12, active: 6, recovery: 16, reach: 64, height: 54, knockbackX: 130, hitstun: 18, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 19, startup: 20, active: 8, recovery: 22, reach: 70, height: 58, knockbackX: 200, knockbackY: 180, knockdown: true, heavy: true }), anim: 'special', telegraph: 18 },
  ],
  chunyu: [
    { data: e({ damage: 15, startup: 12, active: 6, recovery: 16, reach: 70, height: 56, knockbackX: 140, hitstun: 20, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 21, startup: 20, active: 9, recovery: 22, reach: 76, height: 60, knockbackX: 210, knockbackY: 190, knockdown: true, heavy: true }), anim: 'special', telegraph: 18 },
  ],
  yanming: [
    { data: e({ damage: 16, startup: 12, active: 6, recovery: 16, reach: 72, height: 56, knockbackX: 150, hitstun: 20, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 22, startup: 20, active: 9, recovery: 22, reach: 78, height: 60, knockbackX: 220, knockbackY: 200, knockdown: true, heavy: true }), anim: 'special', telegraph: 18 },
  ],
  xiahoujie: [
    { data: e({ damage: 14, startup: 10, active: 5, recovery: 14, reach: 66, height: 54, knockbackX: 140, hitstun: 18, heavy: true }), anim: 'attack1', telegraph: 12 },
    { data: e({ damage: 20, startup: 18, active: 8, recovery: 20, reach: 74, height: 58, knockbackX: 210, knockbackY: 190, knockdown: true, heavy: true }), anim: 'special', telegraph: 16 },
  ],
  zhangliao: [
    { data: e({ damage: 14, startup: 10, active: 6, recovery: 14, reach: 68, height: 56, knockbackX: 150, hitstun: 18, heavy: true }), anim: 'attack1', telegraph: 12 },
    { data: e({ damage: 20, startup: 18, active: 8, recovery: 20, reach: 74, height: 60, knockbackX: 210, knockbackY: 190, knockdown: true, heavy: true }), anim: 'special', telegraph: 16 },
  ],
  xuhuang: [
    { data: e({ damage: 16, startup: 12, active: 6, recovery: 16, reach: 72, height: 58, knockbackX: 160, hitstun: 20, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 23, startup: 22, active: 9, recovery: 24, reach: 78, height: 62, knockbackX: 230, knockbackY: 200, knockdown: true, heavy: true }), anim: 'special', telegraph: 20 },
  ],
  lubu: [
    { data: e({ damage: 18, startup: 10, active: 6, recovery: 14, reach: 74, height: 58, knockbackX: 170, hitstun: 20, heavy: true }), anim: 'attack1', telegraph: 12 },
    { data: e({ damage: 25, startup: 18, active: 9, recovery: 20, reach: 80, height: 62, knockbackX: 240, knockbackY: 210, knockdown: true, heavy: true }), anim: 'special', telegraph: 16 },
  ],
  caocao: [
    { data: e({ damage: 18, startup: 12, active: 6, recovery: 14, reach: 76, height: 58, knockbackX: 170, hitstun: 20, heavy: true }), anim: 'attack1', telegraph: 14 },
    { data: e({ damage: 26, startup: 20, active: 9, recovery: 22, reach: 80, height: 62, knockbackX: 250, knockbackY: 210, knockdown: true, heavy: true }), anim: 'special', telegraph: 18 },
  ],
};

export const BOSS_IDS = ['lidian', 'xiahoudun', 'xuchu', 'caoren', 'chunyu'];

export function movesFor(kind: string): EnemyMove[] {
  return ENEMY_MOVES[kind] ?? ENEMY_MOVES.soldier;
}
