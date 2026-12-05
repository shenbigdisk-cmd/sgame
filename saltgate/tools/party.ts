/** Shared party builder for the dev harnesses. */
import { createCreature, seedProficiencies, equip } from "../src/game/character";
import { memoriseAll } from "../src/game/spellcasting";
import { STARTING_SPELLS } from "../src/game/data/spells";
import { CLASSES } from "../src/game/data/classes";
import type { Creature } from "../src/game/types";

export interface PartySpec {
  name: string;
  cls: Creature["cls"];
  race: Creature["race"];
  abilities: Creature["abilities"];
  level: number;
  equipment?: string[];
}

export const DEFAULT_PARTY: PartySpec[] = [
  {
    name: "Bram Halloway",
    cls: "fighter",
    race: "human",
    abilities: { str: 17, dex: 14, con: 16, int: 10, wis: 11, cha: 12 },
    level: 3,
  },
  {
    name: "Sister Yew",
    cls: "cleric",
    race: "halfElf",
    abilities: { str: 13, dex: 11, con: 14, int: 12, wis: 17, cha: 13 },
    level: 3,
  },
  {
    name: "Quill",
    cls: "mage",
    race: "elf",
    abilities: { str: 9, dex: 16, con: 12, int: 18, wis: 12, cha: 11 },
    level: 3,
  },
  {
    name: "Nimble",
    cls: "thief",
    race: "halfling",
    abilities: { str: 10, dex: 18, con: 13, int: 12, wis: 10, cha: 12 },
    level: 3,
  },
];

export function buildParty(specs: PartySpec[] = DEFAULT_PARTY): Creature[] {
  return specs.map((s) => {
    const cls = CLASSES[s.cls];
    const ids = s.equipment ?? cls.startItems;
    const c = createCreature({ ...s, team: "party", equipment: ids });
    seedProficiencies(c);
    // make sure a weapon is actually in hand, preferring the class's main arm
    const order = ["long_sword", "mace", "short_sword", "quarterstaff", "staff", "battle_axe", "long_bow"];
    for (const want of order) {
      const inv = c.inventory.find((i) => i.defId === want);
      if (inv && !c.equipment.weapon) {
        equip(c, inv.uid);
        break;
      }
    }
    c.known = [...(STARTING_SPELLS[s.cls] ?? [])];
    if (cls.slots) {
      c.slots.max = cls.slots[Math.min(cls.slots.length - 1, s.level - 1)].slice();
      c.slots.used = c.slots.max.map(() => 0);
      memoriseAll(c);
    }
    return c;
  });
}
