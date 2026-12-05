/**
 * Offline art harness.
 *
 * Renders sprites, props and full isometric frames into PNGs using the same
 * drawing math the WebGL layers project with. This lets the art direction be
 * reviewed (and iterated on) with no GPU present. Development only.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import { makeAllTextures, type Canvas2DLike, type CanvasContext2DLike } from "../src/engine/art/textures";
import { drawHumanoid, drawMonster } from "../src/engine/art/sprites";
import { drawProp } from "../src/engine/art/props";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });

const make = (w: number, h: number) => createCanvas(w, h) as unknown as Canvas2DLike;
const ctxOf = (c: Canvas2DLike) => c.getContext("2d") as unknown as SKRSContext2D;

function save(name: string, canvas: Canvas2DLike) {
  fs.writeFileSync(path.join(OUT, name), (canvas as unknown as ReturnType<typeof createCanvas>).toBuffer("image/png"));
  console.log("wrote", name);
}

/* --------------------------------------------------------------- textures */
function textureSheet() {
  const tex = makeAllTextures(make);
  const keys = Object.keys(tex);
  const cell = 192;
  const cols = 5;
  const rows = Math.ceil(keys.length / cols);
  const sheet = make(cols * cell, rows * cell);
  const ctx = ctxOf(sheet);
  ctx.fillStyle = "#101012";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  keys.forEach((k, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    ctx.drawImage(tex[k] as unknown as object as never, x + 8, y + 8, cell - 16, cell - 16);
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(x + 8, y + cell - 34, cell - 16, 26);
    ctx.fillStyle = "#e8d7b4";
    ctx.font = "14px sans-serif";
    ctx.fillText(k, x + 14, y + cell - 16);
  });
  save("00-textures.png", sheet);
}

/* ----------------------------------------------------------------- sprites */
function spriteSheet() {
  const humans = ["fighter", "paladin", "ranger", "cleric", "druid", "thief", "bard", "mage", "bandit", "guard_captain", "innkeeper", "priest_good", "ferryman", "merchant", "civilian"];
  const monsters = ["rat", "kobold", "gnoll", "skeleton", "zombie", "ghoul", "wraith", "ogre", "spider", "shadow", "troll", "gargoyle", "cultist", "blackguard", "warden", "skeleton_captain"];
  const cell = 200;
  const cols = 8;
  const rows = Math.ceil((humans.length + monsters.length) / cols);
  const sheet = make(cols * cell, rows * cell);
  const ctx = ctxOf(sheet);
  // checkerboard backplate to judge silhouettes
  for (let y = 0; y < rows * cell; y += 40) {
    for (let x = 0; x < cols * cell; x += 40) {
      ctx.fillStyle = ((x + y) / 40) % 2 ? "#23232a" : "#1b1b21";
      ctx.fillRect(x, y, 40, 40);
    }
  }
  humans.forEach((h, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    ctx.save();
    ctx.translate(x + cell / 2, y + cell - 18);
    drawHumanoid(ctx, { model: h, facing: -0.5, scale: 1, frame: "idle" });
    ctx.restore();
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(x + 4, y + 4, cell - 8, 20);
    ctx.fillStyle = "#f0e0bc";
    ctx.font = "13px sans-serif";
    ctx.fillText(h, x + 10, y + 18);
  });
  monsters.forEach((m, i) => {
    const idx = humans.length + i;
    const x = (idx % cols) * cell;
    const y = Math.floor(idx / cols) * cell;
    ctx.save();
    ctx.translate(x + cell / 2, y + cell - 18);
    drawMonster(ctx, { model: m, facing: -0.5, scale: 1, frame: "idle" });
    ctx.restore();
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(x + 4, y + 4, cell - 8, 20);
    ctx.fillStyle = "#f0e0bc";
    ctx.font = "13px sans-serif";
    ctx.fillText(m, x + 10, y + 18);
  });
  save("01-sprites.png", sheet);
}

/* ------------------------------------------------------------------- props */
function propSheet() {
  const props = ["barrel", "crate", "chest", "reliquary", "tomb", "table", "chair", "stool", "well", "fountain", "stall", "shrine", "altar", "stone_altar", "bell", "body", "door_wood", "door_iron", "door_stone", "stairs", "niche", "hearth", "bed", "lectern", "banner", "pot", "torch", "sack", "rope_coil"];
  const cell = 190;
  const cols = 7;
  const rows = Math.ceil(props.length / cols);
  const sheet = make(cols * cell, rows * cell);
  const ctx = ctxOf(sheet);
  ctx.fillStyle = "#1a1a20";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  props.forEach((p, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    ctx.save();
    ctx.translate(x + cell / 2, y + cell - 24);
    drawProp(ctx, { variant: p, scale: 1 });
    ctx.restore();
    ctx.fillStyle = "#f0e0bc";
    ctx.font = "13px sans-serif";
    ctx.fillText(p, x + 10, y + cell - 6);
  });
  save("02-props.png", sheet);
}

textureSheet();
spriteSheet();
propSheet();
