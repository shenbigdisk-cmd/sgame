/**
 * AD&D 2nd Edition combat & saving-throw tables.
 *
 * The game deliberately uses the 2e maths rather than a modern d20 clone:
 *   - descending Armor Class (lower is better),
 *   - THAC0 with the 1d20 attack roll,
 *   - a 1 always misses and a 20 always hits.
 */

export type SaveKind = "paralyzation" | "rod" | "petrification" | "breath" | "spell";

export const SAVE_LABELS: Record<SaveKind, string> = {
  paralyzation: "Paralyzation, Poison & Death Magic",
  rod: "Rod, Staff & Wand",
  petrification: "Petrification & Polymorph",
  breath: "Breath Weapon",
  spell: "Spell",
};

/** Group order matches the classic character sheet layout. */
export const SAVE_ORDER: SaveKind[] = ["paralyzation", "rod", "petrification", "breath", "spell"];

export const SAVE_ABBREV: Record<SaveKind, string> = {
  paralyzation: "PPD",
  rod: "RSW",
  petrification: "PP",
  breath: "BW",
  spell: "Spell",
};

export interface AttackRoll {
  /** The d20 face. */
  natural: number;
  /** Natural roll + to-hit modifiers. */
  adjusted: number;
  /** Target number the adjusted roll must reach (AC subtraction included). */
  needed: number;
  hit: boolean;
  critical: boolean;
  fumble: boolean;
}

/** Attack roll: d20 + mods vs (THAC0 - AC). 1 and 20 are special. */
export function resolveAttack(
  d20: number,
  thac0: number,
  ac: number,
  toHitMods = 0,
): AttackRoll {
  const needed = thac0 - ac;
  const natural = d20;
  const adjusted = natural + toHitMods;
  if (natural === 1) return { natural, adjusted, needed, hit: false, critical: false, fumble: true };
  if (natural === 20) return { natural, adjusted, needed, hit: true, critical: true, fumble: false };
  const hit = adjusted >= needed;
  // A natural 20 plus a critical hit always lands; AC can theoretically be
  // better than THAC0 - 20, so guard that with a hard rule above.
  return { natural, adjusted, needed, hit, critical: false, fumble: false };
}

/** The classic "to hit" matrix, for the inspector tooltip. */
export function hitChancePercent(thac0: number, ac: number, toHitMods = 0): number {
  const needed = thac0 - ac;
  const low = Math.max(2, needed - toHitMods);
  const low20 = Math.min(20, Math.max(2, low));
  // natural 20 always hits, natural 1 always misses
  const hits = Math.max(0, 21 - low20);
  const withTwenty = Math.min(20, Math.max(0, hits)) ;
  return (withTwenty / 20) * 100;
}

/** Saving throws for a warrior-type at a given level (2e warrior table). */
export function warriorSaves(level: number): Record<SaveKind, number> {
  const l = Math.max(1, Math.min(21, level));
  // 2e warrior: paralyzation/poison/death, rod/staff/wand, petrification/polymorph,
  // breath weapon, spell.
  const table: Array<[number, number[]]> = [
    [2, [14, 16, 15, 17, 17]],
    [4, [13, 15, 14, 16, 16]],
    [6, [11, 13, 12, 13, 14]],
    [8, [10, 12, 11, 12, 13]],
    [10, [9, 11, 10, 11, 12]],
    [12, [8, 10, 9, 10, 11]],
    [14, [7, 9, 8, 9, 10]],
    [16, [6, 8, 7, 8, 9]],
    [18, [5, 7, 6, 7, 8]],
    [20, [4, 6, 5, 6, 7]],
    [999, [3, 5, 4, 5, 6]],
  ];
  const row = table.find(([max]) => l <= max)!;
  const [ppd, rsw, pp, bw, spell] = row[1];
  return { paralyzation: ppd, rod: rsw, petrification: pp, breath: bw, spell };
}

/** Saving throws for priests and rogues (2e shares one table). */
export function priestSaves(level: number): Record<SaveKind, number> {
  const l = Math.max(1, Math.min(21, level));
  const table: Array<[number, number[]]> = [
    [3, [10, 14, 13, 16, 15]],
    [6, [9, 13, 12, 15, 14]],
    [9, [7, 11, 10, 13, 12]],
    [12, [6, 10, 9, 12, 11]],
    [15, [5, 8, 7, 11, 10]],
    [18, [4, 6, 5, 10, 9]],
    [999, [2, 4, 3, 9, 8]],
  ];
  const row = table.find(([max]) => l <= max)!;
  const [ppd, rsw, pp, bw, spell] = row[1];
  return { paralyzation: ppd, rod: rsw, petrification: pp, breath: bw, spell };
}

/** Saving throws for wizards (2e mage table): strong vs spells, weak vs breath. */
export function mageSaves(level: number): Record<SaveKind, number> {
  const l = Math.max(1, Math.min(21, level));
  const table: Array<[number, number[]]> = [
    [5, [14, 11, 13, 16, 12]],
    [10, [13, 9, 11, 14, 10]],
    [15, [11, 7, 9, 11, 8]],
    [999, [8, 5, 7, 9, 6]],
  ];
  const row = table.find(([max]) => l <= max)!;
  const [ppd, rsw, pp, bw, spell] = row[1];
  return { paralyzation: ppd, rod: rsw, petrification: pp, breath: bw, spell };
}

/** THAC0 progression by class group. */
export function thac0For(level: number, group: "warrior" | "priest" | "rogue" | "mage"): number {
  const l = Math.max(1, Math.min(20, level));
  const rate = group === "warrior" ? 1 : group === "priest" ? 2 / 3 : 1 / 2;
  // 2e starts at 20 (21 for mages) and improves.
  const start = group === "mage" ? 21 : 20;
  // Round the improvement up: 2e mages/rogues drop every other level, priests 2 in 3.
  return Math.max(1, start - Math.ceil((l - 1) * rate - 0.0001));
}

/**
 * Ability score bonuses. 2e tables only step at 15+ for most stats; we use the
 * standard 3-25 band and clamp outside it.
 */
export interface AbilityMods {
  /** Damage adjustment (STR). */
  dmg: number;
  /** To-hit (STR). */
  toHit: number;
  /** Open doors style percentile, 1-100 (STR). */
  openDoors: number;
  /** Bend bars / lift gates, percent (STR). */
  bendBars: number;
  /** Extra HP per level (CON). */
  hpPerLevel: number;
  /** Resurrection survival percent (CON). */
  resSurvive: number;
  /** Reaction / armor adjustment (DEX). */
  acAdj: number;
  /** Ranged to-hit (DEX). */
  rangedToHit: number;
  /** Pick pockets / open locks style bonus (DEX). */
  dexSkill: number;
  /** Bonus spell slots and magic defence (INT / WIS). */
  loreBonus: number;
  /** Chance to learn spells (INT). */
  learnSpell: number;
  /** Bonus spells for priests (WIS). */
  priestBonus: number;
  /** Reaction adjustment from CHA. */
  reaction: number;
  /** Defensive adjustment from DEX (positive = better AC). */
  dodge: number;
}

function tbl(value: number, bands: Array<[number, number]>): number {
  // bands are [threshold, bonus], best applicable band wins
  let bonus = 0;
  for (const [min, b] of bands) if (value >= min) bonus = b;
  return bonus;
}

export function strengthMods(str: number): Pick<AbilityMods, "dmg" | "toHit" | "openDoors" | "bendBars"> {
  const s = Math.max(1, Math.min(25, str));
  const toHit = tbl(s, [[1, -3], [4, -2], [6, -1], [8, 0], [18, 1], [19, 3], [21, 4], [22, 4], [23, 5], [24, 6], [25, 7]]);
  const dmg = tbl(s, [[1, -2], [6, -1], [8, 0], [16, 1], [18, 2], [19, 7], [21, 8], [23, 9], [24, 11], [25, 14]]);
  const openDoors = tbl(s, [[1, 2], [4, 3], [6, 4], [8, 5], [9, 6], [13, 7], [17, 8], [18, 9], [19, 16], [20, 17], [21, 18], [22, 20], [23, 25], [24, 30], [25, 35]]);
  const bendBars = tbl(s, [[1, 1], [4, 2], [6, 3], [8, 4], [9, 5], [13, 6], [17, 7], [18, 8], [19, 50], [20, 60], [21, 70], [22, 80], [23, 90], [24, 95], [25, 99]]);
  return { dmg, toHit, openDoors, bendBars };
}

export function conMods(con: number): Pick<AbilityMods, "hpPerLevel" | "resSurvive"> {
  const c = Math.max(1, Math.min(25, con));
  const hpPerLevel = tbl(c, [[1, -2], [2, -2], [4, -1], [6, -1], [8, 0], [15, 1], [17, 2], [19, 2], [20, 2], [21, 2], [22, 2], [23, 2], [24, 2], [25, 2]]);
  // in 2e only fighters benefit past 18; everyone else caps at +2
  const resSurvive = tbl(c, [[1, 35], [4, 40], [7, 45], [10, 55], [13, 65], [15, 70], [18, 90], [19, 95], [20, 96], [21, 97], [22, 98], [23, 99], [25, 100]]);
  return { hpPerLevel, resSurvive };
}

export function dexMods(dex: number): Pick<AbilityMods, "acAdj" | "rangedToHit" | "dexSkill"> {
  const d = Math.max(1, Math.min(25, dex));
  const acAdj = tbl(d, [[1, 5], [4, 4], [6, 3], [7, 2], [10, 1], [14, 0], [16, -1], [18, -2], [20, -3], [21, -4], [23, -5], [25, -6]]);
  const rangedToHit = tbl(d, [[1, -3], [4, -2], [6, -1], [8, 0], [16, 1], [17, 2], [18, 2], [19, 3], [20, 3], [21, 4], [22, 4], [23, 4], [24, 5], [25, 5]]);
  const dexSkill = tbl(d, [[1, -4], [4, -3], [6, -2], [8, -1], [14, 0], [15, 0], [16, 1], [18, 2], [19, 3], [20, 3], [21, 4], [22, 4], [23, 5], [25, 6]]);
  return { acAdj, rangedToHit, dexSkill };
}

export function intMods(int: number): Pick<AbilityMods, "loreBonus" | "learnSpell"> {
  const i = Math.max(1, Math.min(25, int));
  return {
    loreBonus: tbl(i, [[19, 7], [18, 4], [17, 3], [16, 2], [15, 1], [9, 0], [8, -1], [4, -2]]),
    learnSpell: tbl(i, [[1, 30], [4, 35], [6, 40], [8, 45], [9, 50], [10, 55], [11, 60], [12, 65], [13, 70], [14, 75], [15, 80], [16, 85], [17, 90], [18, 95], [19, 96], [20, 98], [22, 99], [25, 100]]),
  };
}

export function wisMods(wis: number): Pick<AbilityMods, "priestBonus" | "loreBonus"> {
  const w = Math.max(1, Math.min(25, wis));
  return {
    priestBonus: tbl(w, [[1, 0], [13, 0], [14, 1], [15, 2], [16, 3], [18, 4], [19, 5], [21, 6], [24, 7]]),
    loreBonus: tbl(w, [[1, -2], [4, -1], [9, 0], [12, 1], [14, 2], [16, 3], [17, 4], [19, 5], [21, 6]]),
  };
}

export function chaMods(cha: number): Pick<AbilityMods, "reaction"> {
  const c = Math.max(1, Math.min(25, cha));
  return { reaction: tbl(c, [[1, -4], [4, -3], [6, -2], [9, -1], [13, 0], [16, 1], [18, 2], [19, 3], [21, 4], [22, 5], [24, 6], [25, 7]]) };
}

/** Combined ability modifiers. */
export function abilityMods(stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number }): AbilityMods {
  const dex = dexMods(stats.dex);
  return {
    ...strengthMods(stats.str),
    dodge: -dex.acAdj,
    ...conMods(stats.con),
    ...dexMods(stats.dex),
    ...intMods(stats.int),
    ...wisMods(stats.wis),
    ...chaMods(stats.cha),
  };
}
