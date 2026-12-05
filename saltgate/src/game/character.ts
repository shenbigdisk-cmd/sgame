import { CLASSES, levelForXp, spellSlotsFor, thac0For, xpForLevel } from "./data/classes";
import { ITEMS, itemDef } from "./data/items";
import { RACES } from "./data/races";
import { abilityMods, mageSaves, priestSaves, warriorSaves, type AbilityMods } from "./rules";
import type {
  AbilityKey,
  AbilityScores,
  ActiveEffect,
  Alignment,
  ClassId,
  Creature,
  ItemDef,
  ItemSlot,
  RaceId,
  SaveKind,
  WeaponProfile,
} from "./types";

export const ABILITY_KEYS: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];
export const ABILITY_LABEL: Record<AbilityKey, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

let uidCounter = 1;
export function uid(prefix = "it"): string {
  return `${prefix}-${(uidCounter++).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function classGroupOf(cls: ClassId) {
  return CLASSES[cls].group;
}

/* --------------------------------------------------------------- creation */

export interface CreateOptions {
  name: string;
  title?: string;
  race: RaceId;
  cls: ClassId;
  abilities: AbilityScores;
  alignment?: Alignment;
  portrait?: string;
  model?: string;
  level?: number;
  team?: Creature["team"];
  x?: number;
  y?: number;
  hpRolls?: number[];
  equipment?: string[];
  inventory?: string[];
  gold?: number;
  id?: string;
}

function rollHp(cls: ClassId, con: number, level: number, rolls?: number[]): number {
  const die = CLASSES[cls].hitDie;
  const mod = abilityMods({ str: 10, dex: 10, con, int: 10, wis: 10, cha: 10 }).hpPerLevel;
  let hp = 0;
  for (let i = 0; i < level; i++) {
    // level 1 always takes the maximum, as at every table that ever mattered
    const roll = rolls?.[i] ?? (i === 0 ? die : 1 + Math.floor(Math.random() * die));
    hp += Math.max(1, roll + mod);
  }
  return hp;
}

export function equipmentFromIds(ids: string[]): { equipment: Partial<Record<ItemSlot, string>>; inventory: Creature["inventory"] } {
  const equipment: Partial<Record<ItemSlot, string>> = {};
  const inventory: Creature["inventory"] = [];
  for (const id of ids) {
    const def = ITEMS[id];
    if (!def) continue;
    const inv = { uid: uid("eq"), defId: id, qty: 1, identified: true, charges: def.charges };
    inventory.push(inv);
    const slotFree = !equipment[def.slot];
    // two-handed weapons and shields exclude each other
    const conflicts = (def.twoHanded && equipment.shield) || (def.slot === "shield" && !!equipment.weapon && !!itemDef(inventory.find((i) => i.uid === equipment.weapon)?.defId ?? "")?.twoHanded);
    if (slotFree && !conflicts) equipment[def.slot] = inv.uid;
  }
  return { equipment, inventory: dedupeInventory(inventory) };
}

function dedupeInventory(inv: Creature["inventory"]): Creature["inventory"] {
  // distinct uids, but stack same stackable defs into one entry
  const out: Creature["inventory"] = [];
  for (const item of inv) {
    const def = itemDef(item.defId);
    if (def?.stackable) {
      const existing = out.find((i) => i.defId === item.defId);
      if (existing) {
        existing.qty += item.qty;
        continue;
      }
    }
    out.push(item);
  }
  return out;
}

export function createCreature(opts: CreateOptions): Creature {
  const clsDef = CLASSES[opts.cls];
  const race = RACES[opts.race];
  const level = opts.level ?? 1;
  const abilities: AbilityScores = { ...opts.abilities };
  for (const key of ABILITY_KEYS) {
    abilities[key] = Math.max(1, Math.min(25, abilities[key] + (race.adjust[key] ?? 0)));
  }
  const saves =
    clsDef.group === "warrior" ? warriorSaves(level) : clsDef.group === "mage" ? mageSaves(level) : priestSaves(level);
  const withRaceSaves = { ...saves } as Record<SaveKind, number>;
  for (const [k, v] of Object.entries(race.saveBonus ?? {})) {
    withRaceSaves[k as SaveKind] -= v;
  }
  const hpMax = Math.max(1, rollHp(opts.cls, abilities.con, level, opts.hpRolls));
  const startIds = opts.equipment ?? clsDef.startItems;
  const equip = equipmentFromIds([...startIds, ...(opts.inventory ?? [])]);
  if (opts.level && opts.equipment === undefined) {
    // levelled NPCs start with the class kit only
  }
  const creature: Creature = {
    id: opts.id ?? uid("cr"),
    name: opts.name,
    title: opts.title,
    portrait: opts.portrait ?? defaultPortrait(opts.cls, opts.race),
    model: opts.model ?? defaultModel(opts.cls, opts.race),
    team: opts.team ?? "party",
    race: opts.race,
    cls: opts.cls,
    level,
    xp: opts.level ? xpForLevel(opts.cls, opts.level) : 0,
    abilities,
    alignment: opts.alignment ?? "true neutral",
    hp: hpMax,
    hpMax,
    ac: 10,
    thac0: thac0For(level, clsDef.group),
    saves: withRaceSaves,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    facing: 0,
    radius: 0.34 * race.scale,
    speed: 2.2 + (abilities.dex >= 16 ? 0.25 : 0),
    effects: [],
    proficiencies: {},
    equipment: equip.equipment,
    inventory: equip.inventory,
    gold: opts.gold ?? 0,
    known: [],
    memorised: [],
    slots: { max: [], used: [] },
    skills: clsDef.thiefSkills ? { ...clsDef.thiefSkills } : undefined,
    nextAttackAt: 0,
    nextCastAt: 0,
  };
  if (clsDef.caster) {
    creature.slots = {
      max: spellSlotsFor(opts.cls, level),
      used: spellSlotsFor(opts.cls, level).map(() => 0),
    };
    creature.memorised = creature.slots.max.map((n) => Array(n).fill(""));
  }
  creature.ac = computeAc(creature).total;
  return creature;
}

/** Give a class its starting proficiencies based on the weapon it carries. */
export function seedProficiencies(c: Creature): void {
  const def = CLASSES[c.cls];
  // warriors may specialise (two slots for one weapon class), everyone else is proficient
  const canSpecialise = def.group === "warrior";
  const weapons = [...new Set(
    c.inventory
      .map((i) => itemDef(i.defId))
      .filter((d): d is ItemDef => !!d?.weapon)
      .map((d) => d.weapon!.cls),
  )];
  c.proficiencies = {};
  if (!weapons.length) return;
  c.proficiencies[weapons[0]] = canSpecialise ? 2 : 1;
  for (const w of weapons.slice(1)) c.proficiencies[w] = 1;
}

function defaultPortrait(cls: ClassId, race: RaceId): string {
  return `${race}_${cls}`;
}
function defaultModel(cls: ClassId, race: RaceId): string {
  return `${race}_${cls}`;
}

/* ------------------------------------------------------------- derivation */

export interface AcResult {
  total: number;
  base: number;
  fromArmor: number;
  fromShield: number;
  fromDex: number;
  fromItems: number;
  vs?: Record<string, number>;
}

export function equippedDefs(c: Creature): ItemDef[] {
  return Object.values(c.equipment)
    .map((id) => (id ? c.inventory.find((i) => i.uid === id) : undefined))
    .filter((i): i is NonNullable<typeof i> => !!i)
    .map((i) => itemDef(i.defId))
    .filter((d): d is ItemDef => !!d);
}

export function weaponItem(c: Creature): { def: ItemDef; inv: Creature["inventory"][number] } | undefined {
  const slot = c.equipment.weapon;
  if (!slot) return undefined;
  const inv = c.inventory.find((i) => i.uid === slot);
  if (!inv) return undefined;
  const def = itemDef(inv.defId);
  if (!def) return undefined;
  return { def, inv };
}

export function hasShield(c: Creature): boolean {
  return !!c.equipment.shield;
}

export function activeEffect(c: Creature, id: ActiveEffect["id"]): ActiveEffect | undefined {
  return c.effects.find((e) => e.id === id);
}

export function hasEffect(c: Creature, id: ActiveEffect["id"]): boolean {
  return c.effects.some((e) => e.id === id);
}

/** Full AC, including shield, dexterity and item bonuses. */
export function computeAc(c: Creature): AcResult {
  const base = 10;
  const armor = c.equipment.armor ? c.inventory.find((i) => i.uid === c.equipment.armor) : undefined;
  const armorDef = armor ? itemDef(armor.defId) : undefined;
  const armorBase = armorDef?.armor?.base ?? 10;
  const dex = abilityMods(c.abilities).dodge;
  const maxDex = armorDef?.armor?.maxDex ?? 99;
  const fromDex = Math.max(dex, -maxDex);
  // Shield: 1 or 2 points
  let fromShield = 0;
  if (!weaponItem(c)?.def.twoHanded && c.equipment.shield) {
    const s = c.inventory.find((i) => i.uid === c.equipment.shield);
    const sd = s ? itemDef(s.defId) : undefined;
    fromShield = sd?.armor?.base ?? 1;
  }
  let fromItems = 0;
  for (const d of equippedDefs(c)) {
    fromItems -= d.magic ?? 0;
    if (d.grants?.includes("shieldOfFaith")) fromItems -= 1;
  }
  if (hasEffect(c, "shield")) fromItems -= 4;
  if (hasEffect(c, "armorOfFaith")) fromItems -= 1;
  if (hasEffect(c, "barkskin")) fromItems -= 2;
  if (hasEffect(c, "protectionFromEvil")) fromItems -= 2;
  const total = armorBase + fromDex - fromShield + fromItems;
  const result: AcResult = {
    total,
    base,
    fromArmor: armorBase - base,
    fromShield,
    fromDex,
    fromItems,
  };
  return result;
}

/** Per-type AC, used by the combat maths for armour-vs-weapon adjustments. */
export function acAgainst(c: Creature, dmgType: string): number {
  const res = computeAc(c);
  let ac = res.total;
  const armor = c.equipment.armor ? c.inventory.find((i) => i.uid === c.equipment.armor) : undefined;
  const armorDef = armor ? itemDef(armor.defId) : undefined;
  const adj = armorDef?.armor?.vs?.[dmgType as keyof typeof armorDef.armor.vs];
  if (typeof adj === "number") ac += adj;
  return ac;
}

/** Best magic plus of anything equipped (weapon counts once). */
export function magicBonusOf(c: Creature): number {
  let best = 0;
  for (const d of equippedDefs(c)) best = Math.max(best, d.magic ?? 0);
  const w = weaponItem(c);
  if (w) best = Math.max(best, w.def.magic ?? 0);
  return best;
}

/** To-hit modifier from Strength (melee) or Dexterity (ranged) and proficiency. */
export function attackBonuses(c: Creature, weapon: WeaponProfile | undefined): { toHit: number; dmg: number; ac: number } {
  const mods = abilityMods(c.abilities);
  const ranged = weapon?.kind === "ranged";
  const thrown = weapon?.kind === "thrown";
  let toHit = ranged || thrown ? mods.rangedToHit : mods.toHit;
  let dmg = thrown ? mods.toHit : mods.dmg;
  if (ranged) dmg = 0;
  const prof = weapon ? (c.proficiencies[weapon.cls] ?? 0) : 0;
  toHit += prof >= 2 ? 2 : prof >= 1 ? 0 : -2;
  if (prof >= 2) dmg += 2;
  if (hasEffect(c, "bless")) toHit += 1;
  if (hasEffect(c, "prayer")) toHit += 1;
  if (hasEffect(c, "strength")) {
    toHit += 2;
    dmg += 5;
  }
  if (hasEffect(c, "heroism")) {
    toHit += 1;
    dmg += 1;
  }
  if (hasEffect(c, "blind")) toHit -= 4;
  if (hasEffect(c, "fatigue")) toHit -= 1;
  toHit += magicBonusOf(c);
  dmg += magicBonusOf(c);
  return { toHit: Math.round(toHit), dmg: Math.round(dmg), ac: mods.dodge };
}

/** Effective THAC0 (lower is better). */
export function attackThac0(c: Creature, weapon?: WeaponProfile): number {
  let thac0 = thac0For(c.level, CLASSES[c.cls].group);
  // Weapon specialisation and magic weapons
  const w = weaponItem(c);
  const magic = weapon?.kind === w?.def.weapon?.kind ? w?.def.magic ?? 0 : 0;
  thac0 -= magic;
  thac0 -= c.proficiencies[weapon?.cls ?? ""] === 2 ? 1 : 0;
  return thac0;
}

export function saveBonusFor(c: Creature, _kind: SaveKind): number {
  let bonus = 0;
  for (const d of equippedDefs(c)) bonus += d.saveBonus ?? 0;
  if (hasEffect(c, "protectionFromEvil")) bonus += 2;
  if (hasEffect(c, "magicResist")) bonus += 1;
  if (hasEffect(c, "armorOfFaith")) bonus += 1;
  return bonus;
}

export function savingThrow(c: Creature, kind: SaveKind, mod = 0): { need: number; bonus: number } {
  const base = c.saves[kind];
  const bonus = saveBonusFor(c, kind) - mod;
  return { need: base, bonus };
}

/** Effective ability score including item bonuses. */
export function effectiveAbilities(c: Creature): AbilityScores {
  const out = { ...c.abilities };
  for (const d of equippedDefs(c)) {
    for (const [k, v] of Object.entries(d.abilityBonus ?? {})) {
      out[k as AbilityKey] += v ?? 0;
    }
  }
  if (hasEffect(c, "strength")) out.str = Math.max(out.str, 19);
  return out;
}

export function effectiveMods(c: Creature): AbilityMods {
  return abilityMods(effectiveAbilities(c));
}

export function xpToNext(c: Creature): { current: number; next: number; progress: number } {
  const currentBase = xpForLevel(c.cls, c.level);
  const next = xpForLevel(c.cls, Math.min(c.level + 1, CLASSES[c.cls].xpTable.length));
  const progress = next > currentBase ? Math.min(1, (c.xp - currentBase) / (next - currentBase)) : 1;
  return { current: c.xp - currentBase, next: next - currentBase, progress };
}

export function levelUp(c: Creature): void {
  const cls = CLASSES[c.cls];
  const newLevel = levelForXp(c.cls, c.xp);
  if (newLevel <= c.level) return;
  const mod = abilityMods(c.abilities).hpPerLevel;
  while (c.level < newLevel) {
    c.level += 1;
    const gain = Math.max(1, 1 + Math.floor(Math.random() * cls.hitDie) + mod);
    c.hpMax += gain;
    c.hp += gain;
    c.thac0 = thac0For(c.level, cls.group);
    const saves =
      cls.group === "warrior" ? warriorSaves(c.level) : cls.group === "mage" ? mageSaves(c.level) : priestSaves(c.level);
    for (const [k, v] of Object.entries(RACES[c.race].saveBonus ?? {})) {
      saves[k as SaveKind] -= v;
    }
    c.saves = saves;
    if (cls.caster) {
      c.slots.max = spellSlotsFor(c.cls, c.level);
      c.slots.used = c.slots.max.map((_, i) => Math.min(c.slots.used[i] ?? 0, c.slots.max[i]));
      while (c.memorised.length < c.slots.max.length) c.memorised.push([]);
    }
  }
}

/** Total encumbrance in pounds. */
export function carryWeight(c: Creature): number {
  return c.inventory.reduce((sum, i) => sum + (itemDef(i.defId)?.weight ?? 0) * i.qty, 0);
}

/** The classic 2e movement bands; returns a speed multiplier. */
export function encumbranceFactor(c: Creature): number {
  const str = c.abilities.str;
  const light = 20 + str * 2;
  const weight = carryWeight(c);
  if (weight <= light) return 1;
  if (weight <= light * 1.5) return 0.85;
  if (weight <= light * 2) return 0.7;
  if (weight <= light * 2.5) return 0.55;
  return 0.45;
}

export function addItem(c: Creature, defId: string, qty = 1, identified = true): Creature["inventory"][number] | undefined {
  const def = itemDef(defId);
  if (!def) return undefined;
  if (def.stackable) {
    const existing = c.inventory.find((i) => i.defId === defId);
    if (existing) {
      existing.qty += qty;
      return existing;
    }
  }
  const inv = { uid: uid("it"), defId, qty, identified, charges: def.charges };
  c.inventory.push(inv);
  return inv;
}

export function removeItem(c: Creature, uidValue: string, qty = 1): void {
  const idx = c.inventory.findIndex((i) => i.uid === uidValue);
  if (idx < 0) return;
  const item = c.inventory[idx];
  item.qty -= qty;
  if (item.qty <= 0) {
    for (const slot of Object.keys(c.equipment) as ItemSlot[]) {
      if (c.equipment[slot] === uidValue) delete c.equipment[slot];
    }
    c.inventory.splice(idx, 1);
  }
}

export function equip(c: Creature, uidValue: string): boolean {
  const inv = c.inventory.find((i) => i.uid === uidValue);
  if (!inv) return false;
  const def = itemDef(inv.defId);
  if (!def) return false;
  if (def.classes && !def.classes.includes(c.cls)) return false;
  if (def.twoHanded || def.weapon?.hands === 2) {
    delete c.equipment.shield;
  }
  if (def.slot === "shield" && weaponItem(c)?.def.twoHanded) return false;
  c.equipment[def.slot] = uidValue;
  c.ac = computeAc(c).total;
  return true;
}

export function unequip(c: Creature, slot: ItemSlot): void {
  delete c.equipment[slot];
  c.ac = computeAc(c).total;
}

/** Creature attack speed in rounds derived from weapon speed factor and haste/etc. */
export function attacksPerRound(c: Creature): number {
  const w = weaponItem(c)?.def.weapon;
  let apr = 1;
  if (w?.kind === "ranged" && w.rate && w.rate > 1) apr = w.rate;
  if (c.level >= 7 && CLASSES[c.cls].group === "warrior") apr += 0.5;
  if (c.level >= 13 && CLASSES[c.cls].group === "warrior") apr += 0.5;
  if (hasEffect(c, "haste")) apr *= 2;
  if (hasEffect(c, "slow")) apr /= 2;
  if (c.proficiencies[w?.cls ?? ""] === 2) apr += 0.5;
  return Math.max(0.5, Math.min(5, apr));
}

/** Speed factor in seconds between attacks. One round = 6 seconds. */
export function attackInterval(c: Creature): number {
  const w = weaponItem(c)?.def.weapon;
  const sf = w?.speed ?? 5;
  const base = 6 / attacksPerRound(c);
  // heavy weapons swing a touch slower, daggers a touch faster
  return Math.max(0.6, base * (0.7 + sf / 18));
}

export function displayAc(c: Creature): number {
  return acAgainst(c, "slashing");
}

export function abilitySummary(c: Creature): string {
  return ABILITY_KEYS.map((k) => `${k.toUpperCase()} ${c.abilities[k]}`).join("  ");
}
