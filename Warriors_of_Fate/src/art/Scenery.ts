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
  let x = -40;
  while (x < TILE_W + 40) {
    const w = 70 + r() * 90;
    const hh = height * (0.6 + r() * 0.6);
    p.poly(
      [
        [x, baseY],
        [x + w * 0.45, baseY - hh],
        [x + w * 0.7, baseY - hh * 0.72],
        [x + w, baseY],
      ],
      col
    );
    x += w * 0.62;
  }
}

function cloudBank(p: Painter, y: number, col: Color, seed: number): void {
  const r = rng(seed);
  for (let x = -60; x < TILE_W + 60; x += 90) {
    const w = 60 + r() * 70;
    const h = 6 + r() * 7;
    p.ellipse(x, y + r() * 8, w * 0.5, h, col);
    p.ellipse(x + w * 0.28, y - h * 0.35, w * 0.32, h * 0.8, col);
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

  for (let y = gTop; y < LAYER_H; y++) {
    const t = (y - gTop) / (LAYER_H - gTop);
    ground.rect(0, y, TILE_W, 1, mix(gLight, gDark, t * 0.9));
  }
  // grass / dirt speckles, cliffs and stones
  const gr = rng(seed * 13 + 5);
  const deck = theme === 'bridge' || theme === 'ship';
  if (!deck) for (let i = 0; i < 420; i++) {
    const x = gr() * TILE_W;
    const y = gTop + 4 + gr() * (LAYER_H - gTop - 4);
    const len = 1 + gr() * 3;
    ground.rect(x, y, len, 1, gr() > 0.5 ? gBase : gDark);
  }
  // path ruts
  if (!deck) for (let x = 0; x < TILE_W; x += 5) {
    const y = gTop + 26 + Math.sin(x * 0.03) * 3 + Math.sin(x * 0.011) * 5;
    ground.rect(x, y, 4, 1, dark(gBase, 0.18));
  }
  // wooden decking for bridge / ship stages
  if (theme === 'bridge' || theme === 'ship') {
    for (let y = gTop; y < LAYER_H; y++) {
      const t = (y - gTop) / (LAYER_H - gTop);
      ground.rect(0, y, TILE_W, 1, mix(0x8a6238, 0x3c2410, t * 0.85));
    }
    for (let x = 0; x < TILE_W; x += 18) {
      ground.rect(x, gTop, 2, LAYER_H - gTop, 0x3a2110);
    }
    for (let y = gTop + 6; y < LAYER_H; y += 9) {
      ground.rect(0, y, TILE_W, 1, 0x5a3a1e);
    }
    for (let i = 0; i < 40; i++) {
      const x = gr() * TILE_W;
      const y = gTop + gr() * (LAYER_H - gTop);
      ground.rect(x, y, 6, 1, 0x9c7444);
    }
  }

  // grass verge at the top of the belt
  if (!deck) for (let x = 0; x < TILE_W; x += 4) {
    const h = 2 + ((x * 7) % 3);
    ground.rect(x, gTop - h + 1, 3, h, mix(gDark, 0x3a4a28, 0.55));
    ground.rect(x, gTop - h + 1, 3, 1, 0x546b36);
  }
  // scattered stones and tufts on the belt
  if (!deck) for (let i = 0; i < 90; i++) {
    const x = gr() * TILE_W;
    const y = gTop + 6 + gr() * (LAYER_H - gTop - 10);
    if (gr() > 0.55) {
      ground.ellipse(x, y, 1.5 + gr() * 2, 1 + gr() * 1.2, mix(gLight, 0xffffff, 0.15));
      ground.px(x, y + 1, dark(gBase, 0.3));
    } else {
      for (let k = 0; k < 3; k++) ground.rect(x + k, y - 3 - gr() * 2, 1, 4, mix(gDark, 0x4a6a30, 0.6));
    }
  }
  // darker bottom for foreground depth
  for (let y = LAYER_H - 22; y < LAYER_H; y++) {
    ground.rect(0, y, TILE_W, 1, mix(gDark, 0x000000, (y - (LAYER_H - 22)) / 60));
  }

  return { sky, far, mid, near, ground };
}

export { TILE_W };
