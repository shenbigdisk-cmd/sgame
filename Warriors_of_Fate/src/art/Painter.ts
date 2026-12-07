/**
 * Tiny software pixel painter.
 * Everything is drawn into an RGBA byte buffer so that the exact same art code
 * runs in the browser (uploaded as a Pixi texture) and in offline tooling
 * (dumped to PNG for inspection).
 */

export type Color = number; // 0xRRGGBB

export const rgb = (r: number, g: number, b: number): Color =>
  ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);

/** Mix two colours, t=0 -> a, t=1 -> b */
export function mix(a: Color, b: Color, t: number): Color {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return rgb(
    Math.round(ar + (br - ar) * t),
    Math.round(ag + (bg - ag) * t),
    Math.round(ab + (bb - ab) * t)
  );
}

/** a * (1-t) style darkening. */
export const dark = (c: Color, t: number): Color => mix(c, 0x000000, t);
/** a + t style lightening. */
export const bright = (c: Color, t: number): Color => mix(c, 0xffffff, t);

/** Universal palette (CPS1 arcade flavoured). */
export const P = {
  black: 0x0a0a10,
  ink: 0x16161f,
  nite: 0x1e2436,
  gray1: 0x2e3448,
  gray2: 0x4a5268,
  gray3: 0x6c7590,
  gray4: 0x98a1b8,
  gray5: 0xc7cede,
  white: 0xf4f7ff,
  skin: 0xf0b98e,
  skinShade: 0xc4875e,
  skinDark: 0x8d5b3c,
  gold: 0xf2c544,
  goldShade: 0xb5871f,
  goldLight: 0xffe89a,
  red: 0xc8382f,
  redDark: 0x8a1f1b,
  redLight: 0xef6a52,
  green: 0x2f7d4f,
  greenDark: 0x1c4e33,
  greenLight: 0x59b878,
  blue: 0x2c5f9e,
  blueDark: 0x1a3a63,
  blueLight: 0x6ba6e0,
  purple: 0x5b3a76,
  purpleDark: 0x35204a,
  brown: 0x7a4f2a,
  brownDark: 0x4a2d16,
  brownLight: 0xa9764a,
  wood: 0x8b5a2b,
};

export class Painter {
  public readonly w: number;
  public readonly h: number;
  public readonly data: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  public clear(fill?: Color): void {
    this.data.fill(0);
    if (fill !== undefined) this.rect(0, 0, this.w, this.h, fill);
  }

  public clone(): Painter {
    const p = new Painter(this.w, this.h);
    p.data.set(this.data);
    return p;
  }

  public px(x: number, y: number, c: Color, alpha = 255): void {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const i = (yi * this.w + xi) * 4;
    if (alpha >= 255) {
      this.data[i] = (c >> 16) & 255;
      this.data[i + 1] = (c >> 8) & 255;
      this.data[i + 2] = c & 255;
      this.data[i + 3] = 255;
    } else {
      const a = alpha / 255;
      const d = this.data;
      d[i] = Math.round(d[i] + (((c >> 16) & 255) - d[i]) * a);
      d[i + 1] = Math.round(d[i + 1] + (((c >> 8) & 255) - d[i + 1]) * a);
      d[i + 2] = Math.round(d[i + 2] + ((c & 255) - d[i + 2]) * a);
      d[i + 3] = Math.max(d[i + 3], alpha);
    }
  }

  public getPixel(x: number, y: number): { c: Color; a: number } {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return { c: 0, a: 0 };
    const i = ((y | 0) * this.w + (x | 0)) * 4;
    const d = this.data;
    return { c: (d[i] << 16) | (d[i + 1] << 8) | d[i + 2], a: d[i + 3] };
  }

  public rect(x: number, y: number, w: number, h: number, c: Color, alpha = 255): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.px(xx, yy, c, alpha);
    }
  }

  /** 1px outline rect */
  public line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
    if (![x0, y0, x1, y1].every(Number.isFinite)) return;
    if (!Number.isFinite(c)) throw new Error('bad colour in line: ' + c);
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (let guard = 0; guard < 4000; guard++) {
      this.px(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }

  /** thick line drawn with a brush (pixel-art chunky look) */
  public stroke(x0: number, y0: number, x1: number, y1: number, thickness: number, c: Color): void {
    if (![x0, y0, x1, y1, thickness, c].every(Number.isFinite)) return;
    const steps = Math.min(600, Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0))));
    const half = thickness / 2;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const t2 = thickness * (1 - Math.abs(t - 0.5) * 0.5);
      const rr = Math.max(half, t2 / 2);
      for (let yy = Math.floor(cy - rr); yy <= Math.ceil(cy + rr); yy++) {
        for (let xx = Math.floor(cx - rr); xx <= Math.ceil(cx + rr); xx++) {
          const ddx = xx + 0.5 - cx;
          const ddy = yy + 0.5 - cy;
          if (ddx * ddx + ddy * ddy <= rr * rr) this.px(xx, yy, c);
        }
      }
    }
  }

  /**
   * Tapered limb segment: thickness interpolates from `t0` at (x0,y0) to `t1`
   * at (x1,y1). Flat `stroke()` reads as a stick, this reads as an arm.
   */
  public taper(
    x0: number, y0: number, x1: number, y1: number,
    t0: number, t1: number, c: Color, alpha = 255
  ): void {
    if (![x0, y0, x1, y1, t0, t1].every(Number.isFinite)) return;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.min(600, Math.max(1, Math.ceil(len)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const rr = Math.max(0.5, (t0 + (t1 - t0) * t) / 2);
      for (let yy = Math.floor(cy - rr); yy <= Math.ceil(cy + rr); yy++) {
        for (let xx = Math.floor(cx - rr); xx <= Math.ceil(cx + rr); xx++) {
          const ddx = xx + 0.5 - cx;
          const ddy = yy + 0.5 - cy;
          if (ddx * ddx + ddy * ddy <= rr * rr) this.px(xx, yy, c, alpha);
        }
      }
    }
  }

  public ellipse(cx: number, cy: number, rx: number, ry: number, c: Color, alpha = 255): void {
    if (![cx, cy, rx, ry].every(Number.isFinite)) return;
    if (rx <= 0 || ry <= 0) return;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c, alpha);
      }
    }
  }

  public ring(cx: number, cy: number, rx: number, ry: number, c: Color, thickness = 1): void {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        const inner = 1 - thickness / Math.max(rx, ry);
        if (d <= 1 && d >= inner) this.px(x, y, c);
      }
    }
  }

  /** convex or concave polygon fill (even-odd scanline) */
  public poly(pts: number[][], c: Color, alpha = 255): void {
    if (pts.length < 3) return;
    for (const pt of pts) if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const xs: number[] = [];
    for (let y = y0; y <= y1; y++) {
      xs.length = 0;
      const cy = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if ((a[1] <= cy && b[1] > cy) || (b[1] <= cy && a[1] > cy)) {
          const t = (cy - a[1]) / (b[1] - a[1]);
          xs.push(a[0] + (b[0] - a[0]) * t);
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const sx = Math.max(0, Math.round(xs[i]));
        const ex = Math.min(this.w - 1, Math.round(xs[i + 1]) - 1);
        for (let x = sx; x <= ex; x++) this.px(x, y, c, alpha);
      }
    }
  }

  public polyOutline(pts: number[][], c: Color, thickness = 1): void {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      this.stroke(a[0], a[1], b[0], b[1], thickness, c);
    }
  }

  /**
   * Add a dark outline around every opaque cluster (classic arcade look).
   * `thickness` of 2 matches the chunky CPS1 silhouette better than a hairline.
   */
  public outline(c: Color = 0x0a0a10, alpha = 255, thickness = 1): void {
    const src = this.data.slice();
    const isSolid = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
      return src[(y * this.w + x) * 4 + 3] > 40;
    };
    for (let pass = 0; pass < thickness; pass++) {
      const before = this.data.slice();
      const solidAt = (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
        return before[(y * this.w + x) * 4 + 3] > 40;
      };
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (solidAt(x, y)) continue;
          if (
            solidAt(x - 1, y) || solidAt(x + 1, y) ||
            solidAt(x, y - 1) || solidAt(x, y + 1) ||
            solidAt(x - 1, y - 1) || solidAt(x + 1, y - 1) ||
            solidAt(x - 1, y + 1) || solidAt(x + 1, y + 1)
          ) {
            this.px(x, y, c, alpha);
          }
        }
      }
      void isSolid;
    }
  }

  public mirrorX(): Painter {
    const out = new Painter(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const si = (y * this.w + x) * 4;
        const di = (y * this.w + (this.w - 1 - x)) * 4;
        out.data[di] = this.data[si];
        out.data[di + 1] = this.data[si + 1];
        out.data[di + 2] = this.data[si + 2];
        out.data[di + 3] = this.data[si + 3];
      }
    }
    return out;
  }

  public blit(src: Painter, dx: number, dy: number): void {
    this.blitAlpha(src, dx, dy, 1);
  }

  /** blit with a global alpha multiplier (used for flash overlays / fades). */
  public blitAlpha(src: Painter, dx: number, dy: number, alpha: number): void {
    if (alpha <= 0) return;
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3] === 0) continue;
        this.px(
          dx + x,
          dy + y,
          (src.data[i] << 16) | (src.data[i + 1] << 8) | src.data[i + 2],
          Math.round(src.data[i + 3] * alpha)
        );
      }
    }
  }

  /** tint every opaque pixel with one colour (used to build hit-flash sprites) */
  public whitened(strength = 0.85): Painter {
    const out = new Painter(this.w, this.h);
    for (let i = 0; i < this.data.length; i += 4) {
      if (this.data[i + 3] === 0) continue;
      const c = (this.data[i] << 16) | (this.data[i + 1] << 8) | this.data[i + 2];
      const w = mix(c, 0xffffff, strength);
      out.data[i] = (w >> 16) & 255;
      out.data[i + 1] = (w >> 8) & 255;
      out.data[i + 2] = w & 255;
      out.data[i + 3] = this.data[i + 3];
    }
    return out;
  }
}
