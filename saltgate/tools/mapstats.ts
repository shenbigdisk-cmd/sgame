import { MAPS, LEGEND } from "../src/game/data/maps";
import { fromAscii, tileCost } from "../src/game/grid";
for (const [id, def] of Object.entries(MAPS)) {
  const g = fromAscii(def.rows, LEGEND);
  const counts: Record<string, number> = {};
  let slow = 0;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const t = g.tile(x, y);
    counts[t] = (counts[t] ?? 0) + 1;
    if (tileCost(t) === 2) slow++;
  }
  const types = Object.keys(counts).length;
  console.log(id.padEnd(16), `${g.w}x${g.h}`.padEnd(8), "tileKinds", String(types).padEnd(3), "slow", String(slow).padEnd(4), JSON.stringify(counts));
}
