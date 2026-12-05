/**
 * Headless balance harness: for each combat area, run the party at it and
 * report the outcome. Development only.
 *
 *   npx tsx tools/balance.ts            # all combat areas
 *   npx tsx tools/balance.ts marsh_road  # one
 */
import { World } from "../src/game/world";
import { GameSession } from "../src/game/session";
import { MAPS, LEGEND } from "../src/game/data/maps";
import { xpForLevel } from "../src/game/data/classes";
import { levelUp } from "../src/game/character";
import { memoriseAll } from "../src/game/spellcasting";
import { fromAscii } from "../src/game/grid";

const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["harbor", "marsh_road", "undercroft", "gate_approach", "hollow_approach"];

function runFor(id: string, seed: number) {
  let wipeAt: number | null = null;
  const s = new GameSession(seed);
  const LEVEL = Number(process.env.LEVEL ?? 1);
  s.startNewGame({
    name: "Probe",
    race: "human",
    cls: "fighter",
    alignment: "neutral good",
    abilities: { str: 17, dex: 15, con: 16, int: 11, wis: 12, cha: 13 },
    portrait: "human_fighter",
  });
  if (LEVEL > 1) {
    for (const p of s.world.party) {
      p.xp = xpForLevel(p.cls, LEVEL);
      levelUp(p);
      p.hp = p.hpMax;
      p.slots.used = p.slots.used.map(() => 0);
      memoriseAll(p);
    }
  }
  s.travel(id, MAPS[id].entry.x, MAPS[id].entry.y);
  s.paused = false;
  s.world.paused = false;
  let enemies0 = s.world.aliveEnemies().length;
  const enemyTotal = () => s.world.creatures.filter((c) => c.team === "enemy").length;
  const peak = Math.max(enemies0, enemyTotal());
  let seconds = 0;
  for (let i = 0; i < 30 * 240; i++) {
    if (!s.world.aliveEnemies().length) break;
    for (const p of s.world.aliveParty()) {
      if (p.action?.type === "attack") continue;
      const e = s.world
        .aliveEnemies()
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (e) s.world.orderAttack(e.id);
    }
    s.world.update(1 / 30);
    enemies0 = Math.max(enemies0, enemyTotal());
    seconds += 1 / 30;
    if (s.world.aliveParty().length === 0) break;
  }
  return {
    id,
    seed,
    enemies0,
    peak,
    enemiesLeft: s.world.aliveEnemies().length,
    alive: s.world.aliveParty().length,
    party: s.world.party.map((p) => `${p.name.split(" ")[0]} ${Math.round(p.hp)}/${p.hpMax}`).join(" "),
    seconds: Math.round(seconds),
    wipeAt,
    left: s.world.aliveEnemies().map((e) => `${e.name}@${e.x.toFixed(0)},${e.y.toFixed(0)}`).join("-"),
    xp: s.world.party[0].xp,
  };
}

for (const id of ids) {
  if (!MAPS[id]) {
    console.log("no map", id);
    continue;
  }
  const g = fromAscii(MAPS[id].rows, LEGEND);
  const kinds = new Set<number>();
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) kinds.add(g.tile(x, y));
  console.log(`\n=== ${id} (${MAPS[id].name}) ${g.w}x${g.h} · ${kinds.size} terrain kinds · ${MAPS[id].spawns.length} spawns`);
  for (const seed of [11, 22, 33]) {
    const r = runFor(id, seed);
    const verdict = r.enemiesLeft === 0 ? "cleared" : r.alive === 0 ? "PARTY WIPED" : "stalemate";
    console.log(
      `  seed ${String(r.seed).padEnd(3)} ${verdict.padEnd(12)} enemies ${r.enemies0 - r.enemiesLeft}/${r.enemies0} in ${r.seconds}s · ${r.party} · xp ${r.xp}${r.enemiesLeft ? " · left " + r.left : ""}${r.wipeAt !== null ? " · WIPED at " + r.wipeAt + "s" : ""}`,
    );
  }
}
void World;
