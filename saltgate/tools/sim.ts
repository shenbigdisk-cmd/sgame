/**
 * Headless balance harness: builds the starting party, loads an area, runs the
 * simulation and prints a transcript. Development only (npm run sim).
 */
import { createCreature, seedProficiencies, addItem, equip, computeAc } from "../src/game/character";
import { World } from "../src/game/world";
import { memoriseAll } from "../src/game/spellcasting";
import { STARTING_SPELLS, SPELLS_BY_ID } from "../src/game/data/spells";
import { CLASSES } from "../src/game/data/classes";

function buildParty() {
  const specs = [
    { name: "Bram", cls: "fighter" as const, race: "human" as const, abilities: { str: 17, dex: 14, con: 16, int: 10, wis: 11, cha: 12 }, level: 3 },
    { name: "Sister Yew", cls: "cleric" as const, race: "human" as const, abilities: { str: 13, dex: 11, con: 14, int: 12, wis: 17, cha: 13 }, level: 3 },
    { name: "Quill", cls: "mage" as const, race: "elf" as const, abilities: { str: 9, dex: 16, con: 12, int: 18, wis: 12, cha: 11 }, level: 3 },
    { name: "Nim", cls: "thief" as const, race: "halfling" as const, abilities: { str: 10, dex: 18, con: 13, int: 12, wis: 10, cha: 12 }, level: 3 },
  ];
  return specs.map((s) => {
    const c = createCreature({ ...s, team: "party" });
    seedProficiencies(c);
    c.known = [...(STARTING_SPELLS[s.cls] ?? [])];
    c.slots.max = CLASSES[s.cls].slots ? CLASSES[s.cls].slots[Math.min(9, s.level - 1)].slice() : [];
    c.slots.used = c.slots.max.map(() => 0);
    memoriseAll(c);
    return c;
  });
}

const map = (process.argv[2] as string) ?? "marsh_road";
const party = buildParty();
for (const c of party) {
  for (const def of c.inventory) void def;
  const w = c.inventory.find((i) => i.defId === "long_sword");
  if (w) equip(c, w.uid);
  console.log(`${c.name} lvl${c.level} ${c.cls} hp=${c.hp}/${c.hpMax} ac=${computeAc(c).total} thac0=${c.thac0} slots=${c.slots.max.join(",")}`);
}
const world = new World({ seed: 7, party, mapId: map });
console.log(`\nMap: ${world.mapDef.name} (${world.grid.w}x${world.grid.h})`);
console.log("Creatures:", world.creatures.map((c) => `${c.name}@${c.x.toFixed(0)},${c.y.toFixed(0)} hp${c.hp}`).join(" | "));

// march east
world.paused = false;
world.orderMove(12, 9);
let combatLog = 0;
for (let i = 0; i < 60 * 30; i++) {
  world.update(1 / 30);
  // issue attacks for anyone idle near an enemy
  for (const p of world.aliveParty()) {
    if (p.action?.type === "attack" || p.action?.type === "cast") continue;
    const e = world.aliveEnemies().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (e) world.orderAttack(e.id);
  }
  // mage casts magic missile when it can
  const mage = party[2];
  if (!mage.dead && mage.action?.type !== "cast" && mage.slots.max[0] > mage.slots.used[0] && world.aliveEnemies().length) {
    const t = world.aliveEnemies()[0];
    if (Math.hypot(t.x - mage.x, t.y - mage.y) < 14) world.orderCast(mage.id, "magicMissile", t.id);
  }
  // cleric heals the wounded
  const cleric = party[1];
  const hurt = world.aliveParty().find((p) => p.hp < p.hpMax * 0.55);
  if (!cleric.dead && hurt && cleric.memorised[0].includes("cureLightWounds") && cleric.action?.type !== "cast") {
    world.orderCast(cleric.id, "cureLightWounds", hurt.id);
  }
  if (i % 30 === 0 && combatLog++ < 40) {
    const line = world.logEntries[world.logEntries.length - 1];
    if (line) console.log(`t=${world.time.toFixed(0)}s ${line.kind}: ${line.text}`);
  }
  if (!world.aliveEnemies().length && world.time > 5) break;
}
console.log("\n--- result after", world.time.toFixed(1), "s ---");
for (const c of world.allCreatures()) {
  console.log(`${c.team.padEnd(7)} ${c.name.padEnd(22)} hp=${c.hp}/${c.hpMax} ${c.dead ? "DEAD" : ""} @${c.x.toFixed(1)},${c.y.toFixed(1)}`);
}
console.log("\nlast events:");
for (const e of world.logEntries.slice(-12)) console.log(`  [${e.kind}] ${e.text}`);
console.log("\nSpells known (mage):", party[2].known.map((s) => SPELLS_BY_ID[s]?.name).join(", "));
