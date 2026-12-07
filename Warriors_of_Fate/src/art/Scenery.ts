import { Painter, P, Color, dark, bright, mix } from './Painter';
import { HORIZON_Y } from '../core/types';

export type Theme = 'forest' | 'burning' | 'castle' | 'river' | 'slope' | 'bridge' | 'ship' | 'palace' | 'road';

export interface SceneryLayers {
  sky: Painter;
  far: Painter;
  mid: Painter;
  near: Painter;
  ground: Painter;
}

/** Deterministic pseudo-random so the stage art never changes between loads. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Tileable: the left and right 24px must match so the layer can loop seamlessly. */
const TILE_W = 512;
const LAYER_H = 216;

function pines(p: Painter, y: number, scale: number, col: Color, colDark: Color, seed: number, step: number): void {
  const r = rng(seed);
  for (let x = -20; x < TILE_W + 20; x += step) {
    const h = (26 + r() * 18) * scale;
    const trunkW = Math.max(2, Math.round(2 * scale));
    // trunk
    p.rect(x - trunkW / 2, y - h * 0.35, trunkW, h * 0.4, colDark);
    // stacked triangles
    const layers = 3;
    for (let i = 0; i < layers; i++) {
      const t = i / layers;
      const ly = y - h * (0.28 + t * 0.5);
      const lw = (h * 0.62) * (1 - t * 0.42);
      p.poly(
        [
          [x - lw, ly + h * 0.16],
          [x, ly - h * 0.28],
          [x + lw, ly + h * 0.16],
        ],
        i === 0 ? colDark : col
      );
    }
  }
}

function mountainRange(p: Painter, baseY: number, height: number, col: Color, seed: number): void {
  const r = rng(seed);
  const lit = bright(col, 0.34);
  const shade = dark(col, 0.38);
  let x = -40;
  while (x < TILE_W + 40) {
    const w = 70 + r() * 90;
    const hh = height * (0.6 + r() * 0.6);
    const peak = [x + w * 0.45, baseY - hh];
    // shaded body
    p.poly([[x, baseY], peak, [x + w * 0.7, baseY - hh * 0.72], [x + w, baseY]], col);
    // sunlit left face catches the light
    p.poly([[x, baseY], peak, [x + w * 0.34, baseY - hh * 0.42], [x + w * 0.16, baseY]], lit);
    // dark right face
    p.poly([[x + w * 0.34, baseY - hh * 0.42], peak, [x + w * 0.7, baseY - hh * 0.72], [x + w, baseY], [x + w * 0.55, baseY]], shade);
    // snow / rock ridge along the crest
    p.stroke(peak[0] - w * 0.1, peak[1] + hh * 0.12, peak[0], peak[1], 1, bright(lit, 0.18));
    x += w * 0.62;
  }
}

function cloudBank(p: Painter, y: number, col: Color, seed: number): void {
  const r = rng(seed);
  const lit = bright(col, 0.18);
  const under = dark(col, 0.16);
  // flat-bottomed strata clouds: a few low lobes, darker underside, lit crown
  for (let x = -80; x < TILE_W + 80; x += 130) {
    if (r() > 0.82) continue;
    const w = 54 + r() * 56;
    const h = 3 + r() * 4;
    const yy = y + r() * 10;
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const lx = x + (t - 0.5) * w;
      const lw = w * (0.16 + r() * 0.12);
      const lh = h * (0.55 + Math.sin(t * Math.PI) * 0.75);
      p.ellipse(lx, yy + 1, lw, lh * 0.7, under);
      p.ellipse(lx, yy, lw, lh, col);
      p.ellipse(lx, yy - lh * 0.4, lw * 0.72, lh * 0.6, lit);
    }
    p.rect(x - w * 0.4, yy + h * 0.55, w * 0.8, 1, under);
  }
}

function hills(p: Painter, baseY: number, col: Color, seed: number, amp = 22): void {
  const r = rng(seed);
  const pts: number[][] = [];
  for (let x = -20; x <= TILE_W + 20; x += 48) {
    pts.push([x, baseY - amp * (0.5 + r())]);
  }
  pts.push([TILE_W + 20, baseY + 40], [-20, baseY + 40]);
  p.poly(pts, col);
}

function wallWithBattlements(p: Painter, y: number, h: number, col: Color, colLight: Color, colDark: Color): void {
  p.rect(0, y, TILE_W, h, col);
  // brick texture
  for (let by = y + 4; by < y + h; by += 7) {
    p.rect(0, by, TILE_W, 1, colDark);
    const off = (Math.floor(by / 7) % 2) * 9;
    for (let bx = off; bx < TILE_W; bx += 18) {
      p.rect(bx, by, 1, 7, colDark);
    }
  }
  // crenellations
  for (let x = 0; x < TILE_W; x += 26) {
    p.rect(x, y - 10, 16, 10, colLight);
    p.rect(x, y - 10, 16, 2, bright(colLight, 0.25));
  }
  // top highlight
  p.rect(0, y, TILE_W, 2, colLight);
}

function bannerPole(p: Painter, x: number, top: number, bottom: number, banner: Color, trim: Color, frame = 0): void {
  p.rect(x, top, 3, bottom - top, 0x4a2d16);
  p.rect(x, top - 3, 3, 4, P.gold);
  const sway = Math.sin(frame) * 1.5;
  p.poly(
    [
      [x + 3, top + 2],
      [x + 34 + sway, top + 6],
      [x + 31 + sway, top + 58],
      [x + 3, top + 52],
    ],
    banner
  );
  p.poly(
    [
      [x + 3, top + 2],
      [x + 34 + sway, top + 6],
      [x + 33 + sway, top + 14],
      [x + 3, top + 11],
    ],
    trim
  );
  // tag
  p.rect(x + 12, top + 22, 14, 20, dark(banner, 0.35));
  p.rect(x + 12, top + 22, 14, 2, trim);
}

function cherryBlossoms(p: Painter, y: number, seed: number, col: Color): void {
  const r = rng(seed);
  for (let i = 0; i < 60; i++) {
    const x = r() * TILE_W;
    const yy = y + r() * 26;
    p.ellipse(x, yy, 1 + r() * 1.6, 1 + r() * 1.2, col);
  }
}

export function buildScenery(theme: Theme, seed = 7): SceneryLayers {
  const sky = new Painter(TILE_W, LAYER_H);
  const far = new Painter(TILE_W, LAYER_H);
  const mid = new Painter(TILE_W, LAYER_H);
  const near = new Painter(TILE_W, LAYER_H);
  const ground = new Painter(TILE_W, LAYER_H);
  const r = rng(seed);

  const H = HORIZON_Y;

  const skyGradient = (top: Color, bottom: Color) => {
    for (let y = 0; y < H + 6; y++) {
      const t = y / (H + 6);
      sky.rect(0, y, TILE_W, 1, mix(top, bottom, t));
    }
  };

  switch (theme) {
    case 'burning': {
      skyGradient(0x2a1020, 0xd4552a);
      cloudBank(sky, 38, 0x8a3a2a, 11);
      cloudBank(sky, 62, 0xb0552e, 12);
      mountainRange(far, H, 40, 0x43202c, 3);
      far.rect(0, H - 6, TILE_W, 8, 0x3a1a24);
      pines(mid, H + 4, 1.15, 0x2b1a20, 0x1d1116, 21, 42);
      // burning tree trunks + flames
      for (let x = 10; x < TILE_W; x += 96) {
        mid.rect(x, H - 44, 5, 50, 0x2a1a16);
        mid.poly([[x - 10, H - 30], [x + 2, H - 62], [x + 14, H - 26]], 0x2a1a16);
        for (let i = 0; i < 3; i++) {
          const fx = x + r() * 16 - 4;
          const fy = H - 30 - r() * 22;
          mid.poly([[fx - 3, fy + 8], [fx, fy - 8], [fx + 3, fy + 8]], i % 2 ? 0xffae3a : 0xf4652a);
        }
      }
      for (const x of [40, 330, 452]) bannerPole(mid, x, H - 78, H + 4, 0x7a1f1c, 0xd9a13a);
      // embers
      for (let i = 0; i < 50; i++) mid.px(r() * TILE_W, H - 20 - r() * 70, 0xffb347);
      break;
    }
    case 'castle':
    case 'palace': {
      skyGradient(theme === 'palace' ? 0x1b1b3a : 0x27364f, theme === 'palace' ? 0x5a3f6b : 0x9fb2c9);
      if (theme === 'palace') {
        cloudBank(sky, 40, 0x3a2f55, 5);
        hills(far, H, 0x2a2340, 7, 26);
      } else {
        cloudBank(sky, 34, 0x6b7f99, 5);
        mountainRange(far, H, 46, 0x3c4c60, 9);
        hills(far, H, 0x33445a, 7, 18);
      }
      // city wall
      wallWithBattlements(mid, H - 46, 52, theme === 'palace' ? 0x5b3a52 : 0x4e5568, 0x6f778c, 0x353b4a);
      // gate towers
      for (const gx of [80, 300]) {
        mid.poly([[gx - 40, H - 50], [gx, H - 92], [gx + 40, H - 50]], theme === 'palace' ? 0x8f2f4a : 0x2f3a52);
        mid.rect(gx - 34, H - 50, 68, 16, theme === 'palace' ? 0x6b2338 : 0x39425a);
        mid.rect(gx - 28, H - 44, 56, 4, 0x1a1a22);
        mid.poly([[gx - 44, H - 92], [gx - 20, H - 104], [gx + 20, H - 104], [gx + 44, H - 92]], 0x22242e);
      }
      for (const x of [26, 236, 448]) bannerPole(mid, x, H - 84, H + 4, 0x2b3f6b, 0xd9a13a);
      break;
    }
    case 'river':
    case 'bridge': {
      skyGradient(0x24405e, 0xc6d6d2);
      cloudBank(sky, 30, 0xd9e6e4, 3);
      cloudBank(sky, 52, 0xb9cdd2, 4);
      mountainRange(far, H - 8, 52, 0x4a6a78, 13);
      mountainRange(far, H - 2, 34, 0x38575f, 14);
      hills(far, H + 2, 0x2f4a4a, 15, 12);
      // water band
      for (let y = H - 6; y < H + 22; y++) {
        const t = (y - (H - 6)) / 28;
        mid.rect(0, y, TILE_W, 1, mix(0x3f6f86, 0x1f3d52, t));
      }
      for (let i = 0; i < 70; i++) {
        const x = r() * TILE_W;
        const y = H - 4 + r() * 24;
        mid.rect(x, y, 6 + r() * 12, 1, 0x7fb0c0);
      }
      // reeds on the bank
      if (theme === 'river') {
        for (let x = 0; x < TILE_W; x += 12) {
          const hh = 8 + r() * 10;
          mid.rect(x, H + 14 - hh, 1, hh, 0x3e5a3a);
          mid.rect(x - 1, H + 14 - hh, 3, 2, 0x8a7a4a);
        }
        for (const x of [44, 300]) bannerPole(mid, x, H - 74, H + 18, 0x2b3f6b, 0xd9a13a);
      } else {
        // bridge railing behind the deck
        for (let x = 6; x < TILE_W; x += 60) {
          mid.rect(x, H - 8, 5, 22, 0x5a3a1e);
          mid.poly([[x - 6, H - 14], [x + 2, H - 26], [x + 10, H - 14]], 0x5a3a1e);
        }
        mid.rect(0, H - 12, TILE_W, 3, 0x7a5228);
      }
      break;
    }
    case 'ship': {
      skyGradient(0x1d1a30, 0x8a4a3a);
      cloudBank(sky, 44, 0x5a3040, 8);
      mountainRange(far, H, 34, 0x2f2438, 17);
      // ocean
      for (let y = H - 10; y < H + 30; y++) {
        const t = (y - (H - 10)) / 40;
        mid.rect(0, y, TILE_W, 1, mix(0x2a3b5a, 0x121a2c, t));
      }
      for (let i = 0; i < 90; i++) {
        mid.rect(r() * TILE_W, H - 8 + r() * 34, 8 + r() * 16, 1, 0x4a6a8a);
      }
      // masts + sails on the far ship
      for (let x = 40; x < TILE_W; x += 200) {
        mid.rect(x, H - 76, 3, 84, 0x3a2a1a);
        mid.poly([[x + 3, H - 72], [x + 56, H - 34], [x + 3, H - 6]], 0xcfc0a0);
        mid.poly([[x + 3, H - 72], [x + 24, H - 54], [x + 3, H - 40]], 0xb0a084);
        mid.line(x + 3, H - 72, x + 56, H - 34, 0x8a7a5a);
      }
      // ship deck rail
      for (let x = 0; x < TILE_W; x += 22) {
        mid.rect(x, H - 2, 2, 12, 0x8a5a2e);
      }
      mid.rect(0, H - 6, TILE_W, 3, 0x8a5a2e);
      break;
    }
    case 'road': {
      skyGradient(0x1a1c2e, 0x6a4a52);
      cloudBank(sky, 40, 0x3f2f44, 9);
      mountainRange(far, H, 40, 0x2a2234, 19);
      pines(mid, H + 4, 1.0, 0x241c28, 0x18121c, 23, 56);
      for (const x of [60, 380]) bannerPole(mid, x, H - 70, H + 4, 0x6b1f1c, 0xd9a13a);
      break;
    }
    default: {
      // forest (Bowang slope)
      skyGradient(0x2a3f5e, 0xdcc9a8);
      cloudBank(sky, 26, 0xe9dcc4, 1);
      cloudBank(sky, 46, 0xcbb98f, 2);
      mountainRange(far, H - 4, 48, 0x5c6a7a, 5);
      mountainRange(far, H, 30, 0x46566a, 6);
      hills(far, H + 2, 0x3e4e46, 8, 14);
      // bamboo / pine forest mid
      pines(mid, H + 8, 1.35, 0x2a4630, 0x1c2f24, 30, 34);
      pines(mid, H + 6, 1.0, 0x2e4a34, 0x20362a, 31, 46);
      for (let x = 0; x < TILE_W; x += 118) {
        // bamboo stalks
        for (let b = 0; b < 3; b++) {
          const bx = x + b * 7 + r() * 4;
          const bh = 40 + r() * 24;
          mid.rect(bx, H - bh + 10, 2, bh, 0x6b8a3a);
          for (let k = 0; k < 3; k++) {
            const ly = H - bh + 16 + k * 12;
            mid.poly([[bx, ly], [bx - 9, ly - 5], [bx - 2, ly + 1]], 0x4a6a28);
          }
        }
      }
      for (const x of [70, 372]) bannerPole(mid, x, H - 76, H + 4, 0x1f3a60, 0xd9a13a);
      // camp tents
      for (const tx of [200, 455]) {
        mid.poly([[tx - 34, H + 2], [tx, H - 40], [tx + 34, H + 2]], 0x3a4a3a);
        mid.poly([[tx - 34, H + 2], [tx, H - 40], [tx + 2, H + 2]], 0x2c3a2e);
        mid.rect(tx - 2, H - 56, 2, 16, 0x5a3a1e);
        mid.poly([[tx, H - 56], [tx + 16, H - 52], [tx, H - 44]], 0x8f2f28);
      }
      // wooden fence + lanterns near
      for (let x = 0; x < TILE_W; x += 26) {
        near.rect(x, H + 30, 4, 20, 0x5a3a1e);
        near.rect(x - 1, H + 28, 6, 3, 0x7a5228);
      }
      near.rect(0, H + 34, TILE_W, 3, 0x6b4524);
      near.rect(0, H + 42, TILE_W, 2, 0x4a2f18);
      cherryBlossoms(near, H + 10, 33, 0xe9b7c4);
      break;
    }
    case 'slope': {
      skyGradient(0x35506b, 0xe8d2a8);
      cloudBank(sky, 30, 0xf0e2c8, 41);
      mountainRange(far, H, 54, 0x55647a, 42);
      hills(far, H + 4, 0x4a5a52, 43, 20);
      pines(mid, H + 6, 1.1, 0x2b4632, 0x1d3227, 44, 38);
      for (const x of [90, 400]) bannerPole(mid, x, H - 72, H + 4, 0x2b3f6b, 0xd9a13a);
      break;
    }
  }

  /* ---------------- ground (walkable belt) ---------------- */
  const gTop = H;
  const groundTopColors: Record<Theme, [Color, Color, Color]> = {
    forest: [0x5a5236, 0x6e6442, 0x4a4330],
    burning: [0x4a352c, 0x5a4034, 0x38251f],
    castle: [0x5a5a62, 0x6b6b74, 0x45454d],
    palace: [0x6b3a52, 0x7c4a62, 0x4d2a3c],
    river: [0x5a5236, 0x6e6442, 0x46402c],
    bridge: [0x6b4a2a, 0x8a6238, 0x4a3018],
    ship: [0x6b4a2a, 0x8a6238, 0x4a3018],
    slope: [0x5e5a3a, 0x736e48, 0x4a4630],
    road: [0x4a4048, 0x5c5058, 0x38303a],
  };
  const [gBase, gLight, gDark] = groundTopColors[theme];

  const gr = rng(seed * 13 + 5);
  const deck = theme === 'bridge' || theme === 'ship';

  if (deck) {
    /* ---------------- wooden deck ---------------- */
    for (let y = gTop; y < LAYER_H; y++) {
      const t = (y - gTop) / (LAYER_H - gTop);
      ground.rect(0, y, TILE_W, 1, mix(0x9a6d3e, 0x3c2410, t * 0.9));
    }
    for (let x = 0; x < TILE_W; x += 18) {
      ground.rect(x, gTop, 2, LAYER_H - gTop, 0x2e1a0c);
      ground.rect(x + 2, gTop, 1, LAYER_H - gTop, 0x8a5f34);
    }
    for (let y = gTop + 7; y < LAYER_H; y += 9) {
      ground.rect(0, y, TILE_W, 1, 0x4a2d16);
      ground.rect(0, y + 1, TILE_W, 1, 0x9c7444);
    }
    // nails + plank grain
    for (let i = 0; i < 120; i++) {
      const x = gr() * TILE_W;
      const y = gTop + gr() * (LAYER_H - gTop);
      ground.rect(x, y, 4 + gr() * 5, 1, 0x6b4524);
      if (gr() > 0.82) ground.px(x, y, 0xc9a670);
    }
    for (let x = 6; x < TILE_W; x += 18) {
      for (let y = gTop + 6; y < LAYER_H; y += 9) ground.px(x, y, 0x1e1108);
    }
  } else {
    /* ---------------- earth belt ---------------- */
    // base gradient with a slight left-to-right tint shift so it never reads flat
    for (let y = gTop; y < LAYER_H; y++) {
      const t = (y - gTop) / (LAYER_H - gTop);
      for (let x = 0; x < TILE_W; x += 8) {
        const w = (Math.sin((x + y * 3) * 0.02) + 1) * 0.5;
        ground.rect(x, y, 8, 1, mix(mix(gLight, gDark, t * 0.92), mix(gBase, gDark, t * 0.9), w * 0.35));
      }
    }
    // a worn dirt track winds through the belt
    const trackY = (x: number) =>
      gTop + 30 + Math.sin(x * 0.012) * 6 + Math.sin(x * 0.031 + 1.3) * 3;
    for (let x = 0; x < TILE_W; x++) {
      const cy = Math.round(trackY(x));
      for (let d = -9; d <= 9; d++) {
        const k = 1 - Math.abs(d) / 10;
        ground.px(x, cy + d, mix(gBase, 0xa08a5c, 0.22 * k), 90);
      }
      if (x % 3 === 0) ground.px(x, cy - 9, dark(gDark, 0.15), 150);
      if (x % 4 === 0) ground.px(x, cy + 9, mix(gDark, 0x000000, 0.2), 150);
    }
    // clods and pebbles: light top + dark bottom so they read as 3D
    for (let i = 0; i < 260; i++) {
      const x = gr() * TILE_W;
      const y = gTop + 3 + gr() * (LAYER_H - gTop - 6);
      const rw = 1 + gr() * 2.6;
      if (gr() > 0.45) {
        ground.ellipse(x, y, rw, rw * 0.7, mix(gLight, 0xdcd0ae, 0.35));
        ground.ellipse(x, y + 1, rw, rw * 0.5, dark(gDark, 0.25));
        ground.px(x - rw * 0.4, y - rw * 0.3, bright(gLight, 0.3));
      } else {
        ground.ellipse(x, y, rw, rw * 0.6, dark(gBase, 0.2));
        ground.px(x, y - 1, bright(gLight, 0.2));
      }
    }
    // sparse tufts: low contrast so they read as texture, not decoration
    for (let i = 0; i < 110; i++) {
      const x = gr() * TILE_W;
      const y = gTop + 4 + gr() * (LAYER_H - gTop - 6);
      const green = mix(gDark, 0x4a6030, 0.55 + gr() * 0.25);
      const tall = 1 + gr() * 1.6;
      ground.px(x, y - tall, green);
      ground.px(x, y - tall + 1, green);
      if (gr() > 0.6) ground.px(x + 1, y - tall + 1, dark(green, 0.25));
    }
    // a handful of dry clumps, kept dark and small
    for (let i = 0; i < 26; i++) {
      const x = gr() * TILE_W;
      const y = gTop + 12 + gr() * (LAYER_H - gTop - 16);
      ground.ellipse(x + 1, y + 1, 2.4, 1, dark(gDark, 0.45), 110);
      for (let k = -1; k <= 1; k++) {
        ground.px(x + k, y - 1 - Math.abs(k), mix(gBase, 0x6b6b3c, 0.4));
        ground.px(x + k, y - Math.abs(k), mix(gBase, 0x6b6b3c, 0.25));
      }
    }
    // cracks in the dry earth
    for (let i = 0; i < 22; i++) {
      let x = gr() * TILE_W;
      let y = gTop + 14 + gr() * (LAYER_H - gTop - 22);
      for (let k = 0; k < 6; k++) {
        ground.px(x, y, dark(gBase, 0.45), 150);
        x += gr() * 3 - 1.5;
        y += gr() * 2 - 0.6;
      }
    }
    // grass verge along the top edge of the belt
    for (let x = 0; x < TILE_W; x++) {
      const h = 2 + ((x * 7) % 3) + ((x * 13) % 2);
      ground.rect(x, gTop - h + 1, 1, h, mix(gDark, 0x3f5528, 0.6));
      if ((x * 5) % 4 === 0) ground.px(x, gTop - h, 0x5e7a38);
    }
  }

  /* ---------------- `near` layer: scrub line + contact shadow ---------------- */
  {
    const nr = rng(seed * 31 + 11);
    // low bushes sitting just below the horizon give the belt real depth
    for (let x = -20; x < TILE_W + 20; x += 23) {
      if (nr() > 0.72) continue;
      const bw = 9 + nr() * 13;
      const bh = 4 + nr() * 6;
      const bx = x + nr() * 10;
      const by = gTop + 1 + nr() * 2;
      near.ellipse(bx, by, bw * 0.5, bh * 0.6, 0x22301f);
      near.ellipse(bx - bw * 0.12, by - bh * 0.22, bw * 0.4, bh * 0.5, 0x33472b);
      near.ellipse(bx - bw * 0.2, by - bh * 0.34, bw * 0.22, bh * 0.3, 0x4a6236);
      for (let k = 0; k < 7; k++) {
        const tx = bx - bw * 0.4 + nr() * bw * 0.8;
        near.rect(tx, by - bh * 0.5 - nr() * bh * 0.5, 1, 2 + nr() * 3, 0x3d5730);
      }
    }
    // thin AO gradient under the horizon, sells the ground plane
    for (let y = gTop - 1; y < gTop + 7; y++) {
      const a = Math.round(70 * (1 - (y - (gTop - 1)) / 8));
      near.rect(0, y, TILE_W, 1, 0x10140e, a);
    }
    // occasional taller grass clump for silhouette variety
    for (let x = 12; x < TILE_W; x += 78) {
      const hh = 10 + nr() * 8;
      for (let k = 0; k < 5; k++) {
        const gx = x + k * 2 + nr() * 2;
        near.stroke(gx, gTop, gx + nr() * 4 - 2, gTop - hh * (0.5 + nr() * 0.5), 1, k % 2 ? 0x4d6b38 : 0x35502a);
      }
    }
  }

  // darker foreground band so the belt reads as a receding plane
  for (let y = LAYER_H - 26; y < LAYER_H; y++) {
    ground.rect(0, y, TILE_W, 1, mix(gDark, 0x000000, (y - (LAYER_H - 26)) / 42), 120);
  }

  return { sky, far, mid, near, ground };
}

export { TILE_W };
