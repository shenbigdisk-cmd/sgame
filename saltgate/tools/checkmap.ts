/** Validate one candidate ASCII map pasted on argv[2] (JSON array) or a map id. */
import { MAPS, LEGEND } from "../src/game/data/maps";
import { fromAscii, findPath, reachableCells, TILE } from "../src/game/grid";

const arg = process.argv[2] ?? "";
const def = MAPS[arg];
if (!def) { console.log("usage: checkmap <mapId>"); process.exit(1); }
const g = fromAscii(def.rows, LEGEND);
const e = def.entry;
console.log("size", g.w + "x" + g.h, "ragged", new Set(def.rows.map((r) => r.length)).size !== 1);
console.log("entry", e.x, e.y, "walkable=", g.walkable(e.x, e.y));
const reach = reachableCells(g, e);
let tot = 0, iso = 0;
const rows: string[] = [];
for (let y = 0; y < g.h; y++) {
  let row = "";
  for (let x = 0; x < g.w; x++) {
    const t = g.tile(x, y);
    if (!g.walkable(x, y)) { row += " "; continue; }
    tot++;
    if (reach.has(g.idx(x, y))) row += ".";
    else { row += "X"; iso++; }
  }
  rows.push(String(y).padStart(2) + " " + row);
}
console.log(rows.join("\n"));
console.log("cut off", iso, "/", tot);
for (const s of def.spawns) {
  const ok = g.walkable(s.x, s.y) && findPath(g, e, { x: s.x, y: s.y }).length > 0;
  if (!ok) console.log("BAD spawn", s.id, s.x, s.y);
}
for (const o of def.objects) {
  if (o.kind === "door" && !g.walkable(o.x, o.y)) console.log("note: door on wall", o.id, o.x, o.y);
  if (o.kind !== "door" && !g.walkable(o.x, o.y)) console.log("BAD object", o.id, o.x, o.y, o.kind);
}
void TILE;
