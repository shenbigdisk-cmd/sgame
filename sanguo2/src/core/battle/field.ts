import { RULES, clamp, troopMix } from '../rules';
import { traitEffect } from '../traits';
import type { GameEvent } from '../events';
import { hexDist, hexNeighbors, type Hex } from '../hex';
import itemsRaw from '../../../content/base/items.json';
import type { ItemDef } from '@content/schemas';
import { nextRandom, rngInt } from '../rng';
import { cityGenerals, factionCities, generalLevel, generalWar } from '../selectors';
import type {
  BattleUnit,
  CityId,
  FieldBattle,
  FieldTerrain,
  Formation,
  GameState,
  General,
  GeneralId,
} from '../types';

/** 静态道具表（武器相克只看 class） */
const ITEMS = itemsRaw as ItemDef[];

const W = RULES.fieldWidth;
const H = RULES.fieldHeight;

/** 战场格数与斜视布局参数（供 UI 计算等距投影）*/
export const FIELD_SIZE = { w: W, h: H } as const;

/**
 * 等距（斜视）投影 [推定]：原版战场是俯视斜角，行列各偏移半格。
 * 返回相对网格左上角的像素偏移，UI 直接当作 absolute 定位用。
 */
export function isoOffset(q: number, r: number, cell = 44, lift = 0.5): { x: number; y: number } {
  return { x: (q - r) * (cell / 2), y: (q + r) * (cell * lift) };
}

/** 斜视战场的整体画布尺寸（用于容器撑开）*/
export function isoBounds(w = W, h = H, cell = 44, lift = 0.5): { w: number; h: number } {
  return { w: (w + h) * (cell / 2) + cell, h: (w + h) * (cell * lift) + cell };
}

/* ------------------------------------------------------------------ 地形 */

/** 战场地形由城池的地理决定；静态内容在创建战斗前注入 */

export function terrainAt(b: FieldBattle, q: number, r: number): FieldTerrain {
  if (r < 0 || r >= b.terrain.length) return 'plain';
  const row = b.terrain[r]!;
  if (q < 0 || q >= row.length) return 'plain';
  return row[q]!;
}

function buildField(cityTerrain: string, isSiege: boolean): FieldTerrain[][] {
  const grid: FieldTerrain[][] = [];
  for (let r = 0; r < H; r++) {
    const row: FieldTerrain[] = [];
    for (let q = 0; q < W; q++) {
      // 守城方在右侧；右侧留出城郭
      if (isSiege && q >= W - 2) row.push('city');
      else if (cityTerrain === 'water' && (q + r) % 5 === 0) row.push('water');
      else if (cityTerrain === 'mountain' && (q * 3 + r * 5) % 7 === 0) row.push('hill');
      else if (cityTerrain === 'desert') row.push((q + r) % 6 === 0 ? 'desert' : 'plain');
      else if ((q * 5 + r * 3) % 11 === 0) row.push('forest');
      else if (q === Math.floor(W / 2)) row.push('road');
      else row.push('plain');
    }
    grid.push(row);
  }
  return grid;
}

/* ------------------------------------------------------------------ 布阵 */

const FORMATION_SHAPE: Record<Formation, Array<[number, number]>> = {
  // 长蛇：纵向排开，护住骑兵
  snake: [
    [-1, 0],
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
  ],
  // 鹤翼：两翼展开，利于主将行动
  crane: [
    [0, -2],
    [0, 2],
    [1, -1],
    [1, 1],
    [2, 0],
    [3, 0],
  ],
  // 锋矢：集中突击
  arrow: [
    [0, 0],
    [1, -1],
    [1, 1],
    [2, -2],
    [2, 2],
    [3, 0],
  ],
  // 铁锹：包围逼近，利于擒将
  iron: [
    [0, -1],
    [0, 1],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ],
};

export const FORMATION_INFO: Record<Formation, { name: string; effect: string }> = {
  snake: { name: '长蛇阵', effect: '攻城 +15%，骑兵减伤 8%' },
  crane: { name: '鹤翼阵', effect: '利于武将行动（每日 +1 战术值）' },
  arrow: { name: '锋矢阵', effect: '利于斩杀敌兵（攻击 +12%）' },
  iron: { name: '铁锹阵', effect: '利于擒拿敌将（守备 +15%）' },
};

function placeUnits(
  units: BattleUnit[],
  side: 'attacker' | 'defender',
  formation: Formation,
): void {
  const shape = FORMATION_SHAPE[formation];
  const baseQ = side === 'attacker' ? 2 : W - 3;
  const sign = side === 'attacker' ? 1 : -1;
  units.forEach((u, i) => {
    const [dq, dr] = shape[i % shape.length]!;
    u.q = clamp(baseQ + dq * sign, 0, W - 1);
    u.r = clamp(Math.floor(H / 2) + dr + Math.floor(i / shape.length) * 2, 0, H - 1);
    u.formation = formation;
  });
}

/* ------------------------------------------------------------------ 初始化 */

export function createBattle(
  s: GameState,
  cityId: CityId,
  fromCityId: CityId,
  attackerFactionId: number,
  generalIds: GeneralId[],
  rice: number,
  gold: number,
): FieldBattle {
  const city = s.cities[cityId]!;
  const defenderFactionId = city.ownerId;
  const isSiege = defenderFactionId !== undefined;
  const terrain = buildField(city.terrain, isSiege);

  const units: BattleUnit[] = [];
  let uid = 0;
  generalIds.slice(0, RULES.maxUnitsPerSide).forEach((gid, idx) => {
    const g = s.generals[gid]!;
    units.push({
      id: uid++,
      generalId: gid,
      factionId: attackerFactionId as never,
      side: 'attacker',
      commander: idx === 0,
      troops: g.troops,
      startTroops: g.troops,
      hp: g.hp,
      q: 0,
      r: 0,
      formation: 'snake',
      mix: troopMix(generalLevel(g)),
      tacticPoints: tacticPointsOf(g),
      moved: false,
      acted: false,
      stunned: 0,
      buff: { moraleUp: 0, fireArrow: 0, strongBow: 0, fireField: 0 },
    });
  });

  const defGens =
    defenderFactionId !== undefined
      ? cityGenerals(s, cityId)
          .filter((g) => g.factionId === defenderFactionId)
          .slice(0, RULES.maxUnitsPerSide)
      : [];
  if (defGens.length > 0) {
    defGens.forEach((g, idx) => {
      units.push({
        id: uid++,
        generalId: g.id,
        factionId: defenderFactionId!,
        side: 'defender',
        commander: idx === 0,
        troops: g.troops,
        startTroops: g.troops,
        hp: g.hp,
        q: 0,
        r: 0,
        formation: 'crane',
        mix: troopMix(generalLevel(g)),
        tacticPoints: tacticPointsOf(g),
        moved: false,
        acted: false,
        stunned: 0,
        buff: { moraleUp: 0, fireArrow: 0, strongBow: 0, fireField: 0 },
      });
    });
  } else {
    // 空城守军：无武将，直接由城防抵抗
    units.push({
      id: uid++,
      generalId: 0 as GeneralId,
      factionId: (defenderFactionId ?? 0) as never,
      side: 'defender',
      commander: true,
      troops: 400 + city.order * 4,
      startTroops: 400 + city.order * 4,
      hp: 40,
      q: 0,
      r: 0,
      formation: 'snake',
      mix: { inf: 10, archer: 0, cav: 0 },
      tacticPoints: 0,
      moved: false,
      acted: false,
      stunned: 0,
      buff: { moraleUp: 0, fireArrow: 0, strongBow: 0, fireField: 0 },
    });
  }

  const attackers = units.filter((u) => u.side === 'attacker');
  const defenders = units.filter((u) => u.side === 'defender');
  placeUnits(attackers, 'attacker', 'snake');
  placeUnits(defenders, 'defender', 'crane');

  return {
    id: s.turnSerial * 10 + s.cities.length,
    attackerFactionId: attackerFactionId as never,
    ...(defenderFactionId !== undefined ? { defenderFactionId } : {}),
    cityId,
    fromCityId,
    day: 1,
    maxDays: RULES.fieldDays,
    terrain,
    units,
    attackerRice: rice,
    attackerArrived: true,
    log: [`${isSiege ? '攻打' : '进军'} ${city.key}，战端开启`],
    phase: 'field',
  };
  void gold;
}

export function setFormation(
  b: FieldBattle,
  side: 'attacker' | 'defender',
  formation: Formation,
): void {
  const units = b.units.filter((u) => u.side === side && u.troops > 0);
  placeUnits(units, side, formation);
}

/* ------------------------------------------------------------------ 移动与攻击 */

export function unitAt(b: FieldBattle, q: number, r: number): BattleUnit | undefined {
  return b.units.find((u) => u.troops > 0 && u.q === q && u.r === r);
}

function terrainCost(b: FieldBattle, q: number, r: number): number {
  const t = terrainAt(b, q, r);
  if (t === 'water') return 2;
  if (t === 'forest') return 2;
  if (t === 'hill') return 2;
  if (t === 'city') return 99;
  return 1;
}

/** 名马加成：战场移动力 +move [推定] */
export function horseBonus(g: General | undefined): number {
  if (!g || g.horseId === undefined) return 0;
  return ITEMS[g.horseId]?.move ?? 0;
}

/** 兵书加成：开局战术值 +tactics [推定] */
export function bookBonus(g: General | undefined): number {
  if (!g || g.bookId === undefined) return 0;
  return ITEMS[g.bookId]?.tactics ?? 0;
}

/** 开局战术值 = 智力与等级 + 特性 + 兵书 */
export function tacticPointsOf(g: General | undefined): number {
  if (!g) return 0;
  return Math.floor((g.int + generalLevel(g) * 4) / 8) + traitEffect(g).tactic + bookBonus(g);
}

function movementAllowance(b: FieldBattle, u: BattleUnit, s: GameState): number {
  const g = s.generals[u.generalId];
  const level = g ? generalLevel(g) : 1;
  const base = 2 + Math.floor(level / 3);
  const t = terrainAt(b, u.q, u.r);
  const affinity = g?.terrain ?? 'plain';
  const bonus =
    (affinity === 'plain' && (t === 'plain' || t === 'road')) ||
    (affinity === 'water' && t === 'water') ||
    (affinity === 'mountain' && (t === 'hill' || t === 'forest'))
      ? 1
      : 0;
  return base + bonus + traitEffect(g).move + horseBonus(g);
}

/** 单步可达（不含「本日已移动」判定），供多步寻路复用 */
function canStepTo(b: FieldBattle, u: BattleUnit, target: Hex, s: GameState): boolean {
  if (u.troops <= 0 || u.stunned > 0) return false;
  if (target.q < 0 || target.q >= W || target.r < 0 || target.r >= H) return false;
  const cost = terrainCost(b, target.q, target.r);
  if (cost > movementAllowance(b, u, s)) return false;
  if (unitAt(b, target.q, target.r)) return false;
  return hexDist(u, target) <= movementAllowance(b, u, s);
}

/**
 * 包围落点 [V]：绕到最近敌军身边，优先补上还没人站的贴身格，
 * 让「每个贴身友军 +8%」的包围加成尽快吃满。
 */
export function encircleSpot(b: FieldBattle, u: BattleUnit, s: GameState): Hex | undefined {
  const foe = b.units
    .filter((x) => x.side !== u.side && x.troops > 0)
    .sort((a, c) => hexDist(u, a) - hexDist(u, c))[0];
  if (!foe) return undefined;
  const occupied = new Set(
    b.units.filter((x) => x.troops > 0 && x.id !== u.id).map((x) => `${x.q},${x.r}`),
  );
  return hexNeighbors(foe)
    .filter((h) => !occupied.has(`${h.q},${h.r}`))
    .filter((h) => canMoveTo(b, u, h, s))
    .sort((a, c) => hexDist(u, a) - hexDist(u, c))[0];
}

export function canMoveTo(b: FieldBattle, u: BattleUnit, target: Hex, s: GameState): boolean {
  if (u.moved) return false;
  return canStepTo(b, u, target, s);
}

export function moveUnit(b: FieldBattle, unitId: number, target: Hex, s: GameState): boolean {
  const u = b.units.find((x) => x.id === unitId);
  if (!u || !canMoveTo(b, u, target, s)) return false;
  u.q = target.q;
  u.r = target.r;
  u.moved = true;
  return true;
}

/**
 * 兵种与地形的相乘修正 [推定]：骑兵怕山林水网、弓兵喜山地、步兵在水网更稳。
 * 依据等级推出的配比加权，满编 10 份。
 */
export function terrainMixBonus(mix: BattleUnit['mix'], terrain: FieldTerrain): number {
  const cav =
    terrain === 'plain' || terrain === 'desert' || terrain === 'road'
      ? 1.18
      : terrain === 'forest'
        ? 0.75
        : terrain === 'hill'
          ? 0.8
          : 0.6;
  const archer =
    terrain === 'hill' ? 1.2 : terrain === 'forest' ? 1.08 : terrain === 'water' ? 0.9 : 1;
  const inf = terrain === 'water' ? 1.12 : terrain === 'forest' ? 1.06 : 1;
  const total = mix.inf + mix.archer + mix.cav || 1;
  return (inf * mix.inf + archer * mix.archer + cav * mix.cav) / total;
}

function branchPower(u: BattleUnit, s: GameState, terrain?: FieldTerrain): number {
  const g = s.generals[u.generalId];
  const war = g ? generalWar(g) : 60;
  const mixBonus = terrain ? terrainMixBonus(u.mix, terrain) : 1;
  return u.troops * (0.6 + war / 160) * mixBonus;
}

export interface AttackResult {
  damage: number;
  hpDamage: number;
  text: string;
}

export function attackUnit(
  b: FieldBattle,
  s: GameState,
  attackerId: number,
  targetId: number,
): AttackResult {
  const u = b.units.find((x) => x.id === attackerId);
  const t = b.units.find((x) => x.id === targetId);
  if (!u || !t || u.acted || u.side === t.side || u.troops <= 0 || t.troops <= 0) {
    return { damage: 0, hpDamage: 0, text: '无法攻击' };
  }
  // 强弩：弓兵可隔一格射击 [V]；弓兵配额越多，射程加成越容易触发
  const reach = u.buff.strongBow > 0 && u.mix.archer >= 2 ? 2 : 1;
  if (hexDist(u, t) > reach) return { damage: 0, hpDamage: 0, text: '距离太远' };

  const g = s.generals[u.generalId];
  const tg = s.generals[t.generalId];
  const terrain = terrainAt(b, t.q, t.r);
  const defenseBonus = terrain === 'hill' || terrain === 'forest' || terrain === 'city' ? 1.2 : 1;
  // 伏兵：首次被攻击时只吃 40% 伤害，来袭者被牵制一日 [推定]
  const ambushHit = t.ambush === true ? 0.4 : 1;
  if (t.ambush) {
    t.ambush = false;
    u.stunned = Math.max(u.stunned, 1);
    b.log.unshift(`${s.generals[t.generalId]?.key ?? '敌军'} 伏兵杀出！`);
  }
  // 包围：目标身边我方部队越多，伤害越高（侧翼包抄）[推定]
  const surround = b.units.filter(
    (x) => x.side !== t.side && x.troops > 0 && x.id !== u.id && hexDist(x, t) === 1,
  ).length;
  const flank = 1 + Math.min(2, surround) * 0.08;
  // 阵法加成 [V]：锋矢利于斩兵、长蛇攻城有利、铁锹守备更稳
  const formationAtk =
    u.formation === 'arrow' ? 1.12 : u.formation === 'snake' && terrain === 'city' ? 1.15 : 1;
  const formationDef = t.formation === 'iron' ? 1.15 : 1;
  // 长蛇阵保护骑兵：受到的伤害略减 [推定]
  const protect = t.formation === 'snake' && t.mix.cav > 0 ? 0.92 : 1;
  const ranged = hexDist(u, t) > 1 ? 0.75 : 1;
  const bow = u.buff.strongBow > 0 ? 1.15 : 1;
  // 暴雨：远程火力受阻 [推定]
  const weatherMod = s.weather === 'storm' && hexDist(u, t) > 1 ? 0.85 : 1;
  // 武器相克：剑克刀、刀克矛、矛克剑，克制方小幅加伤、被克方减伤 [V]
  const classEdge = weaponEdge(g, tg);
  const ueff = traitEffect(g);
  const teff = traitEffect(tg);
  const atk =
    branchPower(u, s) *
    ueff.atk *
    (u.formation === 'arrow' ? 1.15 : 1) *
    (1 + u.buff.moraleUp * 0.12) *
    (1 + (u.buff.fireArrow > 0 ? 0.3 : 0)) *
    bow *
    weatherMod *
    classEdge *
    formationAtk *
    ranged *
    flank;
  const def = (branchPower(t, s, terrain) * defenseBonus * formationDef * protect) / teff.guard;
  const ratio = clamp(atk / (atk + def + 1), 0.08, 0.92);
  const dmg = Math.max(
    10,
    Math.round(u.troops * 0.16 * ratio * 2 * (0.9 + nextRandom(s) * 0.2) * ambushHit),
  );
  t.troops = Math.max(0, t.troops - dmg);

  // 擒将：铁锹阵且有兵时更容易
  const captureChance =
    t.troops > 0
      ? 0
      : clamp(
          0.05 + (u.formation === 'iron' ? 0.25 : 0) + (tg ? (g!.war - tg.war) / 300 : 0),
          0,
          0.7,
        );
  let hpDamage = 0;
  if (t.troops <= 0) {
    hpDamage = Math.round(5 + (g ? g.war / 15 : 3));
    t.hp = Math.max(0, t.hp - hpDamage);
    if (t.hp <= 0 || nextRandom(s) < captureChance) {
      t.hp = Math.max(0, t.hp);
    }
  }
  u.acted = true;

  const text = `${g ? g.key : '军'} 击伤 ${tg ? tg.key : '守军'} ${dmg} 兵`;
  b.log.unshift(text);
  b.log = b.log.slice(0, 8);
  evaluateOutcome(b);
  return { damage: dmg, hpDamage, text };
}

/** 武器相克表 [V]：胜出方 +6% 伤害，落败方 -6% */
const WEAPON_BEATS: Record<string, string> = { sword: 'blade', blade: 'spear', spear: 'sword' };

function weaponClassOf(g: General | undefined): string | undefined {
  if (!g || g.weaponId === undefined) return undefined;
  return ITEMS[g.weaponId]?.class;
}

function weaponEdge(a: General | undefined, b: General | undefined): number {
  const ac = weaponClassOf(a);
  const bc = weaponClassOf(b);
  if (!ac || !bc || ac === bc) return 1;
  if (WEAPON_BEATS[ac] === bc) return 1 + RULES.weaponClassBonus;
  if (WEAPON_BEATS[bc] === ac) return 1 - RULES.weaponClassBonus;
  return 1;
}

/* ------------------------------------------------------------------ 战术（战斗内，消耗战术值）[V] */

export type TacticId =
  'curse' | 'challenge' | 'strongbow' | 'rally' | 'firearrow' | 'blast' | 'ambush';

export const TACTICS: Record<
  TacticId,
  { name: string; cost: number; requiresInt?: number; desc: string }
> = {
  curse: { name: '咒缚', cost: 3, desc: '限制敌将行动' },
  challenge: { name: '挑战', cost: 5, desc: '邀请敌将单挑' },
  strongbow: { name: '强弩', cost: 7, desc: '增加弓兵射程' },
  rally: { name: '士气向上', cost: 8, desc: '全军攻击上升' },
  firearrow: { name: '火矢', cost: 10, desc: '弓兵伤害大增' },
  blast: { name: '爆炎', cost: 12, requiresInt: 93, desc: '范围杀伤 9 格' },
  ambush: { name: '伏兵', cost: 6, desc: '藏于山林，首击减伤并牵制来敌' },
};

export interface TacticResult {
  ok: boolean;
  text: string;
  duel?: { attackerId: GeneralId; defenderId: GeneralId };
}

export function useTactic(
  b: FieldBattle,
  s: GameState,
  unitId: number,
  tactic: TacticId,
  targetId?: number,
): TacticResult {
  const u = b.units.find((x) => x.id === unitId);
  if (!u || u.troops <= 0) return { ok: false, text: '无此部队' };
  const info = TACTICS[tactic];
  const g = s.generals[u.generalId];
  if (!g) return { ok: false, text: '守军无将' };
  if (u.tacticPoints < info.cost) return { ok: false, text: '战术值不足' };
  if (info.requiresInt && g.int < info.requiresInt) return { ok: false, text: '智力不足' };

  if (tactic === 'challenge') {
    const t = b.units.find((x) => x.id === targetId);
    if (!t || t.side === u.side || !s.generals[t.generalId])
      return { ok: false, text: '需指定敌将' };
    u.tacticPoints -= info.cost;
    u.acted = true;
    return {
      ok: true,
      text: `${g.key} 向 ${s.generals[t.generalId]!.key} 挑战`,
      duel: { attackerId: u.generalId, defenderId: t.generalId },
    };
  }

  if (tactic === 'blast') {
    const t = b.units.find((x) => x.id === targetId);
    if (!t || t.side === u.side) return { ok: false, text: '需指定敌军' };
    if (hexDist(u, t) > 3) return { ok: false, text: '距离太远' };
    u.tacticPoints -= info.cost;
    u.acted = true;
    let total = 0;
    for (const victim of b.units.filter(
      (x) => x.side !== u.side && x.troops > 0 && hexDist(x, t) <= 1,
    )) {
      const dmg = rngInt(s, 200, 400);
      victim.troops = Math.max(0, victim.troops - dmg);
      victim.hp = Math.max(0, victim.hp - 2);
      total += dmg;
    }
    evaluateOutcome(b);
    const text = `爆炎！敌军损失 ${total} 兵`;
    b.log.unshift(text);
    return { ok: true, text };
  }

  if (tactic === 'ambush') {
    const here = terrainAt(b, u.q, u.r);
    if (here !== 'forest' && here !== 'hill') return { ok: false, text: '只能在森林或山地设伏' };
    u.tacticPoints -= info.cost;
    u.ambush = true;
    u.moved = true;
    u.acted = true;
    return { ok: true, text: `${g.key} 设下伏兵` };
  }

  u.tacticPoints -= info.cost;
  u.acted = true;
  if (tactic === 'curse') {
    const t =
      b.units.find((x) => x.id === targetId) ??
      b.units.find((x) => x.side !== u.side && x.troops > 0);
    if (!t) return { ok: false, text: '无目标' };
    const odds = clamp(0.45 + (g.int - (s.generals[t.generalId]?.int ?? 50)) / 120, 0.15, 0.9);
    if (nextRandom(s) < odds) {
      t.stunned = 2;
      return {
        ok: true,
        text: `咒缚成功，${s.generals[t.generalId]?.key ?? '敌军'} 二回合不能行动`,
      };
    }
    return { ok: true, text: '咒缚失败' };
  }
  if (tactic === 'strongbow') {
    u.buff.strongBow = 1;
    return { ok: true, text: '强弩：弓兵射程增加' };
  }
  if (tactic === 'firearrow') {
    u.buff.fireArrow = 1;
    return { ok: true, text: '火矢：弓兵威力上升' };
  }
  u.buff.moraleUp = 3;
  return { ok: true, text: '士气向上：全军攻击上升' };
}

/* ------------------------------------------------------------------ 计策（战场地图，消耗机动力）[V] */

export type StratagemId =
  | 'fire'
  | 'trap'
  | 'feint'
  | 'strike'
  | 'torrent'
  | 'rocket'
  | 'crossbow'
  | 'chain'
  | 'rock'
  | 'flood'
  | 'encircle'
  | 'feintkill'
  | 'massacre'
  | 'entice'
  | 'hellfire'
  | 'qimen';

export const STRATAGEMS: Record<StratagemId, { name: string; desc: string }> = {
  fire: { name: '火计', desc: '平地/树林的敌军受损' },
  trap: { name: '陷阱', desc: '山地/树林敌军减体力' },
  feint: { name: '虚兵', desc: '限制山地/树林敌军移动' },
  strike: { name: '要击', desc: '武力越高伤害越大' },
  torrent: { name: '乱水', desc: '水中的敌军受损' },
  rocket: { name: '火箭', desc: '烧毁敌军军粮' },
  crossbow: { name: '连弩', desc: '守城时对近处敌军射击' },
  chain: { name: '连环', desc: '水中敌军被束缚' },
  rock: { name: '落石', desc: '山地施放，砸伤近处敌军' },
  flood: { name: '水攻', desc: '临水施放，淹没敌军并损粮' },
  encircle: { name: '十面埋伏', desc: '四周皆敌时发动，敌军全体受创被缚' },
  feintkill: { name: '伪击转杀', desc: '佯攻后突袭，敌军大损且混乱' },
  massacre: { name: '共杀', desc: '敌我相邻时一并厮杀，敌损多于我' },
  entice: { name: '笼络', desc: '离间敌将忠诚，可能使其倒戈' },
  hellfire: { name: '劫火', desc: '点燃战场，范围内敌军燃烧' },
  qimen: { name: '奇门遁甲', desc: '智力 90 以上方可施展，敌军全体重创' },
};

/** 计策归类：面板按类分组展示，免得 16 条平铺 */
export type StratagemGroup = 'terrain' | 'force' | 'mind';

export const STRATAGEM_GROUP_LABEL: Record<StratagemGroup, { zh: string; en: string }> = {
  terrain: { zh: '地形', en: 'Terrain' },
  force: { zh: '兵势', en: 'Force' },
  mind: { zh: '智谋', en: 'Mind' },
};

const STRATAGEM_GROUP: Record<StratagemId, StratagemGroup> = {
  fire: 'terrain',
  trap: 'terrain',
  feint: 'terrain',
  strike: 'terrain',
  torrent: 'terrain',
  rock: 'terrain',
  flood: 'terrain',
  chain: 'terrain',
  rocket: 'force',
  crossbow: 'force',
  encircle: 'force',
  feintkill: 'force',
  massacre: 'force',
  entice: 'mind',
  hellfire: 'mind',
  qimen: 'mind',
};

export function stratagemGroup(id: StratagemId): StratagemGroup {
  return STRATAGEM_GROUP[id];
}

/** 把可用计策按 地形→兵势→智谋 分组，空组略去 */
export function groupStratagems(
  ids: StratagemId[],
): { group: StratagemGroup; ids: StratagemId[] }[] {
  const order: StratagemGroup[] = ['terrain', 'force', 'mind'];
  return order
    .map((group) => ({ group, ids: ids.filter((id) => STRATAGEM_GROUP[id] === group) }))
    .filter((g) => g.ids.length > 0);
}

export function usableStratagems(b: FieldBattle, s: GameState, unitId: number): StratagemId[] {
  const u = b.units.find((x) => x.id === unitId);
  if (!u) return [];
  const g = s.generals[u.generalId];
  if (!g || g.int < 60) return [];
  const here = terrainAt(b, u.q, u.r);
  const out: StratagemId[] = [];
  if (here === 'plain' || here === 'road' || stillWaterNear(b, u)) out.push('fire');
  if (here === 'hill' || here === 'forest') out.push('trap', 'feint', 'strike');
  if (stillWaterNear(b, u)) out.push('torrent', 'chain');
  out.push('rocket');
  if (u.side === 'defender' && here === 'city') out.push('crossbow');
  if (here === 'hill') out.push('rock');
  if (stillWaterNear(b, u)) out.push('flood');
  const foes = b.units.filter((x) => x.side !== u.side && x.troops > 0);
  if (foes.length >= 3 && foes.every((x) => hexDist(u, x) <= 3)) out.push('encircle');
  if (g.int >= 70) out.push('feintkill', 'entice');
  if (foes.some((x) => hexDist(u, x) <= 1)) out.push('massacre');
  if (g.int >= 80) out.push('hellfire');
  if (g.int >= 90) out.push('qimen');
  return out;
}

function stillWaterNear(b: FieldBattle, u: BattleUnit): boolean {
  return hexNeighbors(u).some((h) => terrainAt(b, h.q, h.r) === 'water');
}

export function castStratagem(
  b: FieldBattle,
  s: GameState,
  unitId: number,
  strat: StratagemId,
  targetId: number,
): TacticResult {
  const u = b.units.find((x) => x.id === unitId);
  const t = b.units.find((x) => x.id === targetId);
  if (!u || !t || u.troops <= 0 || t.side === u.side) return { ok: false, text: '无目标' };
  const g = s.generals[u.generalId];
  const tg = s.generals[t.generalId];
  if (!g) return { ok: false, text: '守军无将' };
  // 雨天火攻难成 [推定]：火计/火箭/劫火直接失效，且不消耗计略值
  if (s.weather === 'rain' && (strat === 'fire' || strat === 'rocket' || strat === 'hellfire')) {
    return { ok: false, text: '大雨滂沱，火攻难成' };
  }
  if (hexDist(u, t) > 4) return { ok: false, text: '计策距离太远' };
  if (u.tacticPoints < 3) return { ok: false, text: '计略值不足' };
  u.tacticPoints -= 3;

  const int = g.int;
  const lvl = generalLevel(g);
  const odds = clamp(0.35 + (int - (tg?.int ?? 50)) / 150 + lvl / 40, 0.1, 0.95);
  if (nextRandom(s) >= odds) {
    u.acted = true;
    return { ok: true, text: `${STRATAGEMS[strat].name} 失败` };
  }
  let text = '';
  switch (strat) {
    case 'fire': {
      const dmg = Math.round((int * 1.1 + (lvl - 1) * 10 + 30) * (0.9 + nextRandom(s) * 0.2));
      t.troops = Math.max(0, t.troops - dmg);
      text = `火计！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'trap': {
      const dmg = rngInt(s, 5, 9) * (4 + Math.floor((g.war + int) / 20));
      t.hp = Math.max(0, t.hp - Math.max(1, Math.round(dmg / 10)));
      t.stunned = 1;
      text = `陷阱！${tg?.key ?? '敌将'} 体力受损`;
      break;
    }
    case 'feint':
      t.stunned = 2;
      text = '虚兵：敌军移动被限制';
      break;
    case 'strike': {
      const dmg = Math.round(g.war * (1.4 + nextRandom(s) * 0.6));
      t.troops = Math.max(0, t.troops - dmg);
      text = `要击！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'torrent': {
      const dmg = Math.round(int * 2.3 + 7);
      t.troops = Math.max(0, t.troops - dmg);
      text = `乱水！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'rocket': {
      const burn = Math.round(int * 1.2 + 100);
      b.attackerRice = Math.max(0, b.attackerRice - (t.side === 'attacker' ? burn : 0));
      t.troops = Math.max(0, t.troops - Math.round(burn / 4));
      text = `火箭！烧毁军粮 ${burn}`;
      break;
    }
    case 'crossbow': {
      const dmg = rngInt(s, 150, 349) + Math.round((g.war + int) / 4);
      t.troops = Math.max(0, t.troops - dmg);
      text = `连弩！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'chain':
      t.stunned = 3;
      text = '连环：敌军被束缚';
      break;
    case 'rock': {
      const dmg = rngInt(s, 180, 320);
      t.troops = Math.max(0, t.troops - dmg);
      t.stunned = Math.max(t.stunned, 1);
      text = `落石！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'flood': {
      const dmg = rngInt(s, 150, 280) + Math.round(int * 1.4);
      t.troops = Math.max(0, t.troops - dmg);
      b.attackerRice = Math.max(0, b.attackerRice - (t.side === 'attacker' ? 60 : 0));
      text = `水攻！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'encircle': {
      let total = 0;
      for (const foe of b.units.filter(
        (x) => x.side !== u.side && x.troops > 0 && hexDist(u, x) <= 3,
      )) {
        const dmg = rngInt(s, 80, 160);
        foe.troops = Math.max(0, foe.troops - dmg);
        foe.stunned = Math.max(foe.stunned, 1);
        total += dmg;
      }
      text = `十面埋伏！敌军共损 ${total} 兵`;
      break;
    }
    case 'feintkill': {
      // 佯败诱敌后突袭：武力与智力双算，命中后敌军混乱一日
      const dmg = Math.round((g.war * 1.6 + int * 1.2) * (0.9 + nextRandom(s) * 0.3));
      t.troops = Math.max(0, t.troops - dmg);
      t.stunned = Math.max(t.stunned, 1);
      text = `伪击转杀！敌军损失 ${dmg} 兵`;
      break;
    }
    case 'massacre': {
      // 共杀：贴身混战，我方也有折损，但对面更重
      const foeDmg = Math.round(g.war * 2.1 + nextRandom(s) * 120);
      const ownDmg = Math.round(foeDmg * 0.25);
      t.troops = Math.max(0, t.troops - foeDmg);
      u.troops = Math.max(0, u.troops - ownDmg);
      text = `共杀！敌军损 ${foeDmg}，我军损 ${ownDmg}`;
      break;
    }
    case 'entice': {
      // 笼络：智力差决定敌将忠诚下降，忠诚见底则当场倒戈（原版「笼络」）
      const drop = Math.round(10 + (int - (tg?.int ?? 50)) / 8 + nextRandom(s) * 6);
      if (tg) {
        tg.loyalty = clamp(tg.loyalty - Math.max(4, drop), 0, 100);
        if (tg.loyalty <= 10 && u.side === 'attacker' && nextRandom(s) < 0.5) {
          t.troops = 0;
          text = `笼络成功！${tg.key} 倒戈`;
        } else {
          text = `笼络：${tg.key} 忠诚 -${Math.max(4, drop)}`;
        }
      } else {
        text = '笼络失败';
      }
      break;
    }
    case 'hellfire': {
      let total = 0;
      for (const foe of b.units.filter(
        (x) => x.side !== u.side && x.troops > 0 && hexDist(u, x) <= 2,
      )) {
        const dmg = Math.round(int * 1.8 + nextRandom(s) * 90);
        foe.troops = Math.max(0, foe.troops - dmg);
        total += dmg;
      }
      text = `劫火！火焰蔓延，敌军共损 ${total} 兵`;
      break;
    }
    case 'qimen': {
      let total = 0;
      for (const foe of b.units.filter((x) => x.side !== u.side && x.troops > 0)) {
        const dmg = Math.round(int * 1.5 + 60 + nextRandom(s) * 80);
        foe.troops = Math.max(0, foe.troops - dmg);
        foe.stunned = Math.max(foe.stunned, 1);
        total += dmg;
      }
      text = `奇门遁甲！天降异象，敌军共损 ${total} 兵`;
      break;
    }
  }
  u.acted = true;
  evaluateOutcome(b);
  b.log.unshift(text);
  b.log = b.log.slice(0, 8);
  return { ok: true, text };
}

/* ------------------------------------------------------------------ 胜负 */

export function evaluateOutcome(b: FieldBattle): void {
  if (b.outcome) return;
  const atkAlive = b.units.some((u) => u.side === 'attacker' && u.troops > 0);
  const defAlive = b.units.some((u) => u.side === 'defender' && u.troops > 0);
  const atkCmdr = b.units.find((u) => u.side === 'attacker' && u.commander);
  const defCmdr = b.units.find((u) => u.side === 'defender' && u.commander);
  // 主将败则全军败 [V]
  if (!atkAlive || (atkCmdr && atkCmdr.troops <= 0 && atkCmdr.hp <= 0)) {
    b.outcome = 'defender';
  } else if (!defAlive || (defCmdr && defCmdr.troops <= 0 && defCmdr.hp <= 0)) {
    b.outcome = 'attacker';
  } else if (b.day > b.maxDays) {
    b.outcome = 'defender';
  }
}

export function endDay(b: FieldBattle, s: GameState, playerSide: 'attacker' | 'defender'): void {
  if (b.outcome) return;
  // AI 行动
  const aiSide = playerSide === 'attacker' ? 'defender' : 'attacker';
  for (const u of b.units.filter((x) => x.side === aiSide && x.troops > 0)) {
    aiAct(b, s, u);
  }
  // 攻方粮草
  const atkTroops = b.units.filter((u) => u.side === 'attacker').reduce((a, u) => a + u.troops, 0);
  b.attackerRice = Math.max(0, b.attackerRice - Math.round((atkTroops / 1000) * 4));
  if (b.attackerRice <= 0) {
    for (const u of b.units.filter((x) => x.side === 'attacker')) {
      u.troops = Math.max(0, u.troops - 20);
    }
    b.log.unshift('粮尽！攻方士气低落');
  }
  b.day += 1;
  for (const u of b.units) {
    u.moved = false;
    u.acted = false;
    if (u.stunned > 0) u.stunned -= 1;
    // 鹤翼阵利于武将行动：每日回 1 点战术值 [推定]
    if (u.formation === 'crane' && u.troops > 0) u.tacticPoints = Math.min(30, u.tacticPoints + 1);
    // 战术效果只维持数日：强弩/火矢 2 日、士气向上 3 日 [推定]
    if (u.buff.strongBow > 0) u.buff.strongBow -= 1;
    if (u.buff.fireArrow > 0) u.buff.fireArrow -= 1;
    if (u.buff.moraleUp > 0) u.buff.moraleUp -= 1;
  }
  evaluateOutcome(b);
}

/** AI 选目标：能一击击溃的优先，其次主将，最后就近 */
function aiTarget(u: BattleUnit, pool: BattleUnit[]): BattleUnit | undefined {
  const score = (x: BattleUnit): number => {
    let v = 0;
    if (x.troops <= 250) v += 2;
    if (x.commander) v += 0.8;
    if (x.hp <= 3) v += 0.6;
    v -= hexDist(u, x) * 0.15;
    return v;
  };
  return pool.slice().sort((a, c) => score(c) - score(a))[0];
}

/**
 * 逐格逼近（A* 的贪心版）：每格都检查地形与占位，避免「直线落点不可达导致原地不动」。
 * 返回最终的移动落点；原地不动时返回 null。
 */
function greedyStep(b: FieldBattle, s: GameState, u: BattleUnit, target: BattleUnit): Hex | null {
  const cur: Hex = { q: u.q, r: u.r };
  let grid = hexNeighbors(cur);
  const visited = new Set<string>([`${cur.q},${cur.r}`]);
  for (let step = 0; step < 6; step++) {
    const options = grid
      .filter((h) => !visited.has(`${h.q},${h.r}`))
      .map((h) => ({ h, d: hexDist(h, target) }))
      .sort((a, c) => a.d - c.d);
    if (options.length === 0) break;
    let moved = false;
    for (const { h } of options) {
      visited.add(`${h.q},${h.r}`);
      if (!canStepTo(b, u, h, s)) continue;
      u.q = h.q;
      u.r = h.r;
      u.moved = true;
      moved = true;
      if (hexDist(h, target) <= 1) return h;
      grid = hexNeighbors(h);
      break;
    }
    if (!moved) break;
  }
  void s;
  return null;
}

function aiAct(b: FieldBattle, s: GameState, u: BattleUnit): void {
  if (u.stunned > 0) return;
  const enemies = b.units.filter((x) => x.side !== u.side && x.troops > 0);
  if (enemies.length === 0) return;
  const g = s.generals[u.generalId];

  // 兵少体弱的部队不硬拼，先退到友军身边
  const weak = u.troops < u.startTroops * 0.35;
  if (weak && u.hp > 0 && nextRandom(s) < 0.4) {
    const friend = b.units
      .filter((x) => x.side === u.side && x.id !== u.id && x.troops > 0 && hexDist(u, x) <= 3)
      .sort((a, c) => hexDist(u, a) - hexDist(u, c))[0];
    if (friend && !u.moved) {
      const back = hexNeighbors(u)
        .filter((h) => canMoveTo(b, u, h, s))
        .sort((a, c) => hexDist(a, friend) - hexDist(c, friend))[0];
      if (back) {
        moveUnit(b, u.id, back, s);
        u.acted = true;
        return;
      }
    }
  }

  const focus = aiTarget(u, enemies);
  const nearest = focus ?? enemies[0]!;

  // 智力高时优先计策：按地形解锁的计策里挑最狠的一条
  if (g && g.int >= 70 && u.tacticPoints >= 6 && hexDist(u, nearest) <= 4 && nextRandom(s) < 0.4) {
    const options = usableStratagems(b, s, u.id);
    // 优先级：奇门遁甲 > 十面埋伏 > 劫火 > 落石/水攻 > 火计 > 要击/连弩 > 其余
    const order: StratagemId[] = [
      'qimen',
      'encircle',
      'hellfire',
      'rock',
      'flood',
      'fire',
      'rocket',
      'strike',
      'crossbow',
      'torrent',
      'feintkill',
      'chain',
      'trap',
      'feint',
    ];
    const pick = order.find((x) => options.includes(x));
    if (pick && castStratagem(b, s, u.id, pick, nearest.id).ok) return;
  }
  // 伏兵：在森林/山地待敌，智力够且敌军尚未贴身
  const here = terrainAt(b, u.q, u.r);
  if (
    g &&
    !u.ambush &&
    u.tacticPoints >= 6 &&
    hexDist(u, nearest) >= 3 &&
    (here === 'forest' || here === 'hill') &&
    nextRandom(s) < 0.6
  ) {
    useTactic(b, s, u.id, 'ambush');
    return;
  }
  // 挑战：武力明显高于敌将、战术值够时可以邀战（原版「挑战」战术）
  const foeG = s.generals[nearest.generalId];
  if (
    g &&
    foeG &&
    u.tacticPoints >= 5 &&
    generalWar(g) >= generalWar(foeG) + 15 &&
    hexDist(u, nearest) <= 3 &&
    nextRandom(s) < 0.3
  ) {
    const res = useTactic(b, s, u.id, 'challenge', nearest.id);
    if (res.ok && res.duel) {
      // AI 邀战：由 store 决定是交给玩家指挥，还是自动结算
      b.pendingDuel = res.duel;
      return;
    }
  }
  // 战术：士气向上 / 爆炎（智力够时）
  if (g && u.tacticPoints >= 12 && g.int >= 93 && hexDist(u, nearest) <= 3 && nextRandom(s) < 0.5) {
    useTactic(b, s, u.id, 'blast', nearest.id);
    return;
  }
  if (g && u.tacticPoints >= 8 && g.int >= 65 && nextRandom(s) < 0.2) {
    useTactic(b, s, u.id, 'rally');
  }

  if (hexDist(u, nearest) > 1 && !u.moved) greedyStep(b, s, u, nearest);
  // 走位后再选一次目标（可能已贴身）
  const adj = b.units.filter((x) => x.side !== u.side && x.troops > 0 && hexDist(u, x) === 1);
  const victim = adj.length > 0 ? aiTarget(u, adj) : undefined;
  if (victim && !u.acted) attackUnit(b, s, u.id, victim.id);
  u.moved = true;
  u.acted = true;
}

/* ------------------------------------------------------------------ 结算 */

export interface BattleOutcomeSummary {
  attackerWon: boolean;
  attackerLosses: number;
  defenderLosses: number;
  captured: boolean;
}

export function battleStartTroops(b: FieldBattle): { attacker: number; defender: number } {
  return {
    attacker: b.units.filter((u) => u.side === 'attacker').reduce((a, u) => a + u.startTroops, 0),
    defender: b.units.filter((u) => u.side === 'defender').reduce((a, u) => a + u.startTroops, 0),
  };
}

export function applyBattleOutcome(
  s: GameState,
  b: FieldBattle,
  ev: GameEvent[],
): BattleOutcomeSummary {
  const city = s.cities[b.cityId]!;
  const oldOwnerId = city.ownerId;
  const attackerWon = b.outcome === 'attacker';
  const atkUnits = b.units.filter((u) => u.side === 'attacker');
  const defUnits = b.units.filter((u) => u.side === 'defender');
  const start = battleStartTroops(b);

  const atkRemaining = atkUnits.reduce((a, u) => a + Math.max(0, u.troops), 0);
  const defRemaining = defUnits.reduce((a, u) => a + Math.max(0, u.troops), 0);
  const atkKilled = Math.max(0, start.defender - defRemaining);
  const defKilled = Math.max(0, start.attacker - atkRemaining);

  // 经验：每歼灭 100 兵 +1 [V]；击败武将另加「其智力或武力 × 1%」[V]
  const defeatedValue = (units: BattleUnit[]): number =>
    units.reduce((a, u) => {
      if (u.troops > 0) return a;
      const g = s.generals[u.generalId];
      return a + (g ? Math.max(g.int, g.war) : 0);
    }, 0);
  const atkBonus = defeatedValue(defUnits);
  const defBonus = defeatedValue(atkUnits);
  for (const u of atkUnits) {
    const g = s.generals[u.generalId];
    if (g) g.exp += Math.floor(atkKilled / 100) + Math.round(atkBonus / 100);
  }
  for (const u of defUnits) {
    const g = s.generals[u.generalId];
    if (g) g.exp += Math.floor(defKilled / 100) + Math.round(defBonus / 100);
  }

  const captured = { value: false };
  const handleDefeatedDefender = (u: BattleUnit): void => {
    const g = s.generals[u.generalId];
    if (!g || g.status === 'free') return;
    if (u.troops <= 0 && nextRandom(s) < 0.5) {
      g.status = 'captured';
      g.location = { kind: 'city', cityId: city.id };
      delete g.factionId;
      captured.value = true;
    } else {
      const fallback =
        oldOwnerId !== undefined
          ? factionCities(s, oldOwnerId).find((c) => c.id !== city.id)
          : undefined;
      if (fallback) g.location = { kind: 'city', cityId: fallback.id };
      else {
        g.status = 'free';
        delete g.factionId;
      }
      g.usedThisMonth = true;
    }
  };

  if (attackerWon) {
    city.ownerId = b.attackerFactionId;
    city.order = clamp(city.order - 8, 0, 100);
    for (const u of atkUnits) {
      const g = s.generals[u.generalId];
      if (!g) continue;
      g.troops = Math.max(0, u.troops);
      const hpBefore = g.hp;
      g.hp = Math.max(1, u.hp);
      if (u.hp <= 0) {
        g.status = 'dead';
        continue;
      }
      // 战后负伤：体力掉了一成以上就要进医院 [推定]
      if (g.hp <= hpBefore - 10) g.wounded = true;
      g.location = { kind: 'city', cityId: city.id };
      g.usedThisMonth = true;
    }
    for (const u of defUnits) {
      const g = s.generals[u.generalId];
      if (!g) continue;
      g.troops = Math.max(0, u.troops);
      const hpBefore = g.hp;
      g.hp = Math.max(1, u.hp);
      if (g.hp <= hpBefore - 10) g.wounded = true;
      handleDefeatedDefender(u);
    }
    if (oldOwnerId !== undefined && factionCities(s, oldOwnerId).length === 0) {
      const f = s.factions[oldOwnerId];
      if (f) f.alive = false;
    }
    ev.push({
      type: 'battleResolved',
      cityId: city.id,
      attackerFactionId: b.attackerFactionId,
      ...(oldOwnerId !== undefined ? { defenderFactionId: oldOwnerId } : {}),
      attackerWon: true,
      attackerLosses: defKilled,
      defenderLosses: atkKilled,
      capturedGenerals: captured.value ? 1 : 0,
    });
    if (oldOwnerId !== undefined)
      ev.push({ type: 'cityLost', cityId: city.id, factionId: oldOwnerId });
    ev.push({ type: 'cityCaptured', cityId: city.id, factionId: b.attackerFactionId });
  } else {
    for (const u of atkUnits) {
      const g = s.generals[u.generalId];
      if (!g) continue;
      g.troops = Math.max(0, u.troops);
      const hpBeforeAtk = g.hp;
      g.hp = Math.max(0, u.hp);
      if (g.hp > 0 && g.hp <= hpBeforeAtk - 10) g.wounded = true;
      if (u.hp <= 0) {
        g.status = 'dead';
        const fid = g.factionId;
        if (fid !== undefined && s.factions[fid]?.rulerId === g.id) {
          const cities = factionCities(s, fid);
          const heir = s.generals
            .filter((x) => x.status === 'active' && x.factionId === fid && x.id !== g.id)
            .sort((a, c) => c.virtue - a.virtue)[0];
          if (heir) {
            s.factions[fid]!.rulerId = heir.id;
            heir.loyalty = 100;
          } else if (cities.length === 0) {
            s.factions[fid]!.alive = false;
          }
        }
        continue;
      }
      const homeAlive = s.cities[b.fromCityId]?.ownerId === g.factionId;
      g.location = { kind: 'city', cityId: homeAlive ? b.fromCityId : city.id };
      g.usedThisMonth = true;
    }
    for (const u of defUnits) {
      const g = s.generals[u.generalId];
      if (!g) continue;
      g.troops = Math.max(0, u.troops);
      const hpBeforeDef = g.hp;
      g.hp = Math.max(1, u.hp);
      if (g.hp <= hpBeforeDef - 10) g.wounded = true;
    }
    // 攻城未下也让守方城防受损，避免「同一条边境线反复推拉」的死循环 [推定]
    city.order = clamp(city.order - (4 + Math.floor(nextRandom(s) * 4)), 0, 100);
    ev.push({
      type: 'battleResolved',
      cityId: city.id,
      attackerFactionId: b.attackerFactionId,
      ...(oldOwnerId !== undefined ? { defenderFactionId: oldOwnerId } : {}),
      attackerWon: false,
      attackerLosses: defKilled,
      defenderLosses: atkKilled,
      capturedGenerals: 0,
    });
  }

  return {
    attackerWon,
    attackerLosses: defKilled,
    defenderLosses: atkKilled,
    captured: captured.value,
  };
}
