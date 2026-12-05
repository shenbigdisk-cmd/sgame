/**
 * Isometric area painter.
 *
 * Areas are composited once, exactly like the pre-rendered backgrounds of the
 * Infinity Engine games, then uploaded to the GPU as one texture. The live
 * WebGL layer adds creatures, spell effects, fog of war and animated light.
 *
 * Projection: classic 2:1 isometric diamond.
 *   screenX = (x - y) * TILE_W / 2
 *   screenY = (x + y) * TILE_H / 2
 *
 * The painter works in "art pixels" (logical units); the canvas itself is
 * supersampled by ART_SCALE for crisp downscaling.
 */
import { TILE, type TileMap } from "../../game/grid";
import type { MapDef, ObjectDef } from "../../game/data/maps";
import { drawProp } from "../art/props";
import { drawHumanoid, drawMonster } from "../art/sprites";
import { type Canvas2DLike, type CanvasContext2DLike, type CanvasFactory, makeAllTextures } from "../art/textures";

export const TILE_W = 64;
export const TILE_H = 32;
/** Wall height in art pixels. */
export const WALL_H = 76;
/** Supersampling factor for the baked background. */
export const ART_SCALE = 2;

const rad = TILE_W / 2;
const rh = TILE_H / 2;

export interface LightSource {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  flicker?: number;
  /** Height above the floor, art pixels (for the bloom centre). */
  lift?: number;
}

export interface SceneBuild {
  canvas: Canvas2DLike;
  width: number;
  height: number;
  originX: number;
  originY: number;
  lights: LightSource[];
  def: MapDef;
}

export interface PainterAssets {
  textures: Record<string, Canvas2DLike>;
}

export function isoX(x: number, y: number): number {
  return (x - y) * rad;
}
export function isoY(x: number, y: number): number {
  return (x + y) * rh;
}

export function floorTextureFor(tile: number): string {
  switch (tile) {
    case TILE.wood:
      return "wood";
    case TILE.grass:
      return "grass";
    case TILE.sand:
      return "sand";
    case TILE.water:
      return "water";
    case TILE.marble:
      return "marble";
    case TILE.carpet:
      return "carpet";
    case TILE.moss:
      return "moss";
    case TILE.rubble:
      return "rubble";
    case TILE.bridge:
      return "wood";
    case TILE.lava:
      return "rubble";
    case TILE.stairsDown:
    case TILE.stairsUp:
      return "stoneCool";
    case TILE.shallow:
      return "mud";
    case TILE.bramble:
      return "grass";
    case TILE.dirt:
      return "sand";
    case TILE.flagstone:
      return "stone";
    default:
      return "stone";
  }
}


/**
 * Per-area colour grade.
 *
 * Each map carries an `ambient` hex; we turn it into a multiply-grade that keeps
 * surface albedo but pushes the whole area toward its own palette. This is what
 * makes a temple, a marsh and a drowned crypt read as different places even
 * though they share the same texture set.
 */
function gradeFor(def: MapDef): { r: number; g: number; b: number } {
  const hex = def.ambient.replace("#", "");
  const n = parseInt(hex.length === 3 ? hex.replace(/(.)/g, "$1$1") : hex, 16);
  const rgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const luma = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] || 0.08;
  const target = def.outdoor ? 0.8 : 0.76;
  const k = target / luma;
  const scaled = rgb.map((v) => Math.min(1, Math.max(0.28, v * k)));
  // pull 35% toward neutral so stone still looks like stone
  const neutral = 0.86;
  return {
    r: scaled[0] * 0.65 + neutral * 0.35,
    g: scaled[1] * 0.65 + neutral * 0.35,
    b: scaled[2] * 0.65 + neutral * 0.35,
  };
}

const rgbCss = (c: { r: number; g: number; b: number }, a = 1) =>
  `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

function isWallish(t: number): boolean {
  return t === TILE.wall || t === TILE.wallAlt || t === TILE.rock || t === TILE.lowWall;
}

/** Height multiplier for a wall cell: low walls are knee-high (+cover). */
function wallHeightFor(t: number): number {
  if (t === TILE.lowWall) return 0.38;
  if (t === TILE.rock) return 1.18;
  return 1;
}

export function spriteKey(model: string, facingBucket: number, frame = "idle"): string {
  return `${model}|${facingBucket}|${frame}`;
}

export function facingBucket(facing: number): number {
  const a = ((facing % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.round(a / (Math.PI / 4)) % 8;
}

/** Pre-paint every sprite the area needs. */
export function buildSpriteAtlas(
  make: CanvasFactory,
  models: Array<{ model: string; monster: boolean }>,
  scaleFor: (model: string) => number,
): Map<string, Canvas2DLike> {
  const out = new Map<string, Canvas2DLike>();
  const frames: Array<"idle" | "walk" | "attack" | "cast"> = ["idle", "walk", "attack", "cast"];
  for (const { model, monster } of models) {
    const scale = scaleFor(model);
    for (let b = 0; b < 8; b++) {
      for (const frame of frames) {
        const c = make(160, 200);
        const ctx = c.getContext("2d");
        ctx.save();
        ctx.translate(80, 178);
        const req = { model, facing: (b * Math.PI) / 4, frame, phase: frame === "walk" ? 0.35 : 0, scale };
        if (monster) drawMonster(ctx, req);
        else drawHumanoid(ctx, req);
        ctx.restore();
        out.set(spriteKey(model, b, frame), c);
      }
    }
  }
  return out;
}

function diamond(ctx: CanvasContext2DLike, px: number, py: number) {
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + rad, py + rh);
  ctx.lineTo(px, py + TILE_H);
  ctx.lineTo(px - rad, py + rh);
  ctx.closePath();
}

function shadowDiamond(ctx: CanvasContext2DLike, px: number, py: number) {
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + rad, py + rh);
  ctx.lineTo(px, py + TILE_H);
  ctx.lineTo(px - rad, py + rh);
  ctx.closePath();
}

function toRgba(hex: string, a: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Paint one area to a canvas. */
export function paintArea(make: CanvasFactory, def: MapDef, grid: TileMap, assets?: PainterAssets): SceneBuild {
  const textures = assets?.textures ?? makeAllTextures(make);
  const w = grid.w;
  const h = grid.h;
  const padTiles = 3;
  const span = w + h;
  const artW = Math.ceil(span * rad + TILE_W + padTiles * TILE_W);
  const artH = Math.ceil(span * rh + TILE_H + WALL_H + padTiles * TILE_H);

  const canvas = make(Math.ceil(artW * ART_SCALE), Math.ceil(artH * ART_SCALE));
  const ctx = canvas.getContext("2d");
  ctx.scale(ART_SCALE, ART_SCALE);

  // world 0,0 (the north corner of the first tile) sits here
  const originX = artW / 2;
  const originY = WALL_H + TILE_H * padTiles;

  const patterns = new Map<string, unknown>();
  const patternFor = (key: string) => {
    if (!patterns.has(key)) {
      const p = ctx.createPattern(textures[key] as unknown as never, "repeat");
      patterns.set(key, p);
    }
    return patterns.get(key) as unknown as CanvasGradient | null;
  };

  // deep background
  ctx.fillStyle = "#05060a";
  ctx.fillRect(0, 0, artW, artH);

  ctx.save();
  ctx.translate(originX, originY);
  const mapPoint = (x: number, y: number) => ({ px: isoX(x, y), py: isoY(x, y) });

  /* ------------------------------------------------------------ 1. floors */
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = grid.tile(x, y);
      if (isWallish(t)) continue;
      const { px, py } = mapPoint(x, y);
      const key = floorTextureFor(t);
      ctx.save();
      diamond(ctx, px, py);
      ctx.clip();
      ctx.translate(px, py);
      // unit square -> iso diamond, with per-tile texture offset
      ctx.transform(rad / 64, rh / 64, -rad / 64, rh / 64, 0, 0);
      const SAMPLE = 128;
      const offX = ((x * 131 + y * 71) % (512 - SAMPLE));
      const offY = ((x * 47 + y * 193) % (512 - SAMPLE));
      ctx.translate(-offX, -offY);
      ctx.fillStyle = patternFor(key) as CanvasGradient;
      ctx.fillRect(offX - 4, offY - 4, SAMPLE + 8, SAMPLE + 8);
      ctx.restore();

      // per-tile value variation + grime
      const v = ((x * 13 + y * 29) % 11) / 11;
      ctx.save();
      diamond(ctx, px, py);
      ctx.fillStyle = v > 0.5 ? `rgba(255,236,210,${(v - 0.5) * 0.07})` : `rgba(0,0,0,${(0.5 - v) * 0.12})`;
      ctx.fill();
      ctx.restore();

          // marble: pale slabs with a faint veined sheen, so the temple nave reads
      // as polished stone rather than grey flagstone
      if (t === TILE.marble) {
        ctx.save();
        diamond(ctx, px, py);
        ctx.clip();
        ctx.fillStyle = "rgba(238,228,206,0.16)";
        ctx.fill();
        if ((x * 7 + y * 11) % 3 === 0) {
          ctx.strokeStyle = "rgba(120,116,104,0.22)";
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(px - rad * 0.6, py + rh * 0.9);
          ctx.quadraticCurveTo(px, py + rh * 0.4, px + rad * 0.5, py + rh * 1.1);
          ctx.stroke();
        }
        ctx.restore();
      }
  // packed road: warm, dusty, with a soft darker shoulder
      if (t === TILE.dirt) {
        ctx.save();
        diamond(ctx, px, py);
        ctx.clip();
        if ((x + y) % 5 === 0) {
          ctx.fillStyle = "rgba(52,34,16,0.16)";
          ctx.fillRect(px - rad, py, TILE_W, TILE_H);
        }
        ctx.fillStyle = "rgba(226,196,140,0.10)";
        ctx.fill();
        ctx.restore();
      }
      // stone seams
      if (t === TILE.floor || t === TILE.floorAlt || t === TILE.marble || t === TILE.carpet) {
        ctx.strokeStyle = "rgba(0,0,0,0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px - rad, py + rh);
        ctx.lineTo(px, py + TILE_H);
        ctx.lineTo(px + rad, py + rh);
        ctx.stroke();
      }
      if (t === TILE.water) {
        ctx.save();
        diamond(ctx, px, py);
        ctx.fillStyle = "rgba(10,28,40,0.35)";
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // stairs tiles get a visual notch
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = grid.tile(x, y);
      if (t !== TILE.stairsDown && t !== TILE.stairsUp) continue;
      const { px, py } = mapPoint(x, y);
      ctx.save();
      diamond(ctx, px, py);
      ctx.fillStyle = t === TILE.stairsDown ? "#0a0a10" : "#2a2c34";
      ctx.fill();
      ctx.strokeStyle = "rgba(180,190,210,0.18)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ------------------------------------------------ 1b. tactical terrain art */
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = grid.tile(x, y);
      if (t !== TILE.shallow && t !== TILE.bramble) continue;
      const { px, py } = mapPoint(x, y);
      ctx.save();
      diamond(ctx, px, py);
      ctx.clip();
      if (t === TILE.shallow) {
        // standing water over mud, with a bright meniscus at the rim
        ctx.fillStyle = "rgba(46,74,86,0.55)";
        ctx.fillRect(px - rad, py, TILE_W, TILE_H);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.18;
        ctx.drawImage(textures.caustic as unknown as never, px - rad, py + rh * 0.5, TILE_W, TILE_H * 0.7);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      } else {
        // bramble: dark scrub with a few thorn strokes
        const grain = (x * 17 + y * 31) % 5;
        ctx.strokeStyle = "rgba(38,46,26,0.85)";
        for (let i = 0; i < 7 + grain; i++) {
          const bx = px - rad + 8 + ((i * 37 + x * 11) % (TILE_W - 16));
          const by = py + 6 + ((i * 53 + y * 7) % (TILE_H - 10));
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + ((i % 3) - 1) * 7, by - 8 - (i % 4) * 3);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(52,64,34,0.28)";
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* -------------------------------------------------------- 2. wall shadows */
  ctx.save();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isWallish(grid.tile(x, y))) continue;
      // cast a shadow onto the walkable tile to the south-east
      const sx = x + 1;
      const sy = y + 1;
      if (!grid.walkable(sx, sy)) continue;
      const { px, py } = mapPoint(sx, sy);
      ctx.save();
      diamond(ctx, px, py);
      ctx.clip();
      const g = ctx.createLinearGradient(px, py, px, py + TILE_H);
      g.addColorStop(0, "rgba(0,0,0,0.45)");
      g.addColorStop(0.5, "rgba(0,0,0,0.18)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(px - rad, py, TILE_W, TILE_H);
      ctx.restore();
    }
  }
  ctx.restore();

  /* -------------------------------------------------------------- 3. walls */
  const wallCells: Array<{ x: number; y: number; t: number }> = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isWallish(grid.tile(x, y))) wallCells.push({ x, y, t: grid.tile(x, y) });
  wallCells.sort((a, b) => a.x + a.y - (b.x + b.y));
  const wallTex = def.outdoor ? "wallWarm" : "wall";
  const capColor = def.outdoor ? "#7d6f58" : "#6e7078";
  const faceA = def.outdoor ? "#5e5242" : "#565860";
  const faceB = def.outdoor ? "#40382c" : "#3c3e46";
  const lowFaceA = "#57503f";
  const lowFaceB = "#3a362c";

  for (const cell of wallCells) {
    const { px, py } = mapPoint(cell.x, cell.y);
    if (def.outdoor && cell.t !== TILE.lowWall) {
      // Outdoors there are no masonry walls: paint a treeline / rocky verge
      // instead so the area reads as open ground bounded by wilderness.
      const near = (cell.x * 7 + cell.y * 13) % 3;
      if (near === 0) {
        // conifer
        ctx.save();
        ctx.translate(px, py + rh);
        ctx.fillStyle = "#2a2418";
        ctx.fillRect(-3, -26, 6, 26);
        for (let i = 0; i < 3; i++) {
          const w0 = 26 - i * 7;
          const y0 = -34 - i * 22;
          ctx.beginPath();
          ctx.moveTo(0, y0 - 26);
          ctx.lineTo(w0, y0);
          ctx.lineTo(-w0, y0);
          ctx.closePath();
          const g = ctx.createLinearGradient(-w0, y0, w0, y0);
          g.addColorStop(0, "#33442e");
          g.addColorStop(0.6, "#22301f");
          g.addColorStop(1, "#161f14");
          ctx.fillStyle = g;
          ctx.fill();
        }
        ctx.restore();
      } else if (near === 1) {
        // boulder cluster
        ctx.save();
        ctx.translate(px, py + rh);
        for (const [bx, by, br] of [[-10, -12, 16], [12, -8, 13], [0, -26, 11]] as const) {
          const g = ctx.createLinearGradient(bx - br, by - br, bx + br, by);
          g.addColorStop(0, "#5c5c60");
          g.addColorStop(1, "#303036");
          ctx.beginPath();
          ctx.ellipse(bx, by, br, br * 0.8, 0, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = "rgba(8,8,12,0.5)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // reed / scrub tuft
        ctx.save();
        ctx.translate(px, py + rh);
        for (let r = 0; r < 9; r++) {
          ctx.strokeStyle = `rgba(${70 + r * 6},${88 + r * 5},${48 + r * 3},0.85)`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo((r - 4) * 3, 0);
          ctx.quadraticCurveTo((r - 4) * 5, -18, (r - 4) * 9 + 4, -34 - (r % 3) * 6);
          ctx.stroke();
        }
        ctx.restore();
      }
      continue;
    }
    const southShown = !isWallish(grid.tile(cell.x, cell.y + 1));
    const eastShown = !isWallish(grid.tile(cell.x + 1, cell.y));
    const hh = WALL_H * wallHeightFor(cell.t);

    // south-west face
    if (southShown) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px - rad, py + rh);
      ctx.lineTo(px, py + TILE_H);
      ctx.lineTo(px, py + TILE_H - hh);
      ctx.lineTo(px - rad, py + rh - hh);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = cell.t === TILE.lowWall ? lowFaceA : faceA;
      ctx.fillRect(px - rad, py + rh - hh, rad + 1, hh + rh);
      ctx.globalAlpha = cell.t === TILE.lowWall ? 0.7 : 0.55;
      ctx.save();
      ctx.translate(px - rad, py + rh - hh);
      ctx.transform(rad / 96, 0, 0, hh / 96, 0, 0);
      ctx.fillStyle = patternFor(wallTex) as CanvasGradient;
      ctx.fillRect(0, 0, 96, 96);
      ctx.restore();
      ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, py + rh - hh, 0, py + TILE_H);
      g.addColorStop(0, "rgba(255,240,215,0.13)");
      g.addColorStop(0.45, "rgba(0,0,0,0.02)");
      g.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.fillStyle = g;
      ctx.fillRect(px - rad, py + rh - hh, rad + 1, hh + rh);
      ctx.restore();
      ctx.strokeStyle = "rgba(10,10,14,0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();
      // damp base line
      ctx.strokeStyle = "rgba(10,16,12,0.45)";
      ctx.beginPath();
      ctx.moveTo(px - rad, py + rh - 3);
      ctx.lineTo(px, py + TILE_H - 3);
      ctx.stroke();
      ctx.restore();
    }
    // south-east face
    if (eastShown) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py + TILE_H);
      ctx.lineTo(px + rad, py + rh);
      ctx.lineTo(px + rad, py + rh - hh);
      ctx.lineTo(px, py + TILE_H - hh);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = cell.t === TILE.lowWall ? lowFaceB : faceB;
      ctx.fillRect(px, py + TILE_H - hh, rad + 1, hh + rh);
      ctx.globalAlpha = cell.t === TILE.lowWall ? 0.75 : 0.45;
      ctx.save();
      ctx.translate(px, py + TILE_H - hh);
      ctx.transform(rad / 96, 0, 0, hh / 96, 0, 0);
      ctx.fillStyle = patternFor(wallTex) as CanvasGradient;
      ctx.fillRect(0, 0, 96, 96);
      ctx.restore();
      ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, py + TILE_H - hh, 0, py + TILE_H);
      g.addColorStop(0, "rgba(255,240,215,0.05)");
      g.addColorStop(1, "rgba(0,0,0,0.62)");
      ctx.fillStyle = g;
      ctx.fillRect(px, py + TILE_H - hh, rad + 1, hh + rh);
      ctx.restore();
      ctx.strokeStyle = "rgba(10,10,14,0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    // cap
    ctx.save();
    diamond(ctx, px, py - hh);
    ctx.fillStyle = cell.t === TILE.lowWall ? "#5d5a4e" : capColor;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // worn top-surface speckle
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "rgba(255,244,220,0.5)";
    ctx.beginPath();
    ctx.ellipse(px - rad * 0.2, py + rh - hh, rad * 0.35, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* --------------------------------------------------- 4. props & furniture */
  const lights: LightSource[] = [];
  // ambient fill lights so interiors are not pitch black
  lights.push({ x: w / 2, y: h / 2, radius: Math.max(w, h) * 0.26, color: def.outdoor ? "#4a5a76" : "#5a4834", intensity: 0.35 });

  const drawables: Array<{ depth: number; draw: () => void }> = [];
  for (const o of def.objects) {
    const variant = propVariantFor(o);
    if (!variant) continue;
    const { px, py } = mapPoint(o.x, o.y);
    drawables.push({
      depth: o.x + o.y,
      draw: () => {
        ctx.save();
        ctx.translate(px, py + TILE_H / 2);
        drawProp(ctx, { variant, scale: 1, state: 0 });
        ctx.restore();
      },
    });
    if (variant === "torch" || variant === "hearth") {
      lights.push({ x: o.x, y: o.y, radius: variant === "torch" ? 3.6 : 5.2, color: variant === "torch" ? "#ffa04a" : "#ff7a30", intensity: variant === "torch" ? 0.85 : 1.0, flicker: 0.35, lift: variant === "torch" ? 60 : 20 });
    }
  }
  // sconces along the walls, spaced out
  const sconceEvery = 7;
  for (let i = 0; i < wallCells.length; i++) {
    const cell = wallCells[i];
    const southShown = !isWallish(grid.tile(cell.x, cell.y + 1));
    if (!southShown) continue;
    if ((cell.x * 3 + cell.y * 5 + i) % sconceEvery !== 0) continue;
    const { px, py } = mapPoint(cell.x, cell.y);
    drawables.push({
      depth: cell.x + cell.y + 0.45,
      draw: () => {
        ctx.save();
        ctx.translate(px - rad * 0.25, py + rh - WALL_H * 0.52);
        drawProp(ctx, { variant: "torch", scale: 0.5 });
        ctx.restore();
      },
    });
    lights.push({ x: cell.x + 0.2, y: cell.y + 0.2, radius: 4.6, color: "#ff9840", intensity: 0.8, flicker: 0.4, lift: 44 });
  }
  drawables.sort((a, b) => a.depth - b.depth);
  for (const d of drawables) d.draw();

  /* ------------------------------------------------------ 5. water shimmer */
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid.tile(x, y) !== TILE.water) continue;
      const { px, py } = mapPoint(x, y);
      ctx.save();
      diamond(ctx, px, py);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.20;
      ctx.drawImage(textures.caustic as unknown as never, px - rad, py, TILE_W, TILE_H);
      ctx.restore();
    }
  }

  ctx.restore();

  /* --------------------------------------------------------- 6. lighting */
  // grade: multiply by the map's ambient colour, then lift shadows a little
  const grade = gradeFor(def);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = rgbCss(grade);
  ctx.fillRect(0, 0, artW, artH);
  ctx.restore();

  // coloured bloom from lights (absolute coordinates)
  for (const l of lights) {
    const px = originX + isoX(l.x, l.y);
    const py = originY + isoY(l.x, l.y) - (l.lift ?? 12);
    const r = l.radius * rad * 1.5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, toRgba(l.color, 0.30 * l.intensity));
    g.addColorStop(0.22, toRgba(l.color, 0.14 * l.intensity));
    g.addColorStop(0.58, toRgba(l.color, 0.045 * l.intensity));
    g.addColorStop(1, toRgba(l.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // gentle global lift so nothing is crushed to pure black
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  // lift the shadows with a little of the area's own colour
  ctx.fillStyle = rgbCss({ r: 1 - grade.r * 0.82, g: 1 - grade.g * 0.82, b: 1 - grade.b * 0.82 }, 0.22);
  ctx.fillRect(0, 0, artW, artH);
  ctx.restore();

  // vignette
  ctx.save();
  const vg = ctx.createRadialGradient(artW / 2, artH / 2, Math.min(artW, artH) * 0.3, artW / 2, artH / 2, Math.max(artW, artH) * 0.66);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, artW, artH);
  ctx.restore();

  return { canvas, width: artW, height: artH, originX, originY, lights, def };
}

function propVariantFor(o: ObjectDef): string | null {
  if (o.kind === "door" && o.variant) return `door_${o.variant}`;
  if (o.kind === "stairs") return "stairs";
  if (o.variant) return o.variant;
  switch (o.kind) {
    case "chest":
      return "chest";
    case "container":
      return "crate";
    case "door":
      return "door_wood";
    default:
      return null;
  }
}

/** Paint a single character sprite for the live layer (cached by caller). */
export function paintSprite(
  make: CanvasFactory,
  model: string,
  monster: boolean,
  facing: number,
  frame: string,
  scale: number,
): Canvas2DLike {
  const c = make(160, 200);
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(80, 178);
  const req = { model, facing, frame: frame as never, phase: 0.3, scale };
  if (monster) drawMonster(ctx, req);
  else drawHumanoid(ctx, req);
  ctx.restore();
  return c;
}

void shadowDiamond;
