import type { AbilityScores, RaceId } from "../types";
import type { SaveKind } from "../rules";

export interface RaceDef {
  id: RaceId;
  name: string;
  /** Ability adjustments applied after rolling. */
  adjust: Partial<AbilityScores>;
  /** Allowed classes (2e multiclass restrictions ignored; single class only). */
  classes: string[];
  /** Level caps by class (undefined = unlimited). */
  levelCaps?: Partial<Record<string, number>>;
  /** Saving throw bonuses. */
  saveBonus?: Partial<Record<SaveKind, number>>;
  /** Infravision / darkvision. */
  infravision: boolean;
  blurb: string;
  /** Model scale. */
  scale: number;
}

export const RACES: Record<RaceId, RaceDef> = {
  human: {
    id: "human",
    name: "Human",
    adjust: {},
    classes: ["fighter", "paladin", "ranger", "cleric", "druid", "thief", "bard", "mage"],
    infravision: false,
    blurb: "No caps, no limits, no infravision. Humans may master any calling in the Realms of Salt.",
    scale: 1,
  },
  elf: {
    id: "elf",
    name: "Elf",
    adjust: { dex: 1, con: -1 },
    classes: ["fighter", "ranger", "cleric", "thief", "bard", "mage"],
    infravision: true,
    saveBonus: { spell: 1 },
    blurb: "Graceful and long-lived. +1 DEX, -1 CON, infravision, and a natural resistance to enchantments.",
    scale: 0.96,
  },
  halfElf: {
    id: "halfElf",
    name: "Half-Elf",
    adjust: {},
    classes: ["fighter", "ranger", "cleric", "druid", "thief", "bard", "mage"],
    infravision: true,
    saveBonus: { spell: 1 },
    blurb: "At home in two worlds. Broader class choices than a full elf, with infravision besides.",
    scale: 0.98,
  },
  dwarf: {
    id: "dwarf",
    name: "Dwarf",
    adjust: { con: 1, cha: -1 },
    classes: ["fighter", "cleric", "thief"],
    infravision: true,
    saveBonus: { rod: 1, spell: 1, paralyzation: 1 },
    blurb: "Stone-tough. +1 CON, -1 CHA, infravision, and the best saving throws in the game.",
    scale: 0.85,
  },
  halfling: {
    id: "halfling",
    name: "Halfling",
    adjust: { dex: 1, str: -1 },
    classes: ["fighter", "cleric", "thief"],
    infravision: true,
    saveBonus: { paralyzation: 1, spell: 1, breath: 1 },
    blurb: "Small, lucky, and quiet. +1 DEX, -1 STR, and a knack for not dying.",
    scale: 0.7,
  },
  gnome: {
    id: "gnome",
    name: "Gnome",
    adjust: { int: 1, wis: -1 },
    classes: ["fighter", "cleric", "thief", "mage"],
    infravision: true,
    saveBonus: { rod: 1, spell: 1 },
    blurb: "Illusionists and tinkerers. +1 INT, -1 WIS, infravision and a stubborn mind.",
    scale: 0.72,
  },
};

export const RACE_ORDER: RaceId[] = ["human", "elf", "halfElf", "dwarf", "halfling", "gnome"];

export function raceAllows(race: RaceId, cls: string): boolean {
  return RACES[race].classes.includes(cls);
}
