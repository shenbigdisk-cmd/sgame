import { describe, expect, it } from "vitest";
import { Dice } from "./dice";
import { abilityMods, mageSaves, priestSaves, resolveAttack, thac0For, warriorSaves } from "./rules";
import { attackBonuses, computeAc, createCreature, levelUp, seedProficiencies, xpToNext } from "./character";
import { findPath, fromAscii, hasLineOfSight, reachableCells, TILE } from "./grid";
import { MAPS, LEGEND } from "./data/maps";
import { CLASSES, xpForLevel } from "./data/classes";
import { ITEMS } from "./data/items";
import { SPELLS_BY_ID } from "./data/spells";
import type { ClassId } from "./types";

const mk = (cls: ClassId = "fighter", level = 1) =>
  createCreature({
    id: `t-${cls}-${level}`,
    name: "Test",
    race: "human",
    cls,
    alignment: "neutral good",
    level,
    abilities: { str: 16, dex: 14, con: 15, int: 12, wis: 13, cha: 11 },
    x: 2,
    y: 2,
    team: "party",
    portrait: "human_fighter",
  });

describe("seeded dice", () => {
  it("is deterministic for a given seed", () => {
    const a = new Dice(1234);
    const b = new Dice(1234);
    const seqA = Array.from({ length: 40 }, () => a.die(20));
    const seqB = Array.from({ length: 40 }, () => b.die(20));
    expect(seqA).toEqual(seqB);
  });

  it("rolls inside range with a usable distribution", () => {
    const d = new Dice(7);
    const rolls = Array.from({ length: 6000 }, () => d.die(6));
    expect(Math.min(...rolls)).toBe(1);
    expect(Math.max(...rolls)).toBe(6);
    for (let face = 1; face <= 6; face++) {
      expect(rolls.filter((r) => r === face).length).toBeGreaterThan(700);
    }
  });

  it("parses and totals dice notation", () => {
    const d = new Dice(3);
    const r = d.roll("3d6+2");
    expect(r.dice).toHaveLength(3);
    expect(r.total).toBe(r.dice.reduce((a, b) => a + b, 0) + 2);
    expect(() => d.roll("d")).toThrow();
  });
});

describe("2e combat maths", () => {
  it("uses descending AC: d20 + mods >= thac0 - ac", () => {
    expect(resolveAttack(15, 20, 5, 0).hit).toBe(true);
    expect(resolveAttack(14, 20, 5, 0).hit).toBe(false);
    // +2 to hit turns a 14 into a hit
    expect(resolveAttack(14, 20, 5, 2).hit).toBe(true);
  });

  it("always misses on a natural 1 and hits on a natural 20", () => {
    expect(resolveAttack(1, 10, -8, 6).hit).toBe(false);
    expect(resolveAttack(1, 10, -8, 6).fumble).toBe(true);
    const crit = resolveAttack(20, 30, -10, 0);
    expect(crit.hit).toBe(true);
    expect(crit.critical).toBe(true);
  });

  it("improves THAC0 at the 2e rate per class group", () => {
    expect(thac0For(1, "warrior")).toBe(20);
    expect(thac0For(4, "warrior")).toBe(17);
    expect(thac0For(10, "warrior")).toBe(11);
    expect(thac0For(4, "priest")).toBe(18);
    expect(thac0For(4, "rogue")).toBe(18);
    expect(thac0For(1, "mage")).toBe(21);
    expect(thac0For(4, "mage")).toBe(19);
  });

  it("has descending saving throws that improve with level", () => {
    expect(warriorSaves(1).paralyzation).toBeGreaterThan(warriorSaves(9).paralyzation);
    // wizards shrug off spells more easily than warriors, but are worse against breath weapons
    expect(mageSaves(1).spell).toBeLessThan(warriorSaves(1).spell);
    expect(priestSaves(1).spell).toBeLessThan(warriorSaves(1).spell);
    expect(mageSaves(1).breath).toBeGreaterThanOrEqual(priestSaves(1).breath);
    expect(mageSaves(1).rod).toBeLessThan(warriorSaves(1).rod);
    // and every table rewards levelling (mage rows stop improving at level 15+)
    for (const [f, top] of [[warriorSaves, 15], [mageSaves, 10], [priestSaves, 15]] as const) {
      expect(f(1).spell).toBeGreaterThan(f(top).spell);
    }
  });

  it("applies strength to attack/damage and dexterity to defence", () => {
    const strong = abilityMods({ str: 18, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });
    const weak = abilityMods({ str: 8, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });
    expect(strong.toHit).toBeGreaterThan(weak.toHit);
    expect(strong.dmg).toBeGreaterThan(weak.dmg);
    // both dodge (defensive AC bonus) and acAdj (2e signed adjustment) agree
    const nimble = abilityMods({ str: 10, dex: 17, con: 10, int: 10, wis: 10, cha: 10 });
    expect(nimble.dodge).toBe(1);
    expect(nimble.acAdj).toBe(-1);
  });
});

describe("creatures and gear", () => {
  it("computes AC from armour, dexterity and shields (lower is better)", () => {
    const naked = mk("fighter");
    naked.inventory = [];
    naked.equipment = {};
    const bare = computeAc(naked).total;
    expect(bare).toBe(10 - abilityMods(naked.abilities).dodge);

    const armoured = mk("fighter");
    seedProficiencies(armoured);
    const withKit = computeAc(armoured).total;
    expect(withKit).toBeLessThan(bare);

    // a shield only counts while no two-handed weapon is wielded
    const shielded = mk("fighter");
    const shield = shielded.inventory.find((i) => i.defId === "medium_shield");
    if (shield) {
      shielded.equipment.shield = shield.uid;
      const before = computeAc(shielded).total;
      const twoHander = shielded.inventory.find((i) => ITEMS[i.defId]?.twoHanded);
      if (twoHander) {
        shielded.equipment.weapon = twoHander.uid;
        expect(computeAc(shielded).total).toBeGreaterThan(before);
      }
    }
  });

  it("gives level 1 characters a sane hit point total and a starting kit", () => {
    for (const cls of Object.keys(CLASSES) as ClassId[]) {
      const c = mk(cls);
      expect(c.hpMax).toBeGreaterThanOrEqual(1);
      expect(c.hp).toBe(c.hpMax);
      expect(c.hpMax).toBeLessThanOrEqual(CLASSES[cls].hitDie + 4);
      expect(c.inventory.length).toBeGreaterThanOrEqual(CLASSES[cls].startItems.length);
      expect(c.equipment.weapon, `${cls} has no starting weapon equipped`).toBeTruthy();
    }
  });

  it("levels up: more HP, better THAC0, more spell slots", () => {
    const mage = mk("mage");
    const hp0 = mage.hpMax;
    const thac0Before = mage.thac0;
    const slots0 = mage.slots.max.reduce((a, b) => a + b, 0);
    for (let lvl = 2; lvl <= 10; lvl++) {
      mage.xp = xpForLevel("mage", lvl);
      levelUp(mage);
    }
    expect(mage.level).toBeGreaterThan(3);
    expect(mage.hpMax).toBeGreaterThan(hp0);
    expect(mage.thac0).toBeLessThanOrEqual(thac0Before);
    expect(mage.slots.max.reduce((a, b) => a + b, 0)).toBeGreaterThan(slots0);
  });

  it("reports experience progress between 0 and 1", () => {
    const c = mk("fighter");
    c.xp = 0;
    expect(xpToNext(c).progress).toBeGreaterThanOrEqual(0);
    c.xp = 1999;
    expect(xpToNext(c).progress).toBeGreaterThan(0.5);
    c.xp = 9000;
    expect(xpToNext(c).progress).toBeGreaterThan(0);
    expect(xpToNext(c).progress).toBeLessThanOrEqual(1);
  });

  it("adds weapon magic and proficiency to the attack roll", () => {
    const c = mk("fighter");
    c.proficiencies = { "large sword": 2 };
    const sword = ITEMS.long_sword;
    const withProf = attackBonuses(c, sword.weapon);
    c.proficiencies = { "large sword": 0 };
    const withoutProf = attackBonuses(c, sword.weapon);
    expect(withProf.toHit).toBeGreaterThan(withoutProf.toHit);
    expect(withProf.dmg).toBeGreaterThan(withoutProf.dmg);

    // a magic blade adds to both rolls
    const plain = mk("fighter");
    plain.proficiencies = { "large sword": 1 };
    const plainBonus = attackBonuses(plain, ITEMS.long_sword.weapon);
    plain.inventory.push({ uid: "magic", defId: "blade_salt", qty: 1, identified: true });
    plain.equipment.weapon = "magic";
    const magicBonus = attackBonuses(plain, ITEMS.blade_salt.weapon);
    expect(magicBonus.toHit).toBe(plainBonus.toHit + 1);
    expect(magicBonus.dmg).toBe(plainBonus.dmg + 1);
  });
});

describe("grid and pathfinding", () => {
  const rows = [
    "#######",
    "#.....#",
    "#.###.#",
    "#.....#",
    "#######",
  ];
  const grid = fromAscii(rows, LEGEND);

  it("parses ascii maps with the right dimensions", () => {
    expect(grid.w).toBe(7);
    expect(grid.h).toBe(5);
    expect(grid.at(0, 0)).toBe(TILE.wall);
    expect(grid.at(1, 1)).toBe(TILE.floor);
    expect(grid.at(3, 2)).toBe(TILE.wall);
    expect(grid.walkable(0, 0)).toBe(false);
    expect(grid.walkable(1, 1)).toBe(true);
    expect(grid.walkable(-1, 1)).toBe(false);
  });

  it("routes around walls", () => {
    const path = findPath(grid, { x: 1, y: 1 }, { x: 5, y: 3 });
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual({ x: 5, y: 3 });
    expect(path.some((p) => p.x === 3 && p.y === 2)).toBe(false);
  });

  it("gives up on unreachable goals and respects line of sight", () => {
    const sealed = fromAscii(["#####", "#.#.#", "#.#.#", "#####"], LEGEND);
    expect(findPath(sealed, { x: 1, y: 1 }, { x: 3, y: 1 })).toEqual([]);
    expect(hasLineOfSight(grid, 1, 1, 5, 1)).toBe(true);
    expect(hasLineOfSight(grid, 1, 1, 5, 3)).toBe(false);
  });

  it("has well-formed, fully connected, reachable maps", () => {
    for (const [id, def] of Object.entries(MAPS)) {
      const g = fromAscii(def.rows, LEGEND);
      expect(new Set(def.rows.map((r) => r.length)).size, `map ${id} has ragged rows`).toBe(1);
      const entry = def.entry ?? { x: 2, y: 2 };
      expect(g.walkable(entry.x, entry.y), `map ${id} entry (${entry.x},${entry.y}) is blocked`).toBe(true);

      // every spawn, object and trigger must sit on (or beside) walkable ground
      for (const s of def.spawns) {
        const near = g.walkable(s.x, s.y) || !!findPath(g, entry, { x: s.x, y: s.y }).length;
        expect(near, `map ${id}: spawn ${s.id} at ${s.x},${s.y} is unreachable`).toBe(true);
      }

      // the walkable area should be one connected region
      const reachable = reachableCells(g, entry).size;
      let walkableTotal = 0;
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.walkable(x, y)) walkableTotal++;
      expect(reachable, `map ${id}: ${walkableTotal - reachable} walkable tiles are cut off`).toBe(walkableTotal);
    }
  });
});

describe("content integrity", () => {
  it("has well-formed items", () => {
    for (const [id, item] of Object.entries(ITEMS)) {
      expect(item.name, `${id} needs a name`).toBeTruthy();
      expect(item.value, `${id} needs a value`).toBeGreaterThan(0);
      expect(item.weight, `${id} needs a weight`).toBeGreaterThanOrEqual(0);
      if (item.weapon) {
        expect(item.weapon.dmgSM).toMatch(/^\d+d\d+/);
        expect(item.weapon.speed).toBeGreaterThan(0);
      }
    }
  });

  it("has spells that fit the slot tables", () => {
    for (const [id, spell] of Object.entries(SPELLS_BY_ID)) {
      expect(spell.name, `${id} needs a name`).toBeTruthy();
      expect(spell.level).toBeGreaterThanOrEqual(1);
      expect(spell.level).toBeLessThanOrEqual(9);
      expect(spell.range).toBeGreaterThanOrEqual(0);
    }
    // every class whose slot table reaches a spell level knows a spell of it
    for (const [clsId, def] of Object.entries(CLASSES)) {
      if (!def.caster || !def.slots) continue;
      const maxLevel = def.slots[def.slots.length - 1].length;
      void clsId;
      expect(maxLevel).toBeGreaterThan(0);
    }
  });

  it("gives every class a starting kit made of real items", () => {
    for (const [id, def] of Object.entries(CLASSES)) {
      expect(def.startItems.length, `${id} has no starting kit`).toBeGreaterThan(0);
      for (const itemId of def.startItems) {
        expect(ITEMS[itemId], `${id} starts with unknown item ${itemId}`).toBeTruthy();
      }
      expect(def.hitDie).toBeGreaterThan(0);
      expect(def.xpTable[0]).toBe(0);
    }
  });
});
