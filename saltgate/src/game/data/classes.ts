import type { ClassGroup, ClassId, RaceId } from "../types";

export interface ClassDef {
  id: ClassId;
  name: string;
  group: ClassGroup;
  hitDie: number;
  /** 2e style XP thresholds for levels 1..10. */
  xpTable: number[];
  /** Primary abilities. */
  prime: Array<"str" | "dex" | "con" | "int" | "wis" | "cha">;
  /** Ability minimums. */
  minAbilities: Partial<Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>>;
  /** Weapon proficiency slots at level 1, and one every N levels after. */
  weaponSlots: number;
  weaponSlotsPerLevels: number;
  /** Non-weapon proficiency slots. */
  skillSlots: number;
  /** Allowed weapon classes. */
  weapons: string[];
  /** Can use any armour. */
  heavyArmor: boolean;
  shield: boolean;
  /** Spell casting. */
  caster?: "arcane" | "divine";
  /** Max spell level known at character level (index 0 = level 1). */
  maxSpellLevel?: number;
  /** Spell slots by character level: slots[characterLevel-1][spellLevel-1]. */
  slots?: number[][];
  /** Bonus spells per day from high WIS/INT. */
  bonusSlots?: boolean;
  /** Turn undead. */
  turnUndead?: boolean;
  /** Backstab multiplier by level (2e thief). */
  backstab?: number[];
  /** Thief skill base values. */
  thiefSkills?: Record<string, number>;
  blurb: string;
  /** Starting equipment item ids. */
  startItems: string[];
  startingGold: number;
  /** Alignment restrictions. */
  alignments?: string[];
  /** Races allowed (empty = all). */
  races?: RaceId[];
}

const wizSlots: number[][] = [
  // char level 1..10 -> slots for spell levels 1..5
  [1, 0, 0, 0, 0],
  [2, 0, 0, 0, 0],
  [2, 1, 0, 0, 0],
  [3, 2, 0, 0, 0],
  [4, 2, 1, 0, 0],
  [4, 2, 2, 0, 0],
  [4, 3, 2, 1, 0],
  [4, 3, 2, 2, 0],
  [4, 3, 3, 2, 1],
  [4, 4, 3, 2, 2],
];

const priestSlots: number[][] = [
  [1, 0, 0, 0, 0],
  [2, 0, 0, 0, 0],
  [2, 1, 0, 0, 0],
  [3, 2, 0, 0, 0],
  [3, 3, 1, 0, 0],
  [3, 3, 2, 0, 0],
  [3, 3, 2, 1, 0],
  [3, 3, 3, 2, 0],
  [4, 3, 3, 2, 1],
  [4, 4, 3, 3, 1],
];

export const CLASSES: Record<ClassId, ClassDef> = {
  fighter: {
    id: "fighter",
    name: "Fighter",
    group: "warrior",
    hitDie: 10,
    xpTable: [0, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000],
    prime: ["str", "con"],
    minAbilities: { str: 9, con: 9 },
    weaponSlots: 4,
    weaponSlotsPerLevels: 3,
    skillSlots: 3,
    weapons: ["large sword", "small sword", "axe", "blunt", "polearm", "bow", "crossbow", "dagger", "spear", "hammer", "mace", "flail", "katana", "two-handed sword", "sling"],
    heavyArmor: true,
    shield: true,
    blurb: "A master of steel. The most weapon proficiencies, the most hit points, and the only class that specialises.",
    startItems: ["long_sword", "chain_mail", "medium_shield", "helm_iron", "potion_heal"],
    startingGold: 120,
  },
  paladin: {
    id: "paladin",
    name: "Paladin",
    group: "warrior",
    hitDie: 10,
    xpTable: [0, 2250, 4500, 9000, 18000, 36000, 75000, 150000, 300000, 600000],
    prime: ["str", "con", "cha"],
    minAbilities: { str: 12, con: 9, wis: 13, cha: 17 },
    weaponSlots: 3,
    weaponSlotsPerLevels: 3,
    skillSlots: 3,
    weapons: ["large sword", "small sword", "axe", "blunt", "polearm", "bow", "crossbow", "dagger", "spear", "hammer", "mace", "two-handed sword"],
    heavyArmor: true,
    shield: true,
    caster: "divine",
    maxSpellLevel: 4,
    slots: priestSlots.map((row) => row.map((n, i) => (i === 0 && n > 0 ? Math.max(0, n - 1) : n))),
    bonusSlots: false,
    turnUndead: true,
    blurb: "A holy warrior. Lay on hands, immunity to disease, and a small gift for divine magic at higher levels.",
    startItems: ["long_sword", "chain_mail", "medium_shield", "helm_iron", "potion_heal"],
    startingGold: 110,
    alignments: ["lawful good"],
    races: ["human"],
  },
  ranger: {
    id: "ranger",
    name: "Ranger",
    group: "warrior",
    hitDie: 10,
    xpTable: [0, 2250, 4500, 9000, 18000, 36000, 75000, 150000, 300000, 600000],
    prime: ["str", "dex", "con"],
    minAbilities: { str: 13, dex: 13, con: 14, wis: 14 },
    weaponSlots: 3,
    weaponSlotsPerLevels: 3,
    skillSlots: 3,
    weapons: ["large sword", "small sword", "axe", "blunt", "polearm", "bow", "dagger", "spear", "two-handed sword"],
    heavyArmor: true,
    shield: true,
    caster: "divine",
    maxSpellLevel: 3,
    slots: priestSlots.map((row) => row.map((n, i) => (i === 0 && n > 0 ? Math.max(0, n - 1) : n))),
    bonusSlots: false,
    blurb: "A hunter of the wild. Tracks, stealths, and gains a pair of blades as easily as a bow.",
    startItems: ["long_bow", "short_sword", "leather_armor", "helm_leather", "potion_heal"],
    startingGold: 100,
    alignments: ["lawful good", "neutral good", "chaotic good", "lawful neutral", "true neutral", "chaotic neutral"],
    races: ["human", "elf", "halfElf"],
  },
  cleric: {
    id: "cleric",
    name: "Cleric",
    group: "priest",
    hitDie: 8,
    xpTable: [0, 1500, 3000, 6000, 13000, 27500, 55000, 110000, 225000, 450000],
    prime: ["wis", "con"],
    minAbilities: { wis: 9 },
    weaponSlots: 2,
    weaponSlotsPerLevels: 4,
    skillSlots: 4,
    weapons: ["blunt", "mace", "hammer", "club", "staff", "flail", "sling", "spear"],
    heavyArmor: true,
    shield: true,
    caster: "divine",
    maxSpellLevel: 5,
    slots: priestSlots,
    bonusSlots: true,
    turnUndead: true,
    blurb: "The voice of the Salt Mother. Heals, blesses, and can turn the restless dead.",
    startItems: ["mace", "chain_mail", "medium_shield", "helm_iron", "potion_heal", "holy_symbol"],
    startingGold: 100,
  },
  druid: {
    id: "druid",
    name: "Druid",
    group: "priest",
    hitDie: 8,
    xpTable: [0, 2000, 4000, 7500, 12500, 20000, 35000, 60000, 90000, 125000],
    prime: ["wis", "cha"],
    minAbilities: { wis: 12, cha: 15 },
    weaponSlots: 2,
    weaponSlotsPerLevels: 4,
    skillSlots: 4,
    weapons: ["blunt", "club", "staff", "sling", "spear", "dagger", "axe"],
    heavyArmor: false,
    shield: true,
    caster: "divine",
    maxSpellLevel: 5,
    slots: priestSlots,
    bonusSlots: true,
    blurb: "A keeper of old growth. Nature's magic: entangle, barkskin, and storms yet to come.",
    startItems: ["quarterstaff", "leather_armor", "sling", "helm_leather"],
    startingGold: 90,
    alignments: ["neutral good", "lawful neutral", "true neutral", "chaotic neutral", "neutral evil"],
  },
  thief: {
    id: "thief",
    name: "Thief",
    group: "rogue",
    hitDie: 6,
    xpTable: [0, 1250, 2500, 5000, 10000, 20000, 40000, 70000, 110000, 160000],
    prime: ["dex"],
    minAbilities: { dex: 9 },
    weaponSlots: 2,
    weaponSlotsPerLevels: 4,
    skillSlots: 3,
    weapons: ["small sword", "dagger", "bow", "crossbow", "club", "staff", "sling", "spear"],
    heavyArmor: false,
    shield: true,
    backstab: [1, 2, 2, 2, 3, 3, 3, 4, 4, 4],
    thiefSkills: {
      "Pick Pockets": 15,
      "Open Locks": 10,
      "Find Traps": 5,
      "Move Silently": 10,
      "Hide in Shadows": 5,
      "Detect Noise": 15,
      "Climb Walls": 60,
      "Read Languages": 0,
    },
    blurb: "Locks, pockets, and the perfect angle of a dagger. The only class that can disarm traps or backstab.",
    startItems: ["short_sword", "dagger", "leather_armor", "thieves_tools", "potion_heal"],
    startingGold: 80,
  },
  bard: {
    id: "bard",
    name: "Bard",
    group: "rogue",
    hitDie: 6,
    xpTable: [0, 1250, 2500, 5000, 10000, 20000, 40000, 70000, 110000, 160000],
    prime: ["dex", "cha"],
    minAbilities: { dex: 12, int: 13, cha: 15 },
    weaponSlots: 2,
    weaponSlotsPerLevels: 4,
    skillSlots: 4,
    weapons: ["small sword", "dagger", "bow", "crossbow", "club", "staff", "sling", "spear"],
    heavyArmor: false,
    shield: true,
    caster: "arcane",
    maxSpellLevel: 4,
    slots: [
      [0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0],
      [2, 0, 0, 0, 0],
      [2, 1, 0, 0, 0],
      [3, 1, 0, 0, 0],
      [3, 2, 0, 0, 0],
      [3, 2, 1, 0, 0],
      [3, 3, 1, 0, 0],
      [3, 3, 2, 1, 0],
      [3, 3, 2, 2, 0],
    ],
    bonusSlots: false,
    thiefSkills: {
      "Pick Pockets": 20,
      "Open Locks": 5,
      "Find Traps": 5,
      "Move Silently": 10,
      "Hide in Shadows": 5,
      "Detect Noise": 20,
      "Climb Walls": 50,
      "Read Languages": 10,
    },
    blurb: "Half rogue, half mage, all charm. Sings a rallying song, picks locks, and knows a little of everything.",
    startItems: ["short_sword", "leather_armor", "lute", "potion_heal"],
    startingGold: 85,
    alignments: ["neutral good", "chaotic good", "lawful neutral", "true neutral", "chaotic neutral", "neutral evil"],
  },
  mage: {
    id: "mage",
    name: "Mage",
    group: "mage",
    hitDie: 4,
    xpTable: [0, 2500, 5000, 10000, 20000, 40000, 60000, 90000, 135000, 250000],
    prime: ["int"],
    minAbilities: { int: 9 },
    weaponSlots: 1,
    weaponSlotsPerLevels: 6,
    skillSlots: 3,
    weapons: ["dagger", "staff", "dart", "sling"],
    heavyArmor: false,
    shield: false,
    caster: "arcane",
    maxSpellLevel: 5,
    slots: wizSlots,
    bonusSlots: true,
    blurb: "One good spell can end a fight. Fragile, precise, and utterly indispensable past the second level of any dungeon.",
    startItems: ["quarterstaff", "dagger", "robe", "spellbook", "potion_heal"],
    startingGold: 70,
  },
};

export const CLASS_ORDER: ClassId[] = ["fighter", "paladin", "ranger", "cleric", "druid", "thief", "bard", "mage"];

export const CLASS_GROUP_LABEL: Record<ClassGroup, string> = {
  warrior: "Warrior",
  priest: "Priest",
  rogue: "Rogue",
  mage: "Mage",
};

export function thac0For(level: number, group: ClassGroup): number {
  const l = Math.max(1, Math.min(20, level));
  const rate = group === "warrior" ? 1 : group === "priest" ? 2 / 3 : 0.5;
  const start = group === "mage" ? 21 : 20;
  return Math.max(1, start - Math.floor((l - 1) * rate + 1e-6));
}

export function xpForLevel(cls: ClassId, level: number): number {
  const table = CLASSES[cls].xpTable;
  return table[Math.max(0, Math.min(table.length - 1, level - 1))];
}

export function levelForXp(cls: ClassId, xp: number): number {
  const table = CLASSES[cls].xpTable;
  let level = 1;
  for (let i = 0; i < table.length; i++) if (xp >= table[i]) level = i + 1;
  return level;
}

export function spellSlotsFor(cls: ClassId, level: number, bonus: number[] = []): number[] {
  const def = CLASSES[cls];
  const row = def.slots?.[Math.max(0, Math.min(def.slots.length - 1, level - 1))] ?? [];
  return row.map((n, i) => n + (def.bonusSlots ? (bonus[i] ?? 0) : 0));
}
