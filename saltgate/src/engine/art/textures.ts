/**
 * Procedural texture atlas for Saltgate.
 *
 * Everything the world is made of is painted here at load time: flagstones,
 * ashlar walls, planks, water, marble, carpets, grass. Textures are tileable
 * and drawn with layered noise so surfaces read well under an isometric camera
 * with strong directional light.
 *
 * The module is canvas-implementation agnostic: pass any 2D context factory
 * (browser `document.createElement("canvas")` or a node canvas in the art
 * harness).
 */
export interface Canvas2DLike {
  width: number;
  height: number;
  getContext(type: "2d"): CanvasContext2DLike;
  toDataURL?: (type?: string) => string;
}

export interface CanvasContext2DLike {
  // note: createImageData is optional and looked up dynamically
  canvas: Canvas2DLike;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  globalAlpha: number;
  globalCompositeOperation: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  filter: string;
  shadowBlur: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  scale(x: number, y: number): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradientLike;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradientLike;
  createPattern(image: Canvas2DLike, repeat: string): CanvasPattern | null;
  getImageData(x: number, y: number, w: number, h: number): ImageDataLike;
  putImageData(data: ImageDataLike, x: number, y: number): void;
  drawImage(image: Canvas2DLike, ...args: number[]): void;
  setTransform?(a: number, b: number, c: number, d: number, e: number, f: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
}

export interface CanvasGradientLike {
  addColorStop(stop: number, color: string): void;
}
export interface ImageDataLike {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type CanvasFactory = (w: number, h: number) => Canvas2DLike;

export const browserCanvas: CanvasFactory = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c as unknown as Canvas2DLike;
};

/** Deterministic noise so textures are identical every load. */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function speckle(ctx: CanvasContext2DLike, w: number, h: number, amount: number, alpha: number, seed = 1) {
  for (let i = 0; i < amount; i++) {
    const x = hash(i * 3.7 + seed) * w;
    const y = hash(i * 7.13 + seed * 2) * h;
    const a = hash(i * 11.3 + seed) * alpha;
    const dark = hash(i * 5.1 + seed) > 0.5;
    ctx.fillStyle = dark ? `rgba(0,0,0,${a})` : `rgba(255,244,220,${a * 0.7})`;
    ctx.fillRect(x, y, 1 + Math.floor(hash(i) * 2), 1 + Math.floor(hash(i + 9) * 2));
  }
}

/** Soft mottled wash, for organic surfaces. */
function mottle(ctx: CanvasContext2DLike, w: number, h: number, count: number, colors: string[], seed = 3) {
  for (let i = 0; i < count; i++) {
    const x = hash(i * 2.3 + seed) * w;
    const y = hash(i * 4.7 + seed) * h;
    const r = 8 + hash(i * 9.1) * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colors[i % colors.length]);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ------------------------------------------------------------------ floors */

export function stoneFloorTexture(make: CanvasFactory, variant: "warm" | "cool" | "marble" = "warm", size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const warm = variant === "warm";
  const cool = variant === "cool";
  ctx.fillStyle = variant === "marble" ? "#b9b3a4" : warm ? "#3a342c" : cool ? "#2f3238" : "#39332c";
  ctx.fillRect(0, 0, size, size);
  const cells = 4;
  const cs = size / cells;
  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const jitter = variant === "marble" ? 0 : hash(gx * 31 + gy * 17) * 3;
      const b = 0.82 + hash(gx * 13 + gy * 29) * 0.35;
      let r: number, g: number, bl: number;
      if (variant === "marble") {
        r = 198 * b; g = 190 * b; bl = 172 * b;
      } else if (cool) {
        r = 84 * b; g = 90 * b; bl = 100 * b;
      } else {
        r = 108 * b; g = 98 * b; bl = 84 * b;
      }
      const grad = ctx.createLinearGradient(gx * cs, gy * cs, gx * cs + cs, gy * cs + cs);
      grad.addColorStop(0, `rgb(${r + 18},${g + 16},${bl + 12})`);
      grad.addColorStop(1, `rgb(${r - 12},${g - 12},${bl - 10})`);
      ctx.fillStyle = grad;
      const inset = 3 + jitter;
      ctx.fillRect(gx * cs + inset, gy * cs + inset, cs - inset * 2, cs - inset * 2);
      // bevel
      ctx.strokeStyle = "rgba(255,240,210,0.10)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx * cs + inset, gy * cs + cs - inset);
      ctx.lineTo(gx * cs + inset, gy * cs + inset);
      ctx.lineTo(gx * cs + cs - inset, gy * cs + inset);
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.moveTo(gx * cs + cs - inset, gy * cs + inset);
      ctx.lineTo(gx * cs + cs - inset, gy * cs + cs - inset);
      ctx.lineTo(gx * cs + inset, gy * cs + cs - inset);
      ctx.stroke();
      // cracks
      if (hash(gx * 5 + gy * 77) > 0.55) {
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        let cx = gx * cs + cs * 0.3;
        let cy = gy * cs + cs * 0.2;
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 4; s++) {
          cx += (hash(s + gx * 7 + gy) - 0.5) * 22;
          cy += 6 + hash(s + gy * 3) * 10;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    }
  }
  if (variant === "marble") {
    // veins
    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle = `rgba(96,88,78,${0.10 + hash(v) * 0.12})`;
      ctx.lineWidth = 1 + hash(v * 3) * 2;
      ctx.beginPath();
      let x = hash(v * 9) * size;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        x += (hash(x * 0.1 + v) - 0.5) * 26;
        y += 12;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  mottle(ctx, size, size, 10, ["rgba(120,140,110,0.05)", "rgba(30,26,20,0.10)"], 5);
  speckle(ctx, size, size, 2600, 0.18, 7);
  return c;
}

export function woodTexture(make: CanvasFactory, size = 512, dark = false): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const planks = 6;
  const pw = size / planks;
  for (let i = 0; i < planks; i++) {
    const b = 0.8 + hash(i * 13.7) * 0.4;
    const base = dark ? [78, 54, 34] : [122, 86, 52];
    ctx.fillStyle = `rgb(${base[0] * b},${base[1] * b},${base[2] * b})`;
    ctx.fillRect(i * pw, 0, pw, size);
    // grain
    for (let g = 0; g < 26; g++) {
      const gx = i * pw + hash(i * 7 + g) * pw;
      ctx.strokeStyle = `rgba(${dark ? "30,18,10" : "52,32,16"},${0.08 + hash(g) * 0.18})`;
      ctx.lineWidth = 0.8 + hash(g * 3) * 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      let x = gx;
      for (let y = 0; y <= size; y += 24) {
        x = gx + Math.sin(y * 0.02 + g) * 3 + (hash(x + y) - 0.5) * 2;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // plank gap
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(i * pw, 0, 2, size);
    ctx.fillStyle = "rgba(255,220,170,0.06)";
    ctx.fillRect(i * pw + 2, 0, 1.5, size);
    // nails
    for (const y of [10, size - 14]) {
      ctx.fillStyle = "rgba(30,26,22,0.7)";
      ctx.beginPath();
      ctx.arc(i * pw + pw * 0.5, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(220,210,190,0.25)";
      ctx.beginPath();
      ctx.arc(i * pw + pw * 0.5 - 0.7, y - 0.7, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  speckle(ctx, size, size, 1400, 0.12, 11);
  return c;
}

export function wallTexture(make: CanvasFactory, size = 512, tint: "grey" | "warm" | "dark" = "grey"): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const base = tint === "warm" ? [104, 88, 68] : tint === "dark" ? [54, 54, 60] : [96, 98, 100];
  ctx.fillStyle = `rgb(${base[0] * 0.6},${base[1] * 0.6},${base[2] * 0.6})`;
  ctx.fillRect(0, 0, size, size);
  const rows = 6;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (rh * 1.3);
    for (let x = -rh * 2; x < size + rh; x += rh * 2.6) {
      const b = 0.78 + hash(r * 17 + x) * 0.4;
      const g = ctx.createLinearGradient(x, r * rh, x, r * rh + rh);
      g.addColorStop(0, `rgb(${base[0] * b + 16},${base[1] * b + 16},${base[2] * b + 14})`);
      g.addColorStop(0.7, `rgb(${base[0] * b},${base[1] * b},${base[2] * b})`);
      g.addColorStop(1, `rgb(${base[0] * b - 22},${base[1] * b - 22},${base[2] * b - 22})`);
      ctx.fillStyle = g;
      const bx = x + offset + 2;
      const by = r * rh + 2;
      const bw = rh * 2.6 - 4;
      const bh = rh - 4;
      ctx.fillRect(bx, by, bw, bh);
      // chipped corners
      if (hash(r * 3 + x * 0.3) > 0.6) {
        ctx.fillStyle = "rgba(0,0,0,0.30)";
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 8, by);
        ctx.lineTo(bx, by + 7);
        ctx.fill();
      }
      // top highlight
      ctx.fillStyle = "rgba(255,244,220,0.10)";
      ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = "rgba(0,0,0,0.30)";
      ctx.fillRect(bx, by + bh - 2, bw, 2);
    }
  }
  // damp streaks
  for (let s = 0; s < 16; s++) {
    const x = hash(s * 21) * size;
    const w = 2 + hash(s * 3) * 10;
    const g = ctx.createLinearGradient(x, 0, x, size);
    g.addColorStop(0, "rgba(18,24,20,0.22)");
    g.addColorStop(0.7, "rgba(18,24,20,0.06)");
    g.addColorStop(1, "rgba(18,24,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size);
  }
  mottle(ctx, size, size, 16, ["rgba(40,50,36,0.10)", "rgba(150,150,130,0.05)"], 17);
  speckle(ctx, size, size, 3000, 0.14, 23);
  return c;
}

export function groundTexture(make: CanvasFactory, kind: "grass" | "sand" | "moss" | "mud", size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const palettes = {
    grass: ["#2f3a22", "#3d4a2a", "#28331d", "#4a5730"],
    sand: ["#8b7a52", "#9c8a5e", "#7a6a46", "#a8976a"],
    moss: ["#2b3a2a", "#384a32", "#24301f", "#46543a"],
    mud: ["#4a3f31", "#574838", "#3a3227", "#63523f"],
  } as const;
  const p = palettes[kind];
  ctx.fillStyle = p[0];
  ctx.fillRect(0, 0, size, size);
  mottle(ctx, size, size, 60, p.slice(1).map((col) => `${col}cc`), 31);
  if (kind === "grass" || kind === "moss") {
    for (let i = 0; i < 5200; i++) {
      const x = hash(i * 2.1) * size;
      const y = hash(i * 5.7) * size;
      const len = 3 + hash(i * 9.3) * 8;
      ctx.strokeStyle = `rgba(${60 + hash(i) * 70 | 0},${90 + hash(i * 3) * 70 | 0},${40 + hash(i * 7) * 40 | 0},${0.25 + hash(i * 11) * 0.4})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (hash(i * 13) - 0.5) * 4, y - len * 0.6, x + (hash(i * 17) - 0.5) * 6, y - len);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 3000; i++) {
      const x = hash(i * 2.1) * size;
      const y = hash(i * 5.7) * size;
      ctx.fillStyle = hash(i) > 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,240,200,0.06)";
      ctx.beginPath();
      ctx.ellipse(x, y, 1 + hash(i * 3) * 3, 1 + hash(i * 7) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  speckle(ctx, size, size, 2200, 0.16, 43);
  return c;
}

export function waterTexture(make: CanvasFactory, size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, "#1d3440");
  g.addColorStop(0.5, "#22414c");
  g.addColorStop(1, "#182b34");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const y = hash(i * 3.1) * size;
    const x = hash(i * 7.7) * size;
    const rx = 30 + hash(i * 11) * 120;
    ctx.strokeStyle = `rgba(${150 + hash(i) * 80 | 0},${200 + hash(i * 3) * 50 | 0},230,${0.05 + hash(i * 5) * 0.10})`;
    ctx.lineWidth = 1 + hash(i * 13) * 2.2;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  mottle(ctx, size, size, 24, ["rgba(10,30,40,0.25)", "rgba(90,150,170,0.06)"], 51);
  return c;
}

export function carpetTexture(make: CanvasFactory, size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#5a2027";
  ctx.fillRect(0, 0, size, size);
  mottle(ctx, size, size, 18, ["rgba(120,40,44,0.25)", "rgba(40,12,16,0.25)"], 61);
  // border
  const b = 26;
  ctx.strokeStyle = "#c8a44e";
  ctx.lineWidth = 6;
  ctx.strokeRect(b, b, size - b * 2, size - b * 2);
  ctx.strokeStyle = "rgba(200,164,78,0.5)";
  ctx.lineWidth = 2;
  ctx.strokeRect(b + 10, b + 10, size - (b + 10) * 2, size - (b + 10) * 2);
  // knot pattern
  ctx.strokeStyle = "rgba(200,164,78,0.35)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const cx = size * (0.25 + (i % 2) * 0.5);
    const cy = size * (0.25 + Math.floor(i / 2) * 0.5);
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const rr = 22 + Math.sin(a * 4) * 6;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  speckle(ctx, size, size, 1800, 0.10, 67);
  return c;
}

export function rubbleTexture(make: CanvasFactory, size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#332e28";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 130; i++) {
    const x = hash(i * 3.3) * size;
    const y = hash(i * 8.1) * size;
    const r = 6 + hash(i * 5.5) * 26;
    const b = 0.7 + hash(i * 9) * 0.7;
    ctx.fillStyle = `rgb(${96 * b},${90 * b},${80 * b})`;
    ctx.beginPath();
    const pts = 5 + Math.floor(hash(i) * 3);
    for (let p = 0; p <= pts; p++) {
      const a = (p / pts) * Math.PI * 2;
      const rr = r * (0.6 + hash(i * 17 + p) * 0.6);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.8;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,240,210,0.06)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.2, y - r * 0.3, r * 0.4, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  speckle(ctx, size, size, 3000, 0.18, 71);
  return c;
}

/** Emissive-ish parchment / UI panel texture, used by the React layer as CSS. */
export function parchmentTexture(make: CanvasFactory, size = 512): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "#d8c49a");
  g.addColorStop(0.5, "#cdb68a");
  g.addColorStop(1, "#c2a97c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  mottle(ctx, size, size, 40, ["rgba(120,92,54,0.10)", "rgba(255,248,220,0.10)"], 83);
  // stains
  for (let i = 0; i < 8; i++) {
    const x = hash(i * 9.1) * size;
    const y = hash(i * 4.3) * size;
    const r = 30 + hash(i) * 90;
    const rg = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    rg.addColorStop(0, "rgba(112,80,40,0.10)");
    rg.addColorStop(1, "rgba(112,80,40,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }
  speckle(ctx, size, size, 2400, 0.10, 89);
  return c;
}

/** A 1x1 noise texture for shader dithering / fog. */
export function noiseTexture(make: CanvasFactory, size = 128): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const img = (ctx as unknown as { createImageData?: (w: number, h: number) => ImageDataLike }).createImageData?.(size, size);
  if (img) {
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(hash(i) * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

/** Soft radial glow sprite for lights, spell impacts and selection rings. */
export function glowTexture(make: CanvasFactory, color: string, size = 128): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.4, `${color}99`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Caustic water sparkle, overlaid on the water plane. */
export function causticTexture(make: CanvasFactory, size = 256): Canvas2DLike {
  const c = make(size, size);
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const x = hash(i * 3.7) * size;
    const y = hash(i * 8.9) * size;
    ctx.strokeStyle = `rgba(200,240,255,${0.05 + hash(i) * 0.12})`;
    ctx.lineWidth = 1 + hash(i * 5) * 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + hash(i * 11) * 30, 3 + hash(i * 13) * 8, hash(i * 17) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  return c;
}

export const TEXTURE_KIND = ["stone", "wood", "wall", "grass", "sand", "moss", "mud", "water", "carpet", "rubble", "marble"] as const;
export type TextureKind = (typeof TEXTURE_KIND)[number];

export function makeAllTextures(make: CanvasFactory): Record<string, Canvas2DLike> {
  return {
    stone: stoneFloorTexture(make, "warm"),
    stoneCool: stoneFloorTexture(make, "cool"),
    marble: stoneFloorTexture(make, "marble"),
    wood: woodTexture(make),
    woodDark: woodTexture(make, 512, true),
    wall: wallTexture(make, 512, "grey"),
    wallWarm: wallTexture(make, 512, "warm"),
    wallDark: wallTexture(make, 512, "dark"),
    grass: groundTexture(make, "grass"),
    sand: groundTexture(make, "sand"),
    moss: groundTexture(make, "moss"),
    mud: groundTexture(make, "mud"),
    water: waterTexture(make),
    caustic: causticTexture(make),
    carpet: carpetTexture(make),
    rubble: rubbleTexture(make),
    parchment: parchmentTexture(make),
    noise: noiseTexture(make),
  };
}
