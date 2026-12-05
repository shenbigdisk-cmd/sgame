import type { MonsterDef } from "./data/monsters";
import { LOOT_TABLES } from "./data/monsters";
import type { Dice } from "./dice";

export interface LootDrop {
  itemId?: string;
  gold?: number;
}

/** Roll a monster's loot table. "gold:2d10" strings become rolled purses. */
export function rollLoot(dice: Dice, def: MonsterDef): LootDrop[] {
  const drops: LootDrop[] = [];
  const tags = def.tags.length ? def.tags : ["humanoid"];
  const tables = tags
    .map((t) => LOOT_TABLES[t])
    .filter(Boolean)
    .flat();
  if (def.tags.includes("boss") && LOOT_TABLES.boss) {
    for (const entry of LOOT_TABLES.boss) {
      if (entry.id.startsWith("gold:")) {
        drops.push({ gold: dice.roll(entry.id.slice(5)).total });
      } else {
        drops.push({ itemId: entry.id });
      }
    }
    return drops;
  }
  for (const entry of tables) {
    if (!dice.chance(entry.chance)) continue;
    if (entry.id.startsWith("gold:")) drops.push({ gold: dice.roll(entry.id.slice(5)).total });
    else drops.push({ itemId: entry.id });
  }
  return drops;
}

/** Treasure for a locked chest, scaled by lock difficulty. */
export function rollChest(dice: Dice, lock: number): LootDrop[] {
  const drops: LootDrop[] = [];
  drops.push({ gold: dice.roll(`${Math.max(1, Math.floor(lock / 4))}d10`).total });
  if (lock >= 15) drops.push({ itemId: "potion_heal_major" });
  else if (lock >= 10) drops.push({ itemId: "potion_heal" });
  return drops;
}
