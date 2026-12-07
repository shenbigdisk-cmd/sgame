import { EnemyKind } from '../core/types';

export interface WaveDef {
  /** camera x at which the wave locks */
  lockAt: number;
  /** how many of each enemy type */
  enemies: { kind: EnemyKind; count: number }[];
}

export interface PropDef {
  kind: 'crate' | 'barrel' | 'tent' | 'tree' | 'lantern' | 'hay' | 'rock';
  x: number;
  z?: number;
  drop?: 'meat' | 'chicken' | 'jar' | 'sword' | 'axe';
}

export interface StageScript {
  id: number;
  name: string;
  cn: string;
  theme: 'forest' | 'burning' | 'castle' | 'river' | 'slope' | 'bridge' | 'ship' | 'palace' | 'road';
  width: number;
  music: 'field' | 'battle' | 'boss';
  par: number;
  boss: { kind: EnemyKind; name: string; cn: string; hp: number; weapon: string; guards: number };
  /** optional second boss that appears after the first falls (Huarong finale) */
  finale?: { kind: EnemyKind; name: string; cn: string; hp: number; guards: number; timeLimit: number };
  waves: WaveDef[];
  props: PropDef[];
  horses: number[];
}

/**
 * Nine rounds, matching the arcade original's campaign:
 * Bowang (x2) -> Xinye -> Bai River -> Changban (x2) -> Red Cliffs (x2) -> Huarong.
 */
export const STAGES: StageScript[] = [
  {
    id: 1,
    name: 'BATTLE OF BOWANG',
    cn: '博望坡之战',
    theme: 'forest',
    width: 2400,
    music: 'field',
    par: 120,
    boss: { kind: 'lidian', name: 'LI DIAN', cn: '李典', hp: 300, weapon: 'halberd', guards: 2 },
    horses: [560, 1480],
    waves: [
      { lockAt: 110, enemies: [{ kind: 'soldier', count: 3 }] },
      { lockAt: 880, enemies: [{ kind: 'soldier', count: 2 }, { kind: 'spearman', count: 1 }, { kind: 'archer', count: 1 }] },
      { lockAt: 1560, enemies: [{ kind: 'soldier', count: 3 }, { kind: 'brute', count: 1 }] },
    ],
    props: [
      { kind: 'crate', x: 300, z: 158, drop: 'meat' },
      { kind: 'barrel', x: 470, z: 192, drop: 'jar' },
      { kind: 'tent', x: 640, z: 140 },
      { kind: 'crate', x: 980, z: 186, drop: 'sword' },
      { kind: 'tree', x: 1180, z: 138 },
      { kind: 'crate', x: 1320, z: 160, drop: 'chicken' },
      { kind: 'lantern', x: 1520, z: 144 },
      { kind: 'barrel', x: 1750, z: 196, drop: 'meat' },
      { kind: 'tent', x: 1980, z: 138 },
      { kind: 'crate', x: 2140, z: 172, drop: 'axe' },
    ],
  },
  {
    id: 2,
    name: 'BOWANG BLAZE',
    cn: '博望坡 · 火计',
    theme: 'burning',
    width: 2500,
    music: 'field',
    par: 130,
    boss: { kind: 'xiahoudun', name: 'XIAHOU DUN', cn: '夏侯惇', hp: 380, weapon: 'guandao', guards: 2 },
    horses: [720],
    waves: [
      { lockAt: 140, enemies: [{ kind: 'soldier', count: 3 }, { kind: 'archer', count: 1 }] },
      { lockAt: 900, enemies: [{ kind: 'brute', count: 1 }, { kind: 'soldier', count: 3 }] },
      { lockAt: 1620, enemies: [{ kind: 'spearman', count: 3 }, { kind: 'archer', count: 1 }] },
    ],
    props: [
      { kind: 'crate', x: 360, z: 168, drop: 'meat' },
      { kind: 'barrel', x: 620, z: 188, drop: 'jar' },
      { kind: 'crate', x: 1050, z: 158, drop: 'chicken' },
      { kind: 'tree', x: 1260, z: 140 },
      { kind: 'crate', x: 1500, z: 190, drop: 'sword' },
      { kind: 'barrel', x: 1800, z: 160, drop: 'meat' },
      { kind: 'crate', x: 2050, z: 176, drop: 'chicken' },
    ],
  },
  {
    id: 3,
    name: 'XINYE CASTLE',
    cn: '新野城',
    theme: 'castle',
    width: 2500,
    music: 'battle',
    par: 140,
    boss: { kind: 'xuchu', name: 'XU CHU', cn: '许褚', hp: 460, weapon: 'hammer', guards: 3 },
    horses: [],
    waves: [
      { lockAt: 120, enemies: [{ kind: 'soldier', count: 4 }] },
      { lockAt: 880, enemies: [{ kind: 'archer', count: 2 }, { kind: 'spearman', count: 2 }] },
      { lockAt: 1600, enemies: [{ kind: 'brute', count: 2 }, { kind: 'soldier', count: 2 }] },
    ],
    props: [
      { kind: 'lantern', x: 280, z: 142 },
      { kind: 'crate', x: 480, z: 186, drop: 'meat' },
      { kind: 'barrel', x: 760, z: 160, drop: 'jar' },
      { kind: 'crate', x: 1120, z: 192, drop: 'axe' },
      { kind: 'lantern', x: 1380, z: 142 },
      { kind: 'crate', x: 1720, z: 166, drop: 'chicken' },
      { kind: 'barrel', x: 2000, z: 190, drop: 'meat' },
    ],
  },
  {
    id: 4,
    name: 'WHITE RIVER',
    cn: '白河',
    theme: 'river',
    width: 2600,
    music: 'battle',
    par: 150,
    boss: { kind: 'caoren', name: 'CAO REN', cn: '曹仁', hp: 480, weapon: 'sword', guards: 3 },
    horses: [1300],
    waves: [
      { lockAt: 130, enemies: [{ kind: 'spearman', count: 3 }, { kind: 'archer', count: 1 }] },
      { lockAt: 940, enemies: [{ kind: 'soldier', count: 3 }, { kind: 'assassin', count: 1 }] },
      { lockAt: 1680, enemies: [{ kind: 'brute', count: 2 }, { kind: 'archer', count: 2 }] },
    ],
    props: [
      { kind: 'rock', x: 320, z: 150 },
      { kind: 'crate', x: 540, z: 182, drop: 'meat' },
      { kind: 'barrel', x: 900, z: 196, drop: 'jar' },
      { kind: 'crate', x: 1180, z: 160, drop: 'sword' },
      { kind: 'rock', x: 1500, z: 154 },
      { kind: 'crate', x: 1860, z: 188, drop: 'chicken' },
      { kind: 'barrel', x: 2180, z: 168, drop: 'meat' },
    ],
  },
  {
    id: 5,
    name: 'CHANGBAN SLOPE',
    cn: '长坂坡',
    theme: 'slope',
    width: 2700,
    music: 'battle',
    par: 170,
    boss: { kind: 'chunyu', name: 'CHUNYU DAO', cn: '淳于导', hp: 520, weapon: 'guandao', guards: 3 },
    horses: [500, 1500],
    waves: [
      { lockAt: 120, enemies: [{ kind: 'soldier', count: 4 }] },
      { lockAt: 820, enemies: [{ kind: 'spearman', count: 3 }, { kind: 'brute', count: 1 }] },
      { lockAt: 1500, enemies: [{ kind: 'archer', count: 2 }, { kind: 'assassin', count: 2 }] },
      { lockAt: 2000, enemies: [{ kind: 'soldier', count: 3 }, { kind: 'brute', count: 2 }] },
    ],
    props: [
      { kind: 'crate', x: 340, z: 168, drop: 'meat' },
      { kind: 'tent', x: 600, z: 140 },
      { kind: 'barrel', x: 980, z: 186, drop: 'jar' },
      { kind: 'crate', x: 1280, z: 158, drop: 'chicken' },
      { kind: 'hay', x: 1560, z: 146 },
      { kind: 'crate', x: 1820, z: 192, drop: 'sword' },
      { kind: 'tent', x: 2100, z: 138 },
      { kind: 'barrel', x: 2350, z: 174, drop: 'meat' },
    ],
  },
  {
    id: 6,
    name: 'CHANGBAN BRIDGE',
    cn: '长坂桥',
    theme: 'bridge',
    width: 2400,
    music: 'battle',
    par: 150,
    boss: { kind: 'yanming', name: 'YAN MING', cn: '晏明', hp: 440, weapon: 'halberd', guards: 2 },
    horses: [],
    waves: [
      { lockAt: 140, enemies: [{ kind: 'soldier', count: 4 }] },
      { lockAt: 900, enemies: [{ kind: 'spearman', count: 2 }, { kind: 'archer', count: 2 }] },
      { lockAt: 1620, enemies: [{ kind: 'brute', count: 2 }, { kind: 'assassin', count: 2 }] },
    ],
    props: [
      { kind: 'crate', x: 320, z: 172, drop: 'meat' },
      { kind: 'barrel', x: 700, z: 190, drop: 'jar' },
      { kind: 'crate', x: 1180, z: 160, drop: 'chicken' },
      { kind: 'crate', x: 1700, z: 186, drop: 'sword' },
      { kind: 'barrel', x: 2060, z: 168, drop: 'meat' },
    ],
  },
  {
    id: 7,
    name: 'RED CLIFFS I',
    cn: '赤壁之战 · 前',
    theme: 'ship',
    width: 2500,
    music: 'battle',
    par: 160,
    boss: { kind: 'zhangliao', name: 'ZHANG LIAO', cn: '张辽', hp: 560, weapon: 'sword', guards: 3 },
    horses: [],
    waves: [
      { lockAt: 120, enemies: [{ kind: 'assassin', count: 2 }, { kind: 'soldier', count: 2 }] },
      { lockAt: 880, enemies: [{ kind: 'archer', count: 3 }, { kind: 'spearman', count: 1 }] },
      { lockAt: 1600, enemies: [{ kind: 'brute', count: 2 }, { kind: 'assassin', count: 2 }] },
    ],
    props: [
      { kind: 'barrel', x: 340, z: 180, drop: 'jar' },
      { kind: 'crate', x: 620, z: 158, drop: 'meat' },
      { kind: 'crate', x: 1080, z: 190, drop: 'axe' },
      { kind: 'barrel', x: 1420, z: 164, drop: 'chicken' },
      { kind: 'crate', x: 1800, z: 184, drop: 'meat' },
      { kind: 'barrel', x: 2120, z: 156, drop: 'jar' },
    ],
  },
  {
    id: 8,
    name: 'RED CLIFFS II',
    cn: '赤壁之战 · 后',
    theme: 'palace',
    width: 2600,
    music: 'boss',
    par: 170,
    boss: { kind: 'xuhuang', name: 'XU HUANG', cn: '徐晃', hp: 600, weapon: 'halberd', guards: 3 },
    horses: [],
    waves: [
      { lockAt: 130, enemies: [{ kind: 'soldier', count: 4 }, { kind: 'archer', count: 1 }] },
      { lockAt: 920, enemies: [{ kind: 'assassin', count: 3 }, { kind: 'brute', count: 1 }] },
      { lockAt: 1660, enemies: [{ kind: 'brute', count: 2 }, { kind: 'spearman', count: 3 }] },
    ],
    props: [
      { kind: 'lantern', x: 300, z: 140 },
      { kind: 'crate', x: 520, z: 174, drop: 'meat' },
      { kind: 'lantern', x: 900, z: 140 },
      { kind: 'crate', x: 1200, z: 190, drop: 'sword' },
      { kind: 'barrel', x: 1560, z: 160, drop: 'chicken' },
      { kind: 'lantern', x: 1860, z: 140 },
      { kind: 'crate', x: 2140, z: 180, drop: 'meat' },
    ],
  },
  {
    id: 9,
    name: 'HUARONG TRAIL',
    cn: '华容道',
    theme: 'road',
    width: 2600,
    music: 'boss',
    par: 190,
    boss: { kind: 'lubu', name: 'LU BU', cn: '吕布', hp: 760, weapon: 'guandao', guards: 4 },
    // Historically Guan Yu lets the beaten Cao Cao walk away; the arcade makes
    // you chase him down under a timer instead.
    finale: { kind: 'caocao', name: 'CAO CAO', cn: '曹操', hp: 620, guards: 3, timeLimit: 2400 },
    horses: [600],
    waves: [
      { lockAt: 140, enemies: [{ kind: 'brute', count: 2 }, { kind: 'soldier', count: 3 }] },
      { lockAt: 940, enemies: [{ kind: 'assassin', count: 3 }, { kind: 'archer', count: 2 }] },
      { lockAt: 1680, enemies: [{ kind: 'brute', count: 2 }, { kind: 'spearman', count: 2 }, { kind: 'soldier', count: 2 }] },
    ],
    props: [
      { kind: 'rock', x: 320, z: 152 },
      { kind: 'crate', x: 560, z: 184, drop: 'meat' },
      { kind: 'rock', x: 880, z: 158 },
      { kind: 'barrel', x: 1180, z: 192, drop: 'jar' },
      { kind: 'crate', x: 1480, z: 164, drop: 'sword' },
      { kind: 'rock', x: 1800, z: 150 },
      { kind: 'crate', x: 2080, z: 188, drop: 'chicken' },
    ],
  },
];
