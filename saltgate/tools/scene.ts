/** Render full isometric frames of authored areas. Dev only. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import type { Canvas2DLike } from "../src/engine/art/textures";
import { paintArea, isoX, isoY, TILE_H, TILE_W } from "../src/engine/iso/painter";
import { fromAscii } from "../src/game/grid";
import { MAPS, LEGEND } from "../src/game/data/maps";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });
const make = (w: number, h: number) => createCanvas(w, h) as unknown as Canvas2DLike;

const ids = process.argv.slice(2);
const which = ids.length ? ids : ["inn", "saltgate_square", "marsh_road", "temple"];
for (const id of which) {
  const def = MAPS[id];
  if (!def) { console.log("no map", id); continue; }
  const grid = fromAscii(def.rows, LEGEND);
  const t0 = Date.now();
  const scene = paintArea(make, def, grid);
  const canvas = scene.canvas as unknown as ReturnType<typeof createCanvas>;
  fs.writeFileSync(path.join(OUT, `area-${id}.png`), canvas.toBuffer("image/png"));
  console.log(id, `${grid.w}x${grid.h}`, `${scene.width}x${scene.height}`, `${Date.now() - t0}ms`, "origin", scene.originX, scene.originY, "lights", scene.lights.length);
}
void isoX; void isoY; void TILE_H; void TILE_W;
