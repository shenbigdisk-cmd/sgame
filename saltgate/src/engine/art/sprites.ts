/**
 * Procedural character art.
 *
 * Every party member, townsfolk and monster is painted from primitives at load
 * time, then cached as a texture. Figures are drawn in a 3/4 view with their
 * feet at the origin and their head around y = -150, so the renderer can sit
 * them on the ground plane and scale by race.
 *
 * Style rules: silhouette first, cool shadow side, warm key light from the
 * upper left, one saturated accent colour per character.
 */
import type { CanvasContext2DLike } from "./textures";

export type SpriteFrame = "idle" | "walk" | "attack" | "cast" | "hurt" | "dead";

export interface SpriteRequest {
  model: string;
  /** World facing in radians; 0 = +x, PI/2 = +y (down-screen). */
  facing?: number;
  scale?: number;
  frame?: SpriteFrame;
  /** 0..1 animation phase. */
  phase?: number;
  /** Team colour accent (party = warm gold, enemy = blood red). */
  accent?: string;
  /** Damage flash 0..1. */
  flash?: number;
}

interface Palette {
  cloth: string;
  clothDark: string;
  leather: string;
  metal: string;
  metalDark: string;
  skin: string;
  hair: string;
  accent: string;
}

const SKIN = ["#d8a986", "#c08e68", "#a9744f", "#e6bd9e", "#8a5a3c"];
const SKIN_SHADOW = ["#a87b5e", "#94654a", "#7f5539", "#b8927a", "#6a422b"];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function pal(model: string): Palette {
  const key = model.split("_").pop() ?? model;
  const common = {
    leather: "#6a4a2e",
    metal: "#9aa4b0",
    metalDark: "#5c646e",
    skin: SKIN[0],
    hair: "#3a2a1e",
    accent: "#c8a44e",
  };
  switch (key) {
    case "fighter":
      return { ...common, cloth: "#4b5563", clothDark: "#2f3640", metal: "#b8c0cc", metalDark: "#6b7480", accent: "#c8952e" };
    case "paladin":
      return { ...common, cloth: "#8e9bb0", clothDark: "#56606e", metal: "#e0e6ec", metalDark: "#8c96a4", accent: "#e8cf7a", hair: "#c8b07a" };
    case "ranger":
      return { ...common, cloth: "#4a5a3a", clothDark: "#2e3826", leather: "#5a4326", accent: "#8fbf5a", hair: "#6a4a2a" };
    case "cleric":
      return { ...common, cloth: "#cfc4a6", clothDark: "#8f8670", metal: "#c8ccd2", accent: "#d8b74a", hair: "#b8b0a0" };
    case "druid":
      return { ...common, cloth: "#5b6b3e", clothDark: "#384426", leather: "#4a3b24", accent: "#a8c86a", hair: "#7a5a34" };
    case "thief":
    case "rogue":
      return { ...common, cloth: "#3b3b46", clothDark: "#24242c", leather: "#4a3826", accent: "#9aa06a", hair: "#2a2018" };
    case "bard":
      return { ...common, cloth: "#6a3050", clothDark: "#401d30", leather: "#5a4326", accent: "#e0a04a", hair: "#a04a30" };
    case "mage":
      return { ...common, cloth: "#3f3a72", clothDark: "#262246", accent: "#8f86ff", hair: "#2a2420", metal: "#c0c8d4" };
    case "bandit":
      return { ...common, cloth: "#584838", clothDark: "#33291f", leather: "#4a3a26", accent: "#b05a2a", hair: "#4a3420" };
    case "archer":
      return { ...common, cloth: "#48402c", clothDark: "#2c2618", leather: "#5a4426", accent: "#c0a040" };
    case "guard":
    case "captain":
      return { ...common, cloth: "#3d4652", clothDark: "#252b33", metal: "#a8b2be", metalDark: "#6a7480", accent: "#c8402a" };
    case "innkeeper":
      return { ...common, cloth: "#7a5236", clothDark: "#4c3220", accent: "#d8a860", hair: "#5a3a22" };
    case "merchant":
      return { ...common, cloth: "#6a5030", clothDark: "#42301c", accent: "#c89a40", hair: "#a08050" };
    case "priest":
      return { ...common, cloth: "#a89878", clothDark: "#6e6250", accent: "#e0c060", hair: "#c8c0b0" };
    case "ferryman":
      return { ...common, cloth: "#3a4a4a", clothDark: "#243030", leather: "#4a3a28", accent: "#6aa0a0" };
    case "civilian":
      return { ...common, cloth: "#6a5a48", clothDark: "#443828", accent: "#a08060" };
    case "skeleton":
    case "skeleton_captain":
      return { ...common, cloth: "#6a6258", clothDark: "#3e3830", metal: "#cfcabc", metalDark: "#8a8578", skin: "#ddd6c2", hair: "#000", accent: "#9aa0a8" };
    case "zombie":
      return { ...common, cloth: "#4a5240", clothDark: "#2c3226", skin: "#8a9a72", hair: "#2a2a22", accent: "#6a8a4a" };
    case "ghoul":
      return { ...common, cloth: "#3a4438", clothDark: "#222a22", skin: "#a8b49a", hair: "#1a1a16", accent: "#8ac060" };
    case "wraith":
    case "shadow":
      return { ...common, cloth: "#2a2e40", clothDark: "#151724", skin: "#aac8d8", hair: "#000", accent: "#7ad0ff" };
    case "gnoll":
      return { ...common, cloth: "#5a4a32", clothDark: "#382c1e", leather: "#4a3a26", skin: "#b09a6a", hair: "#6a5230", accent: "#c04a2a" };
    case "ogre":
      return { ...common, cloth: "#4a4030", clothDark: "#2c251c", skin: "#b09068", hair: "#3a2a1a", accent: "#8a3a2a" };
    case "troll":
      return { ...common, cloth: "#3a4a3a", clothDark: "#222c22", skin: "#8aa080", hair: "#2a3a2a", accent: "#5a8a5a" };
    case "spider":
      return { ...common, cloth: "#2a2228", clothDark: "#161216", skin: "#3a2a32", hair: "#000", accent: "#a02a3a" };
    case "gargoyle":
      return { ...common, cloth: "#4a4a50", clothDark: "#2a2a30", metal: "#6a6a72", metalDark: "#3a3a42", skin: "#5a5a62", hair: "#000", accent: "#8a2a2a" };
    case "cultist":
      return { ...common, cloth: "#3a2a3a", clothDark: "#22181f", accent: "#8a4a9a", hair: "#000" };
    case "blackguard":
      return { ...common, cloth: "#2a2a32", clothDark: "#16161c", metal: "#4a4a56", metalDark: "#2a2a32", accent: "#c02a3a" };
    case "warden":
      return { ...common, cloth: "#2a2630", clothDark: "#141218", metal: "#7a8492", metalDark: "#424a56", skin: "#c8d0d8", hair: "#000", accent: "#7ad0ff" };
    case "rat":
    case "kobold":
      return { ...common, cloth: "#4a4038", clothDark: "#2c2420", skin: "#8a7360", hair: "#3a3028", accent: "#b04a3a" };
    default:
      return { ...common, cloth: "#5a5a62", clothDark: "#33333a" };
  }
}

/* ------------------------------------------------------------------ utility */

function path(ctx: CanvasContext2DLike, pts: Array<[number, number]>, fill?: string, stroke?: string, lw = 2) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function ell(ctx: CanvasContext2DLike, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function shade(ctx: CanvasContext2DLike, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [s, c] of stops) g.addColorStop(s, c);
  return g;
}

function lighten(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function darken(hex: string, amt: number): string {
  return lighten(hex, -amt);
}

function shadowEllipse(ctx: CanvasContext2DLike, w: number) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.7, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.save();
  ctx.scale(1, 0.42);
  ctx.beginPath();
  ctx.arc(0, 0, w, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function taperLimb(
  ctx: CanvasContext2DLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  fill: string | CanvasGradient,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 0.5;
  const ny = (dx / len) * 0.5;
  path(
    ctx,
    [
      [x1 + nx * w1, y1 + ny * w1],
      [x2 + nx * w2, y2 + ny * w2],
      [x2 - nx * w2, y2 - ny * w2],
      [x1 - nx * w1, y1 - ny * w1],
    ],
    undefined as unknown as string,
  );
  ctx.fillStyle = fill;
  ctx.fill();
}

/* ------------------------------------------------------------------ weapons */

function drawSword(ctx: CanvasContext2DLike, x: number, y: number, angle: number, len: number, pal: Palette, twoHanded = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const bladeW = twoHanded ? 11 : 7;
  // blade
  const g = shade(ctx, -bladeW, 0, bladeW, 0, [[0, "#eef2f8"], [0.45, "#c2cbd6"], [1, "#7d8794"]]);
  path(
    ctx,
    [
      [-bladeW * 0.5, 0],
      [bladeW * 0.5, 0],
      [bladeW * 0.4, -len],
      [0, -len - 12],
      [-bladeW * 0.4, -len],
    ],
    g as unknown as string,
    "rgba(20,22,28,0.85)",
    1.6,
  );
  // fuller
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(-1.2, -len * 0.9, 2.4, len * 0.8);
  // guard
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-bladeW * 1.5, -2, bladeW * 3, 5);
  // grip
  taperLimb(ctx, 0, 3, 0, 16, 3.5, 3, shade(ctx, -3, 0, 3, 0, [[0, "#8a5a32"], [1, "#4a2e18"]]) as unknown as string);
  ctx.fillStyle = pal.accent;
  ell(ctx, 0, 18, 3.6, 3.6, pal.accent);
  ctx.restore();
}

export function drawMace(ctx: CanvasContext2DLike, x: number, y: number, angle: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  taperLimb(ctx, 0, 18, 0, -34, 3.6, 3, "#6a4a2a");
  const g = shade(ctx, -10, -50, 10, -34, [[0, "#d0d6de"], [1, "#6a7480"]]);
  ell(ctx, 0, -44, 9, 11, g as unknown as string);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    path(
      ctx,
      [
        [Math.cos(a) * 9, -44 + Math.sin(a) * 11],
        [Math.cos(a) * 15, -44 + Math.sin(a) * 17],
        [Math.cos(a + 0.4) * 9, -44 + Math.sin(a + 0.4) * 11],
      ],
      pal.metalDark,
    );
  }
  ctx.restore();
}

function drawStaff(ctx: CanvasContext2DLike, x: number, y: number, angle: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  taperLimb(ctx, 0, 34, 0, -92, 4, 3.2, shade(ctx, -4, 0, 4, 0, [[0, "#8a6a42"], [0.5, "#5a4028"], [1, "#33220f"]]) as unknown as string);
  // crook / crystal
  ctx.beginPath();
  ctx.arc(0, -96, 11, Math.PI * 0.15, Math.PI * 0.85);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  const g = ctx.createRadialGradient(0, -96, 0, 0, -96, 12);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.4, pal.accent);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -96, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBow(ctx: CanvasContext2DLike, x: number, y: number, angle: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.quadraticCurveTo(20, 0, 0, 46);
  ctx.strokeStyle = "#7a5a34";
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = "rgba(240,240,220,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.lineTo(0, 46);
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-1.5, -3, 3, 6);
  ctx.restore();
}

function drawShield(ctx: CanvasContext2DLike, x: number, y: number, pal: Palette, round = true) {
  ctx.save();
  ctx.translate(x, y);
  const g = shade(ctx, -16, -20, 16, 20, [[0, lighten(pal.metal, 20)], [0.6, pal.metal], [1, pal.metalDark]]);
  if (round) {
    ell(ctx, 0, 0, 17, 20, g as unknown as string);
    ctx.strokeStyle = "rgba(20,20,24,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    path(
      ctx,
      [
        [-15, -22],
        [15, -22],
        [15, 6],
        [0, 26],
        [-15, 6],
      ],
      g as unknown as string,
      "rgba(20,20,24,0.8)",
      2,
    );
    path(
      ctx,
      [
        [-9, -14],
        [9, -14],
        [9, 4],
        [0, 15],
        [-9, 4],
      ],
      pal.accent,
    );
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ humans */

export function drawHumanoid(ctx: CanvasContext2DLike, req: SpriteRequest): void {
  const model = req.model;
  const key = model.split("_").pop() ?? model;
  const p = pal(model);
  const scale = req.scale ?? 1;
  const frame = req.frame ?? "idle";
  const phase = req.phase ?? 0;
  const facing = req.facing ?? -0.5;
  // facing: flip horizontally when looking left
  const flip = Math.cos(facing) < -0.15 ? -1 : 1;
  const sideView = Math.abs(Math.cos(facing)) < 0.45;

  ctx.save();
  ctx.scale(scale * flip, scale);
  if (frame === "dead") {
    ctx.rotate(-Math.PI / 2.5);
    ctx.translate(-10, 6);
  }
  const bob = frame === "walk" ? Math.sin(phase * Math.PI * 2) * 2.2 : Math.sin(phase * Math.PI * 2) * 0.8;
  const swing = frame === "walk" ? Math.sin(phase * Math.PI * 2) * 8 : 0;
  const attack = frame === "attack" ? Math.sin(phase * Math.PI) : frame === "cast" ? 0.6 : 0;
  const hurt = frame === "hurt" ? 1 : 0;

  shadowEllipse(ctx, 30);

  ctx.translate(0, bob - hurt * 3);

  // cape / robe
  if (["mage", "cleric", "bard", "cultist", "wraith", "shadow", "priest", "druid", "warden"].includes(key)) {
    const sway = Math.sin(phase * Math.PI * 2) * 3;
    const g = shade(ctx, -26, -120, 30, 10, [
      [0, lighten(p.cloth, 18)],
      [0.5, p.cloth],
      [1, p.clothDark],
    ]);
    path(
      ctx,
      [
        [-14, -124],
        [14, -124],
        [24 + sway, -40],
        [30 + sway, 4],
        [-30 + sway, 4],
        [-24 + sway, -40],
      ],
      g as unknown as string,
      "rgba(12,12,18,0.75)",
      2,
    );
    // hem trim
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-30 + sway, 1);
    ctx.quadraticCurveTo(0, 8, 30 + sway, 1);
    ctx.stroke();
  }

  // legs
  const legY = -56;
  const stride = frame === "walk" ? 7 : 0;
  const legs = [
    { x: -7, sw: swing * 0.9 },
    { x: 7, sw: -swing * 0.9 },
  ];
  for (const [i, leg] of legs.entries()) {
    const lg = shade(ctx, -10, 0, 10, 0, [[0, darken(p.clothDark, -10)], [1, "#16161c"]]);
    taperLimb(ctx, leg.x, legY, leg.x + leg.sw * 0.6 + stride * (i ? 1 : -1) * 0.3, -14 + Math.abs(leg.sw) * 0.25, 7, 5, lg as unknown as string);
    // boot
    path(
      ctx,
      [
        [leg.x - 7 + leg.sw * 0.6 + stride * (i ? 1 : -1) * 0.3, -14],
        [leg.x + 7 + leg.sw * 0.6 + stride * (i ? 1 : -1) * 0.3, -14],
        [leg.x + 9 + leg.sw * 0.6, -6],
        [leg.x - 8 + leg.sw * 0.6, -6],
      ],
      p.leather,
    );
  }

  // torso
  const torsoG = shade(ctx, -22, -120, 22, -50, [
    [0, lighten(p.cloth, 26)],
    [0.45, p.cloth],
    [1, p.clothDark],
  ]);
  path(
    ctx,
    [
      [-17, -118],
      [17, -118],
      [21, -78],
      [15, -54],
      [-15, -54],
      [-21, -78],
    ],
    torsoG as unknown as string,
    "rgba(12,12,18,0.7)",
    2.2,
  );

  // armour details
  if (["fighter", "paladin", "guard", "captain", "blackguard", "warden", "skeleton_captain"].includes(key)) {
    // breastplate
    const mg = shade(ctx, -16, -116, 16, -58, [
      [0, lighten(p.metal, 30)],
      [0.5, p.metal],
      [1, p.metalDark],
    ]);
    path(
      ctx,
      [
        [-14, -114],
        [14, -114],
        [17, -84],
        [0, -62],
        [-17, -84],
      ],
      mg as unknown as string,
      "rgba(30,34,40,0.7)",
      1.6,
    );
    // rivets
    for (const [rx, ry] of [
      [-10, -108],
      [10, -108],
      [-13, -88],
      [13, -88],
    ]) {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.beginPath();
      ctx.arc(rx, ry, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (["cleric", "cultist", "priest", "bard", "mage", "druid"].includes(key)) {
    // robe robe-folds + belt
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = 1.6;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 8, -112);
      ctx.quadraticCurveTo(i * 10, -80, i * 12, -56);
      ctx.stroke();
    }
    ctx.fillStyle = p.accent;
    ctx.fillRect(-16, -74, 32, 5);
    ell(ctx, 0, -71.5, 4, 4, lighten(p.accent, 30));
  } else {
    // leather jerkin
    path(
      ctx,
      [
        [-15, -112],
        [15, -112],
        [17, -80],
        [0, -62],
        [-17, -80],
      ],
      shade(ctx, -16, -110, 16, -60, [[0, lighten(p.leather, 26)], [1, darken(p.leather, 20)]]) as unknown as string,
      "rgba(20,14,8,0.6)",
      1.5,
    );
    ctx.strokeStyle = "rgba(230,210,180,0.35)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-12, -100);
    ctx.lineTo(12, -100);
    ctx.moveTo(-13, -86);
    ctx.lineTo(13, -86);
    ctx.stroke();
  }

  // pauldrons
  for (const sx of [-1, 1]) {
    const g = shade(ctx, sx * 10, -124, sx * 26, -100, [[0, lighten(p.metal, 24)], [1, p.metalDark]]);
    ell(ctx, sx * 18, -114, 10, 8, g as unknown as string, sx * 0.3);
    ctx.strokeStyle = "rgba(16,16,20,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(sx * 18, -114, 10, 8, sx * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // arms
  const armY = -108;
  const leftArmAngle = frame === "walk" ? -swing * 0.5 : 0;
  const rightArmLift = attack * 40 + (frame === "cast" ? 72 : 0);
  // back arm
  taperLimb(ctx, -16, armY, -24 + leftArmAngle, -66, 6, 5, shade(ctx, -26, -110, -16, -66, [[0, p.cloth], [1, p.clothDark]]) as unknown as string);
  ell(ctx, -24 + leftArmAngle, -64, 4.4, 4.4, p.skin);

  // front arm
  const handX = 22;
  const handY = -66 - rightArmLift;
  taperLimb(ctx, 16, armY, handX, handY + 6, 6.5, 5, shade(ctx, 14, -110, 24, -66, [[0, lighten(p.cloth, 12)], [1, p.clothDark]]) as unknown as string);
  ell(ctx, handX, handY, 4.8, 4.8, p.skin);

  // weapon in the front hand
  const key2 = key;
  let weaponAngle = 0.12 + attack * 1.1;
  if (frame === "walk") weaponAngle = 0.25;
  if (frame === "hurt") weaponAngle = 0.6;
  if (["mage", "cleric", "druid", "cultist", "priest", "warden"].includes(key2)) {
    drawStaff(ctx, handX, handY - 8, 0.04 + attack * 0.25, p);
  } else if (["fighter", "paladin", "blackguard", "guard", "captain", "bandit", "skeleton_captain", "skeleton"].includes(key2)) {
    drawSword(ctx, handX + 2, handY, weaponAngle - 0.5, key2 === "blackguard" ? 74 : 62, p, key2 === "blackguard");
    if (key2 !== "skeleton") drawShield(ctx, handX - 12, handY + 16, p, key2 !== "paladin");
  } else if (key2 === "ranger") {
    drawBow(ctx, handX - 4, handY + 4, 0.1, p);
    drawSword(ctx, handX + 8, handY + 20, 0.9, 40, p);
  } else if (key2 === "thief" || key2 === "rogue") {
    drawSword(ctx, handX, handY + 6, 0.9 + attack * 0.7, 38, p);
  } else if (key2 === "bard") {
    drawStaff(ctx, handX, handY - 4, 0.1, { ...p, accent: "#e0a04a" });
  } else if (key2 === "innkeeper" || key2 === "merchant" || key2 === "civilian" || key2 === "ferryman") {
    // nothing in hand
  } else {
    drawSword(ctx, handX, handY, weaponAngle - 0.4, 54, p);
  }

  // head
  const headY = -138;
  const headR = 12.5;
  ell(ctx, 0, headY, headR, headR * 1.1, shade(ctx, -10, headY - 12, 10, headY + 10, [
    [0, lighten(p.skin, 16)],
    [0.6, p.skin],
    [1, SKIN_SHADOW[0]],
  ]) as unknown as string);
  // neck
  ctx.fillStyle = p.skin;
  ctx.fillRect(-4, -126, 8, 8);

  // hair / hood / helmet
  if (["mage", "cleric", "cultist", "wraith", "shadow", "priest", "druid", "bard", "warden"].includes(key)) {
    // hood
    const g = shade(ctx, -16, -156, 16, -120, [[0, lighten(p.cloth, 20)], [1, p.clothDark]]);
    ctx.beginPath();
    ctx.moveTo(-16, -128);
    ctx.quadraticCurveTo(-18, -158, 0, -160);
    ctx.quadraticCurveTo(18, -158, 16, -128);
    ctx.quadraticCurveTo(0, -120, -16, -128);
    ctx.fillStyle = g as unknown as string;
    ctx.fill();
    ctx.strokeStyle = "rgba(10,10,16,0.6)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // face shadow inside hood
    ctx.fillStyle = "rgba(10,8,14,0.45)";
    ctx.beginPath();
    ctx.ellipse(0, headY + 2, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (key !== "cultist") {
      // eyes catch the light
      ctx.fillStyle = key === "wraith" || key === "shadow" ? "#7ad0ff" : "#f0e0c0";
      ctx.beginPath();
      ctx.arc(-3.4, headY + 1, 1.5, 0, Math.PI * 2);
      ctx.arc(3.6, headY + 1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (["fighter", "paladin", "guard", "captain", "blackguard", "skeleton_captain"].includes(key)) {
    // helmet
    const g = shade(ctx, -14, -156, 14, -124, [[0, lighten(p.metal, 36)], [0.6, p.metal], [1, p.metalDark]]);
    path(
      ctx,
      [
        [-13, -134],
        [-11, -150],
        [0, -156],
        [11, -150],
        [13, -134],
        [13, -126],
        [-13, -126],
      ],
      g as unknown as string,
      "rgba(12,14,18,0.7)",
      1.6,
    );
    // visor slit
    if (key !== "skeleton_captain") {
      ctx.fillStyle = "rgba(8,8,12,0.85)";
      ctx.fillRect(-9, -138, 18, 3.2);
      ctx.fillStyle = p.accent;
      ctx.fillRect(-9, -130, 18, 1.6);
    } else {
      ctx.fillStyle = "rgba(8,8,10,0.9)";
      ctx.fillRect(-8, -138, 16, 5);
      ctx.fillStyle = "#7ad0ff";
      ctx.beginPath();
      ctx.arc(-3.5, -135.5, 1.8, 0, Math.PI * 2);
      ctx.arc(3.5, -135.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // nose guard
    ctx.fillStyle = p.metalDark;
    ctx.fillRect(-1.6, -136, 3.2, 10);
  } else if (key === "skeleton" || key === "zombie" || key === "ghoul") {
    // skull / rotten face
    ctx.fillStyle = key === "zombie" ? "#7a8a62" : "#e2dcc8";
    ctx.beginPath();
    ctx.ellipse(0, headY + 2, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(10,8,8,0.9)";
    ctx.beginPath();
    ctx.ellipse(-4, headY + 1, 3.2, 3.6, 0, 0, Math.PI * 2);
    ctx.ellipse(4.4, headY + 1, 3.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (key !== "ghoul") {
      ctx.fillStyle = "#111";
      ctx.fillRect(-3, headY + 8, 7, 2.4);
    } else {
      // ghoul maw
      ctx.fillStyle = "#2a1414";
      ctx.beginPath();
      ctx.ellipse(0, headY + 8, 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8e0c8";
      for (let i = -2; i <= 2; i++) ctx.fillRect(i * 2.4 - 0.8, headY + 5, 1.6, 3);
    }
  } else if (key === "gnoll" || key === "ogre" || key === "troll" || key === "rat" || key === "kobold") {
    // animal head
    const hg = shade(ctx, -14, -152, 14, -120, [[0, lighten(p.skin, 18)], [1, darken(p.skin, 24)]]);
    ell(ctx, 0, headY + 2, 13, 12, hg as unknown as string);
    // muzzle
    ell(ctx, 2, headY + 9, 8, 6, darken(p.skin, 18));
    ctx.fillStyle = "#1a1210";
    ell(ctx, 4, headY + 7, 2.2, 1.8, "#1a1210");
    // ears
    if (key === "gnoll") {
      path(ctx, [[-11, headY - 4], [-18, headY - 22], [-4, headY - 10]], p.skin);
      path(ctx, [[11, headY - 4], [18, headY - 22], [4, headY - 10]], p.skin);
    }
    // eyes
    ctx.fillStyle = "#e8c04a";
    ctx.beginPath();
    ctx.arc(-4, headY, 2.2, 0, Math.PI * 2);
    ctx.arc(5, headY, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // teeth
    ctx.fillStyle = "#efe6cc";
    for (let i = -1; i <= 1; i++) ctx.fillRect(i * 3.4, headY + 11, 2, 3.4);
  } else if (["ranger", "druid", "bard", "bandit", "archer", "ferryman"].includes(key)) {
    // hair + hood-less
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.ellipse(0, headY - 4, 13, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-13, headY - 5, 5, 12);
    ctx.fillRect(8, headY - 5, 5, 12);
  } else {
    // plain hair
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.ellipse(0, headY - 3, 12.5, 10, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // eyes for uncovered faces
  if (!["mage", "cleric", "cultist", "wraith", "shadow", "priest", "druid", "bard", "warden", "fighter", "paladin", "guard", "captain", "blackguard", "skeleton_captain", "skeleton", "zombie", "gnoll", "ogre", "troll", "rat", "kobold", "ghoul"].includes(key)) {
    ctx.fillStyle = "rgba(20,16,14,0.85)";
    ctx.beginPath();
    ctx.arc(-4, headY, 1.7, 0, Math.PI * 2);
    ctx.arc(4.4, headY, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // rim light along the left silhouette
  ctx.strokeStyle = "rgba(200,220,255,0.28)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-18, -116);
  ctx.quadraticCurveTo(-24, -80, -16, -56);
  ctx.stroke();

  if (frame === "cast" || frame === "attack") {
    // motion arc
    ctx.strokeStyle = `${p.accent}88`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(24, -80, 40, -1.2 + attack, 0.6 + attack);
    ctx.stroke();
  }

  ctx.restore();

  if (req.flash && req.flash > 0) {
    ctx.save();
    ctx.globalAlpha = req.flash * 0.5;
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#ff5a4a";
    ctx.beginPath();
    ctx.ellipse(0, -74 * scale, 34 * scale, 76 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  void sideView;
}

/* ---------------------------------------------------------------- monsters */

export function drawMonster(ctx: CanvasContext2DLike, req: SpriteRequest): void {
  const key = req.model.split("_").pop() ?? req.model;
  const p = pal(req.model);
  const scale = req.scale ?? 1;
  const frame = req.frame ?? "idle";
  const phase = req.phase ?? 0;
  const facing = req.facing ?? -0.5;
  const flip = Math.cos(facing) < -0.15 ? -1 : 1;
  const bob = Math.sin(phase * Math.PI * 2) * 1.6;
  const lunge = frame === "attack" ? Math.sin(phase * Math.PI) : 0;

  ctx.save();
  ctx.scale(scale * flip, scale);
  if (frame === "dead") {
    ctx.rotate(-Math.PI / 2.4);
    ctx.translate(-14, 8);
  }

  switch (key) {
    case "rat": {
      shadowEllipse(ctx, 26);
      ctx.translate(lunge * 6, bob);
      // body
      ell(ctx, 0, -18, 24, 13, shade(ctx, -20, -30, 20, -6, [[0, "#8a7360"], [1, "#4a3a30"]]) as unknown as string);
      // head
      ell(ctx, 20, -20, 10, 8, "#8a7360");
      ell(ctx, 27, -18, 4.5, 4, "#6a5444");
      // ears
      ell(ctx, 17, -27, 4.5, 4.5, "#7a6252");
      // tail
      ctx.strokeStyle = "#8a7360";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-22, -16);
      ctx.quadraticCurveTo(-38, -24 + Math.sin(phase * 6) * 5, -46, -10);
      ctx.stroke();
      // legs
      ctx.fillStyle = "#6a5444";
      for (const lx of [-14, -4, 8]) ctx.fillRect(lx, -8, 4, 8);
      // eye
      ctx.fillStyle = "#e04a3a";
      ell(ctx, 23, -22, 2, 2, "#e04a3a");
      break;
    }
    case "kobold": {
      shadowEllipse(ctx, 22);
      ctx.translate(0, bob - lunge * 4);
      taperLimb(ctx, -6, -40, -10, -8, 5, 4, "#6a5a48");
      taperLimb(ctx, 6, -40, 10, -8, 5, 4, "#6a5a48");
      path(ctx, [[-12, -70], [12, -70], [16, -38], [-16, -38]], "#4a4038", "rgba(10,8,6,0.6)", 1.6);
      ell(ctx, 0, -78, 10, 9, "#8a7360");
      // snout + horns
      ell(ctx, 6, -76, 6, 4, "#7a6350");
      path(ctx, [[-8, -84], [-12, -94], [-4, -86]], "#c8b8a0");
      path(ctx, [[8, -84], [12, -94], [4, -86]], "#c8b8a0");
      ctx.fillStyle = "#e8c04a";
      ell(ctx, -3, -80, 1.8, 1.8, "#e8c04a");
      ell(ctx, 4, -80, 1.8, 1.8, "#e8c04a");
      // spear
      drawSword(ctx, 18, -46, -0.5, 40, p);
      break;
    }
    case "gnoll": {
      shadowEllipse(ctx, 30);
      ctx.translate(0, bob - lunge * 3);
      taperLimb(ctx, -8, -56, -12 + Math.sin(phase * 6) * 6, -8, 7, 6, "#5a4a32");
      taperLimb(ctx, 8, -56, 12 - Math.sin(phase * 6) * 6, -8, 7, 6, "#5a4a32");
      path(ctx, [[-20, -112], [20, -112], [24, -60], [-24, -60]], "#5a4a32", "rgba(10,8,6,0.6)", 2);
      // hide straps
      ctx.strokeStyle = "#7a5a30";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, -104);
      ctx.lineTo(18, -70);
      ctx.stroke();
      // arms
      taperLimb(ctx, -18, -104, -28, -64, 6, 5, "#5a4a32");
      taperLimb(ctx, 18, -104, 26, -70 - lunge * 18, 6.5, 5, "#5a4a32");
      // hyena head
      ell(ctx, 0, -126, 15, 14, shade(ctx, -14, -140, 14, -110, [[0, "#c0a878"], [1, "#8a7452"]]) as unknown as string);
      ell(ctx, 6, -118, 9, 6, "#a08a5c");
      // mane
      ctx.fillStyle = "#7a5a30";
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.9 + (i / 8) * Math.PI * 1.2;
        ctx.lineTo(Math.cos(a) * 20, -126 + Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a + 0.2) * 12, -126 + Math.sin(a + 0.2) * 10);
      }
      ctx.fill();
      ctx.fillStyle = "#e8c04a";
      ell(ctx, -4, -128, 2.4, 2.4, "#e8c04a");
      ell(ctx, 5, -128, 2.4, 2.4, "#e8c04a");
      // axe
      drawAxe(ctx, 26, -70, -0.4 - lunge, p);
      break;
    }
    case "skeleton":
    case "skeleton_captain": {
      shadowEllipse(ctx, 28);
      ctx.translate(0, bob);
      const bone = "#ddd6c2";
      const boneDark = "#a8a08c";
      // legs
      for (const sx of [-1, 1]) {
        ctx.strokeStyle = bone;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sx * 7, -56);
        ctx.lineTo(sx * 8 + Math.sin(phase * 6 + sx) * 3, -32);
        ctx.lineTo(sx * 9, -8);
        ctx.stroke();
        ctx.fillStyle = boneDark;
        ctx.fillRect(sx * 9 - 6, -8, 12, 5);
      }
      // ribcage
      ctx.fillStyle = bone;
      ctx.beginPath();
      ctx.ellipse(0, -96, 16, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3a3830";
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-15, -112 + i * 7, 30, 2.6);
        ctx.fillRect(-15, -112 + i * 7, 2, 7);
        ctx.fillRect(13, -112 + i * 7, 2, 7);
      }
      // spine
      ctx.fillStyle = boneDark;
      ctx.fillRect(-2, -122, 4, 44);
      // arms
      for (const sx of [-1, 1]) {
        ctx.strokeStyle = bone;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(sx * 14, -114);
        ctx.lineTo(sx * 24, -92);
        ctx.lineTo(sx * 28, -70 - (sx > 0 ? lunge * 20 : 0));
        ctx.stroke();
      }
      // skull
      ell(ctx, 0, -134, 11, 12, bone);
      ctx.fillStyle = "#1a1814";
      ell(ctx, -4, -136, 3, 3.4, "#1a1814");
      ell(ctx, 4, -136, 3, 3.4, "#1a1814");
      ctx.fillRect(-4, -128, 8, 2);
      if (key === "skeleton_captain") {
        // helmet + cloak + sword
        path(ctx, [[-12, -140], [-10, -152], [0, -158], [10, -152], [12, -140]], "#8a8578", "rgba(20,20,26,0.7)", 1.4);
        ctx.fillStyle = "#5a3020";
        path(ctx, [[-14, -122], [14, -122], [22, -60], [-22, -60]], "#5a3020");
        drawSword(ctx, 26, -70, -0.4 - lunge, 74, p, true);
      } else {
        drawSword(ctx, 26, -70, 0.2 - lunge * 0.6, 48, p);
      }
      break;
    }
    case "zombie": {
      shadowEllipse(ctx, 28);
      const sway = Math.sin(phase * 3) * 3;
      ctx.translate(0, bob);
      ctx.rotate(sway * 0.01);
      taperLimb(ctx, -8, -54, -12, -8, 8, 6, "#3a4230");
      taperLimb(ctx, 8, -54, 12, -8, 8, 6, "#3a4230");
      path(ctx, [[-18, -112], [18, -112], [22, -58], [-22, -58]], "#4a5240", "rgba(8,10,6,0.6)", 2);
      // exposed ribs
      ctx.fillStyle = "#8a9a72";
      ctx.fillRect(-4, -104, 10, 22);
      // arms out
      taperLimb(ctx, -16, -104, -34, -96 + sway, 6, 5, "#6a7a58");
      taperLimb(ctx, 16, -104, 34, -92 - sway, 6, 5, "#6a7a58");
      ell(ctx, -36, -96, 5, 5, "#8a9a72");
      ell(ctx, 36, -92, 5, 5, "#8a9a72");
      ell(ctx, 0, -128, 12, 13, "#8a9a72");
      ctx.fillStyle = "#1a1a12";
      ell(ctx, -4, -130, 2.4, 2.4, "#1a1a12");
      ell(ctx, 4, -130, 2.4, 2.4, "#1a1a12");
      ctx.fillRect(-5, -120, 10, 3);
      break;
    }
    case "ghoul": {
      shadowEllipse(ctx, 26);
      ctx.translate(0, bob);
      // hunched pose
      ctx.save();
      ctx.rotate(-0.18);
      taperLimb(ctx, -8, -48, -16, -8, 7, 5, "#3a4438");
      taperLimb(ctx, 8, -48, 16, -8, 7, 5, "#3a4438");
      path(ctx, [[-18, -96], [16, -100], [20, -50], [-20, -46]], "#3a4438");
      taperLimb(ctx, -16, -94, -30, -52, 6, 4, "#a8b49a");
      taperLimb(ctx, 16, -98, 32, -58 - lunge * 16, 6, 4, "#a8b49a");
      // claws
      ctx.strokeStyle = "#e8e0c8";
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(32, -58 - lunge * 16);
        ctx.lineTo(38 + i * 3, -46 - lunge * 16 + i * 4);
        ctx.stroke();
      }
      ell(ctx, 2, -108, 11, 12, "#a8b49a");
      ctx.fillStyle = "#2a1414";
      ell(ctx, 2, -102, 6, 5, "#2a1414");
      ctx.fillStyle = "#efe6cc";
      for (let i = -2; i <= 2; i++) ctx.fillRect(i * 2.6 - 1, -106, 1.8, 4);
      ctx.fillStyle = "#e04a3a";
      ell(ctx, -2, -110, 2, 2, "#e04a3a");
      ell(ctx, 6, -110, 2, 2, "#e04a3a");
      ctx.restore();
      break;
    }
    case "wraith":
    case "shadow": {
      shadowEllipse(ctx, 24);
      const float = Math.sin(phase * 2) * 4;
      ctx.translate(0, -10 + float);
      const g = shade(ctx, 0, -150, 0, 0, [
        [0, "rgba(90,110,140,0.85)"],
        [0.5, "rgba(40,50,70,0.8)"],
        [1, "rgba(10,12,20,0)"],
      ]);
      path(
        ctx,
        [
          [0, -150],
          [22, -120],
          [30, -60],
          [22, -6],
          [0, 6],
          [-22, -6],
          [-30, -60],
          [-22, -120],
        ],
        g as unknown as string,
      );
      // hood void
      ctx.fillStyle = "rgba(6,8,14,0.92)";
      ctx.beginPath();
      ctx.ellipse(2, -128, 13, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = key === "shadow" ? "#ff6a4a" : "#7ad0ff";
      ell(ctx, -2, -132, 2.6, 3.4, key === "shadow" ? "#ff6a4a" : "#7ad0ff");
      ell(ctx, 7, -132, 2.6, 3.4, key === "shadow" ? "#ff6a4a" : "#7ad0ff");
      // tattered arms
      ctx.strokeStyle = "rgba(70,90,120,0.7)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-20, -110);
      ctx.quadraticCurveTo(-42, -96, -36, -76);
      ctx.moveTo(20, -110);
      ctx.quadraticCurveTo(44, -92, 38, -70 - lunge * 14);
      ctx.stroke();
      break;
    }
    case "ogre": {
      shadowEllipse(ctx, 40);
      ctx.translate(0, bob - lunge * 4);
      taperLimb(ctx, -14, -76, -18, -8, 12, 10, "#4a4030");
      taperLimb(ctx, 14, -76, 18, -8, 12, 10, "#4a4030");
      // belly
      ell(ctx, 0, -104, 34, 40, shade(ctx, -30, -140, 30, -70, [[0, "#c8a87c"], [1, "#7a5c40"]]) as unknown as string);
      // loincloth
      path(ctx, [[-26, -76], [26, -76], [22, -52], [-22, -52]], "#4a4030");
      // arms
      taperLimb(ctx, -28, -130, -44, -70, 12, 9, "#b09068");
      taperLimb(ctx, 28, -130, 46, -66 - lunge * 20, 13, 10, "#b09068");
      // club
      ctx.save();
      ctx.translate(46, -66 - lunge * 20);
      ctx.rotate(-0.3 - lunge * 0.9);
      taperLimb(ctx, 0, 20, 0, -60, 9, 14, "#5a4028");
      ell(ctx, 0, -64, 15, 18, "#6a4c30");
      ctx.restore();
      // head
      ell(ctx, 0, -158, 20, 18, "#b09068");
      ctx.fillStyle = "#3a2a1a";
      ctx.beginPath();
      ctx.ellipse(0, -166, 20, 12, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a120c";
      ell(ctx, -7, -158, 3, 3.4, "#1a120c");
      ell(ctx, 8, -158, 3, 3.4, "#1a120c");
      // grin
      ctx.fillStyle = "#e8dcc0";
      for (let i = -2; i <= 2; i++) ctx.fillRect(i * 4, -148, 2.6, 5);
      break;
    }
    case "spider": {
      shadowEllipse(ctx, 34);
      ctx.translate(0, bob);
      // legs
      ctx.strokeStyle = "#2a2228";
      ctx.lineWidth = 4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const baseY = -34 - i * 4;
          const lift = Math.sin(phase * Math.PI * 2 + i * 1.6) * 5;
          ctx.beginPath();
          ctx.moveTo(0, baseY);
          ctx.quadraticCurveTo(side * 26, baseY - 24 - lift, side * 42, -6 - lift);
          ctx.stroke();
        }
      }
      // abdomen
      ell(ctx, -8, -44, 24, 18, shade(ctx, -24, -60, 8, -28, [[0, "#4a3a42"], [1, "#1a1218"]]) as unknown as string);
      // markings
      ctx.fillStyle = "#a02a3a";
      ell(ctx, -12, -46, 5, 4, "#a02a3a");
      ell(ctx, -4, -52, 3, 2.4, "#a02a3a");
      // head
      ell(ctx, 22, -40, 13, 11, "#3a2a32");
      ctx.fillStyle = "#e0e8ff";
      for (const [ex, ey] of [
        [24, -44],
        [30, -42],
        [24, -38],
        [30, -36],
      ])
        ell(ctx, ex, ey, 1.8, 1.8, "#e0e8ff");
      // fangs
      ctx.strokeStyle = "#e8e0d0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, -32);
      ctx.lineTo(27, -24);
      ctx.moveTo(34, -33);
      ctx.lineTo(32, -25);
      ctx.stroke();
      break;
    }
    case "troll": {
      shadowEllipse(ctx, 36);
      ctx.translate(0, bob - lunge * 3);
      taperLimb(ctx, -12, -84, -18, -8, 9, 7, "#3a4a3a");
      taperLimb(ctx, 12, -84, 18, -8, 9, 7, "#3a4a3a");
      // long body
      path(ctx, [[-24, -158], [24, -158], [30, -88], [-30, -88]], "#8aa080", "rgba(8,10,8,0.5)", 2);
      // ribs / ridges
      ctx.strokeStyle = "rgba(50,70,50,0.6)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-20, -146 + i * 10);
        ctx.quadraticCurveTo(0, -140 + i * 10, 20, -146 + i * 10);
        ctx.stroke();
      }
      taperLimb(ctx, -24, -152, -48, -96, 8, 6, "#8aa080");
      taperLimb(ctx, 24, -152, 52, -100 - lunge * 16, 9, 7, "#8aa080");
      // claws
      ctx.strokeStyle = "#e8e0c8";
      ctx.lineWidth = 2.4;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(52, -100 - lunge * 16);
        ctx.lineTo(60 + i * 3, -84 - lunge * 16 + i * 5);
        ctx.stroke();
      }
      // head
      ell(ctx, 2, -178, 14, 16, "#8aa080");
      ell(ctx, 10, -170, 9, 6, "#7a9070");
      ctx.fillStyle = "#e8c04a";
      ell(ctx, -2, -182, 2.6, 2.6, "#e8c04a");
      ell(ctx, 8, -182, 2.6, 2.6, "#e8c04a");
      ctx.fillStyle = "#e8dcc0";
      for (let i = -1; i <= 1; i++) ctx.fillRect(i * 4 + 6, -166, 2.4, 4.4);
      break;
    }
    case "gargoyle": {
      shadowEllipse(ctx, 30);
      ctx.translate(0, bob);
      // wings
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.fillStyle = "#3a3a42";
        ctx.beginPath();
        ctx.moveTo(10, -120);
        ctx.quadraticCurveTo(48, -160, 54, -110);
        ctx.quadraticCurveTo(44, -118, 40, -96);
        ctx.quadraticCurveTo(30, -104, 22, -84);
        ctx.quadraticCurveTo(16, -100, 10, -120);
        ctx.fill();
        ctx.strokeStyle = "rgba(20,20,24,0.7)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      // body
      path(ctx, [[-16, -110], [16, -110], [20, -56], [-20, -56]], "#55555f", "rgba(10,10,14,0.6)", 2);
      taperLimb(ctx, -10, -56, -16, -8, 8, 6, "#4a4a54");
      taperLimb(ctx, 10, -56, 16, -8, 8, 6, "#4a4a54");
      taperLimb(ctx, -16, -104, -30, -66, 6, 5, "#5a5a64");
      taperLimb(ctx, 16, -104, 30, -70 - lunge * 16, 6, 5, "#5a5a64");
      // horns + head
      ell(ctx, 0, -126, 12, 11, "#5a5a64");
      path(ctx, [[-6, -134], [-12, -152], [-2, -138]], "#6a6a74");
      path(ctx, [[6, -134], [12, -152], [2, -138]], "#6a6a74");
      ctx.fillStyle = "#ff5a3a";
      ell(ctx, -4, -126, 2.2, 2.2, "#ff5a3a");
      ell(ctx, 4, -126, 2.2, 2.2, "#ff5a3a");
      // tail
      ctx.strokeStyle = "#4a4a54";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-16, -60);
      ctx.quadraticCurveTo(-36, -40, -30, -20);
      ctx.stroke();
      break;
    }
    case "cultist": {
      shadowEllipse(ctx, 26);
      ctx.translate(0, bob);
      const robe = shade(ctx, -22, -120, 22, 0, [[0, "#4a3350"], [1, "#221620"]]);
      path(ctx, [[-14, -128], [14, -128], [26, -6], [-26, -6]], robe as unknown as string, "rgba(8,6,10,0.7)", 2);
      ctx.strokeStyle = "#8a4a9a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-24, -8);
      ctx.quadraticCurveTo(0, 0, 24, -8);
      ctx.stroke();
      // sigil on chest
      ctx.strokeStyle = "#b06ac8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -96, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9, -96);
      ctx.lineTo(9, -96);
      ctx.stroke();
      // hood
      path(ctx, [[-14, -128], [-16, -152], [0, -158], [16, -152], [14, -128]], "#3a2740");
      ctx.fillStyle = "rgba(4,4,8,0.92)";
      ctx.beginPath();
      ctx.ellipse(0, -136, 9, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b06ac8";
      ell(ctx, -3, -136, 1.6, 2, "#b06ac8");
      ell(ctx, 3.4, -136, 1.6, 2, "#b06ac8");
      // dagger, dripping
      drawSword(ctx, 16, -84 - lunge * 14, 1.0, 30, { ...p, accent: "#8a4a9a" });
      break;
    }
    case "blackguard": {
      shadowEllipse(ctx, 32);
      ctx.translate(0, bob - lunge * 3);
      // cape
      const cape = shade(ctx, -24, -150, 24, 0, [[0, "#3a2a32"], [1, "#120e14"]]);
      path(ctx, [[-18, -150], [18, -150], [30, -20], [-30, -20]], cape as unknown as string);
      taperLimb(ctx, -9, -60, -12, -8, 8, 6, "#1a1a20");
      taperLimb(ctx, 9, -60, 12, -8, 8, 6, "#1a1a20");
      // plate
      path(ctx, [[-20, -140], [20, -140], [24, -70], [-24, -70]], "#2a2a32", "rgba(8,8,12,0.8)", 2);
      ctx.fillStyle = "#4a4a56";
      path(ctx, [[-16, -136], [16, -136], [20, -94], [0, -74], [-20, -94]], "#4a4a56");
      // spikes
      ctx.fillStyle = "#6a6a78";
      for (const sx of [-1, 1]) {
        path(ctx, [[sx * 18, -142], [sx * 26, -160], [sx * 12, -146]], "#6a6a78");
      }
      // helm
      path(ctx, [[-12, -150], [-10, -168], [0, -174], [10, -168], [12, -150], [12, -142], [-12, -142]], "#3a3a44");
      ctx.fillStyle = "#c02a3a";
      ctx.fillRect(-8, -156, 16, 2.6);
      // greatsword
      drawSword(ctx, 28, -96, -0.6 - lunge * 0.9, 96, p, true);
      break;
    }
    case "warden": {
      shadowEllipse(ctx, 40);
      ctx.translate(0, bob);
      const aura = ctx.createRadialGradient(0, -100, 10, 0, -100, 90);
      aura.addColorStop(0, "rgba(120,200,255,0.18)");
      aura.addColorStop(1, "rgba(120,200,255,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -100, 90, 0, Math.PI * 2);
      ctx.fill();
      // tattered robe
      const robe = shade(ctx, -30, -170, 30, 0, [[0, "#4a4652"], [0.5, "#2a2630"], [1, "#100e14"]]);
      path(ctx, [[-22, -170], [22, -170], [34, -30], [24, 4], [-24, 4], [-34, -30]], robe as unknown as string, "rgba(8,8,12,0.8)", 2);
      // ribbed armour
      ctx.fillStyle = "#7a8492";
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(-20 + i * 0.6, -160 + i * 11, 40 - i * 1.2, 6);
        ctx.fillStyle = i % 2 ? "#6a7480" : "#7a8492";
      }
      // shoulder spikes
      for (const sx of [-1, 1]) {
        path(ctx, [[sx * 20, -168], [sx * 38, -190], [sx * 16, -156]], "#8a94a2");
        path(ctx, [[sx * 24, -166], [sx * 44, -172], [sx * 18, -154]], "#7a8492");
      }
      // arms
      taperLimb(ctx, -24, -160, -44, -104, 9, 7, "#5a6470");
      taperLimb(ctx, 24, -160, 48, -108 - lunge * 16, 10, 8, "#5a6470");
      // helm with void
      path(ctx, [[-16, -196], [-14, -222], [0, -232], [14, -222], [16, -196], [12, -182], [-12, -182]], "#5a6470", "rgba(10,12,16,0.8)", 2);
      ctx.fillStyle = "rgba(4,6,10,0.95)";
      ctx.fillRect(-11, -212, 22, 12);
      ctx.fillStyle = "#9ae0ff";
      ell(ctx, -5, -206, 2.6, 3.4, "#9ae0ff");
      ell(ctx, 5, -206, 2.6, 3.4, "#9ae0ff");
      // gate blade
      ctx.save();
      ctx.translate(48, -104);
      ctx.rotate(-0.5 - lunge * 0.8);
      const bg = shade(ctx, -8, 0, 8, 0, [[0, "#dff4ff"], [0.5, "#8ac8e8"], [1, "#3a6080"]]);
      path(ctx, [[-7, 0], [7, 0], [5, -110], [0, -126], [-5, -110]], bg as unknown as string, "rgba(10,20,30,0.7)", 1.6);
      ctx.fillStyle = "rgba(150,230,255,0.5)";
      ctx.fillRect(-1.5, -110, 3, 104);
      ctx.restore();
      break;
    }
    default: {
      // fall back to a humanoid silhouette so unknown ids still render
      drawHumanoid(ctx, req);
      return;
    }
  }

  if (frame === "attack" && lunge > 0.3) {
    ctx.strokeStyle = "rgba(255,240,220,0.5)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(20, -70, 30, -0.9, 0.3);
    ctx.stroke();
  }
  ctx.restore();

  if (req.flash && req.flash > 0) {
    ctx.save();
    ctx.globalAlpha = req.flash * 0.5;
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#ff5a4a";
    ctx.beginPath();
    ctx.ellipse(0, -70 * scale, 34 * scale, 70 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawAxe(ctx: CanvasContext2DLike, x: number, y: number, angle: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  taperLimb(ctx, 0, 22, 0, -46, 4, 4, "#6a4a2a");
  // head
  const g = shade(ctx, -20, -56, 4, -30, [[0, "#c8d0da"], [1, "#7a8490"]]);
  path(ctx, [[0, -52], [-16, -48], [-20, -36], [-16, -26], [0, -30]], g as unknown as string, "rgba(16,18,22,0.8)", 1.6);
  path(ctx, [[0, -52], [10, -46], [10, -32], [0, -30]], pal.metalDark);
  ctx.restore();
}

/** Paint a portrait bust, 128x128 logical units, for the HUD. */
export function drawPortrait(ctx: CanvasContext2DLike, model: string, size = 128): void {
  const p = pal(model);
  const key = model.split("_").pop() ?? model;
  // backdrop
  const bg = ctx.createRadialGradient(size * 0.4, size * 0.35, size * 0.05, size * 0.5, size * 0.5, size * 0.8);
  bg.addColorStop(0, "#3a3428");
  bg.addColorStop(0.6, "#221f1a");
  bg.addColorStop(1, "#0e0d0b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size * 0.92);
  const s = size / 118;
  ctx.scale(s, s);

  // shoulders
  const torso = ctx.createLinearGradient(-40, -90, 40, 0);
  torso.addColorStop(0, lighten(p.cloth, 22));
  torso.addColorStop(0.6, p.cloth);
  torso.addColorStop(1, p.clothDark);
  path(ctx, [[-46, 0], [46, 0], [38, -58], [12, -70], [-12, -70], [-38, -58]], torso as unknown as string, "rgba(8,8,12,0.7)", 2);
  // collar
  path(ctx, [[-20, -70], [20, -70], [14, -56], [-14, -56]], darken(p.cloth, 28));
  // pauldrons
  for (const sx of [-1, 1]) {
    const g = shade(ctx, sx * 18, -76, sx * 44, -40, [[0, lighten(p.metal, 26)], [1, p.metalDark]]);
    ell(ctx, sx * 34, -56, 14, 12, g as unknown as string, sx * 0.3);
  }
  // neck
  ctx.fillStyle = p.skin;
  ctx.fillRect(-9, -86, 18, 20);
  // head
  const headY = -100;
  const hg = shade(ctx, -18, headY - 20, 18, headY + 22, [
    [0, lighten(p.skin, 18)],
    [0.6, p.skin],
    [1, darken(p.skin, 26)],
  ]);
  ctx.beginPath();
  ctx.ellipse(0, headY, 20, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = hg as unknown as string;
  ctx.fill();
  // jaw shadow
  ctx.fillStyle = "rgba(0,0,0,0.10)";
  ctx.beginPath();
  ctx.ellipse(0, headY + 12, 14, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // hair / helm / hood
  if (["mage", "cleric", "cultist", "priest", "wraith", "shadow", "druid", "bard", "warden"].includes(key)) {
    const hood = shade(ctx, -30, -130, 30, -60, [[0, lighten(p.cloth, 16)], [1, p.clothDark]]);
    ctx.beginPath();
    ctx.moveTo(-30, -74);
    ctx.quadraticCurveTo(-34, -128, 0, -134);
    ctx.quadraticCurveTo(34, -128, 30, -74);
    ctx.quadraticCurveTo(0, -64, -30, -74);
    ctx.fillStyle = hood as unknown as string;
    ctx.fill();
    ctx.strokeStyle = "rgba(8,8,12,0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(6,6,10,0.55)";
    ctx.beginPath();
    ctx.ellipse(0, headY + 2, 15, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = key === "wraith" || key === "shadow" ? "#7ad0ff" : "#f2e6c8";
    ell(ctx, -6, headY - 1, 2.6, 3.2, key === "wraith" || key === "shadow" ? "#7ad0ff" : "#f2e6c8");
    ell(ctx, 6, headY - 1, 2.6, 3.2, key === "wraith" || key === "shadow" ? "#7ad0ff" : "#f2e6c8");
  } else if (["fighter", "paladin", "guard", "captain", "blackguard", "skeleton_captain"].includes(key)) {
    const helm = shade(ctx, -22, -128, 22, -70, [[0, lighten(p.metal, 34)], [0.6, p.metal], [1, p.metalDark]]);
    path(
      ctx,
      [
        [-21, -94],
        [-18, -118],
        [0, -126],
        [18, -118],
        [21, -94],
        [21, -70],
        [-21, -70],
      ],
      helm as unknown as string,
      "rgba(8,10,14,0.7)",
      2,
    );
    ctx.fillStyle = "rgba(6,8,12,0.9)";
    ctx.fillRect(-15, -100, 30, 6);
    ctx.fillStyle = p.accent;
    ctx.fillRect(-15, -88, 30, 3);
    ctx.fillStyle = p.metalDark;
    ctx.fillRect(-2.6, -100, 5.2, 22);
    if (key === "skeleton_captain") {
      ctx.fillStyle = "#7ad0ff";
      ell(ctx, -6, -97, 2.4, 2.8, "#7ad0ff");
      ell(ctx, 6, -97, 2.4, 2.8, "#7ad0ff");
    }
  } else if (["skeleton", "zombie", "ghoul"].includes(key)) {
    ctx.fillStyle = key === "zombie" ? "#7a8a62" : "#e2dcc8";
    ctx.beginPath();
    ctx.ellipse(0, headY + 2, 18, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(8,8,10,0.92)";
    ell(ctx, -7, headY - 2, 5.4, 6, "#12100e");
    ell(ctx, 7, headY - 2, 5.4, 6, "#12100e");
    ctx.fillStyle = "#f2e8cc";
    ell(ctx, -7, headY - 2, 1.6, 2, "#f2e8cc");
    ell(ctx, 7, headY - 2, 1.6, 2, "#f2e8cc");
    ctx.fillStyle = "#1a1612";
    ctx.fillRect(-6, headY + 10, 12, 3);
  } else if (["gnoll", "ogre", "troll", "rat", "kobold"].includes(key)) {
    ctx.fillStyle = darken(p.skin, 22);
    ctx.beginPath();
    ctx.ellipse(0, headY + 4, 21, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // muzzle
    ell(ctx, 2, headY + 14, 13, 9, p.skin);
    ctx.fillStyle = "#1a1210";
    ell(ctx, 3, headY + 10, 2.6, 2, "#1a1210");
    if (key === "gnoll") {
      path(ctx, [[-16, headY - 8], [-30, headY - 34], [-6, headY - 16]], p.skin);
      path(ctx, [[16, headY - 8], [30, headY - 34], [6, headY - 16]], p.skin);
    }
    ctx.fillStyle = "#e8c04a";
    ell(ctx, -6, headY - 2, 3, 3, "#e8c04a");
    ell(ctx, 8, headY - 2, 3, 3, "#e8c04a");
    ctx.fillStyle = "#efe6cc";
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 4.4 + 2, headY + 16, 3, 5.6);
  } else {
    // plain hair
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.ellipse(0, headY - 8, 21, 18, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-21, headY - 8, 7, 22);
    ctx.fillRect(14, headY - 8, 7, 22);
    // eyes + brows
    ctx.fillStyle = "rgba(20,16,14,0.9)";
    ell(ctx, -7, headY, 2.6, 2, "#201814");
    ell(ctx, 7, headY, 2.6, 2, "#201814");
    ctx.strokeStyle = "rgba(30,22,16,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, headY - 7);
    ctx.lineTo(-3, headY - 8);
    ctx.moveTo(3, headY - 8);
    ctx.lineTo(12, headY - 7);
    ctx.stroke();
    // nose + mouth
    ctx.strokeStyle = "rgba(90,60,44,0.7)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, headY + 2);
    ctx.lineTo(-1.5, headY + 9);
    ctx.stroke();
    ctx.strokeStyle = "rgba(70,40,32,0.8)";
    ctx.beginPath();
    ctx.moveTo(-5, headY + 15);
    ctx.quadraticCurveTo(0, headY + 17, 5, headY + 15);
    ctx.stroke();
  }

  // rim light
  ctx.strokeStyle = "rgba(210,225,255,0.22)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, headY, 20, 24, 0, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  ctx.restore();

  // vignette
  const vg = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, size, size);
}
