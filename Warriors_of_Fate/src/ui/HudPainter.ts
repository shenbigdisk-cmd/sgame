import { Painter, dark, mix } from '../art/Painter';
import { drawPixelText, pixelTextWidth } from '../art/PixelFont';
import { drawPortrait, drawBossBadge } from '../art/Portraits';
import { HeroId } from '../core/types';

export interface HudState {
  hero: HeroId;
  stage: string;
  cn: string;
  stageCn?: string;
  score: number;
  lives: number;
  hp: number;
  maxHp: number;
  musou: number;
  combo: number;
  boss: { name: string; cn: string; ratio: number; badge?: string } | null;
  go: boolean;
  /** optional canvas-2D hook for CJK text, patched in by the HUD when available */
  overlayCn?: (key: string, text: string, x: number, y: number, size: number, color: string, align?: 'left' | 'center' | 'right') => void;
  /** countdown in seconds, shown next to the boss bar (Cao Cao escape) */
  timer?: number | null;
  credit?: number;
}

const BAR_X = 62;
const BAR_W = 196;
const BAR_H = 12;

function plate(p: Painter, x: number, y: number, w: number, h: number, fill = 0x14161f): void {
  p.rect(x, y, w, h, fill, 232);
  p.rect(x, y, w, 1, 0x6d5730);
  p.rect(x, y + h - 1, w, 1, 0x6d5730);
  p.rect(x, y, 1, h, 0x6d5730);
  p.rect(x + w - 1, y, 1, h, 0x6d5730);
  p.rect(x + 1, y + 1, w - 2, 1, 0x2b2f3d);
}

function bar(p: Painter, x: number, y: number, w: number, h: number, ratio: number, fill: number, back = 0x241a18): void {
  p.rect(x, y, w, h, back);
  p.rect(x, y, w, 1, 0x0c0a0a);
  p.rect(x, y + h - 1, w, 1, 0x0c0a0a);
  const fw = Math.max(0, Math.round((w - 2) * Math.max(0, Math.min(1, ratio))));
  p.rect(x + 1, y + 1, fw, h - 2, fill);
  if (fw > 1) {
    // three-step bevel: hot top rim, mid body glow, deep base — reads as a tube
    p.rect(x + 1, y + 1, fw, 1, mix(fill, 0xffffff, 0.62));
    p.rect(x + 1, y + 2, fw, Math.max(1, Math.floor(h * 0.34)), mix(fill, 0xffffff, 0.24));
    p.rect(x + 1, y + h - 3, fw, 1, dark(fill, 0.3));
    p.rect(x + 1, y + h - 2, fw, 1, dark(fill, 0.5));
    // segment ticks
    for (let sx = x + 1 + 12; sx < x + 1 + fw; sx += 12) {
      p.rect(sx, y + 2, 1, h - 4, dark(fill, 0.34));
    }
  }
}

/**
 * Draws the whole in-game HUD (arcade CPS1 layout) straight into a painter.
 * The Pixi HUD builds the very same panels so the offline renderer and the
 * live game stay pixel-identical.
 */
export function drawHudToPainter(p: Painter, s: HudState): void {
  // ---------- top-left plate: portrait + HP + musou ----------
  plate(p, 2, 2, 250, 22, 0x0e1018);
  const face = drawPortrait(s.hero, 18);
  p.rect(4, 4, 20, 18, 0x3a2a1c);
  p.blit(face, 5, 5);
  p.rect(24, 3, 1, 20, 0x6d5730);

  const ratio = Math.max(0, s.hp / s.maxHp);
  bar(p, BAR_X, 5, BAR_W, BAR_H, ratio, ratio > 0.55 ? 0x39d353 : ratio > 0.26 ? 0xf0c020 : 0xe0453a);
  drawPixelText(p, 'LIFE', 27, 3, 0xd9c89a, 1, { outline: 0x000000 });

  // musou meter, thinner and blue
  bar(p, BAR_X, 18, BAR_W, 4, s.musou / 100, s.musou >= 100 ? 0xffe066 : 0x4a8ce0, 0x121a26);
  drawPixelText(p, 'MUSOU', 27, 16, 0x9fb6d4, 1, { outline: 0x000000 });

  // ---------- score plate, right ----------
  const scoreText = String(s.score).padStart(7, '0');
  const sw = pixelTextWidth(scoreText, 1) + 10;
  plate(p, p.w - sw - 2, 2, sw, 20, 0x0e1018);
  drawPixelText(p, scoreText, p.w - sw + 2, 5, 0xffe066, 1, { outline: 0x000000 });
  drawPixelText(p, `P1  x${Math.max(0, s.lives)}`, p.w - sw + 2, 14, 0xd9e2ef, 1, { outline: 0x000000 });

  // ---------- stage label, along the bottom ----------
  if (!s.boss) {
    drawPixelText(p, s.stage, 4, p.h - 10, 0xf4f0e2, 1, { outline: 0x000000, shadow: 0x2a1010 });
    if (s.stageCn && s.overlayCn) {
      s.overlayCn('stage-cn', s.stageCn, 4 + pixelTextWidth(s.stage, 1) + 6, p.h - 12, 9, '#c8d6e8', 'left');
    }
  }

  // ---------- GO arrow ----------
  if (s.go && !s.boss) {
    const gx = p.w - 62;
    const gy = 128;
    drawPixelText(p, 'GO', gx, gy, 0xffe066, 2, { outline: 0x8a1f1b, shadow: 0x000000 });
    for (let i = 0; i < 4; i++) {
      p.poly(
        [
          [gx + 26 + i * 5, gy],
          [gx + 32 + i * 5, gy + 6],
          [gx + 26 + i * 5, gy + 12],
        ],
        0xffe066
      );
      p.poly(
        [
          [gx + 27 + i * 5, gy + 1],
          [gx + 31 + i * 5, gy + 6],
          [gx + 27 + i * 5, gy + 11],
        ],
        0xff9f1c
      );
    }
  }

  // ---------- combo counter, right side ----------
  if (s.combo >= 2) {
    const t = `${s.combo} HIT`;
    const tw = pixelTextWidth(t, 2);
    const cx = p.w - tw - 8;
    drawPixelText(p, t, cx + 1, 31, 0x5a1010, 2, { outline: 0x000000 });
    drawPixelText(p, t, cx, 30, 0xffe066, 2, { outline: 0x5a1010 });
    const word = s.combo >= 20 ? 'SUPERB!' : s.combo >= 12 ? 'GREAT!' : s.combo >= 6 ? 'GOOD!' : '';
    if (word) drawPixelText(p, word, p.w - pixelTextWidth(word, 1) - 9, 48, 0xffffff, 1, { outline: 0x000000 });
  }

  // ---------- boss bar, bottom ----------
  if (s.boss) {
    const bw = 214;
    const bx = Math.round((p.w - bw) / 2) + 12;
    const by = p.h - 32;
    plate(p, bx - 32, by - 3, bw + 36, 27, 0x0e1018);
    const badge = drawBossBadge(s.boss.badge ?? s.boss.name.toLowerCase().replace(/\s+/g, ''), 22);
    p.blit(badge, bx - 30, by);
    bar(p, bx, by + 8, bw, 12, s.boss.ratio, 0xd8483a, 0x2a1214);
    drawPixelText(p, s.boss.name, bx + 1, by - 1, 0xfff2c9, 1, { outline: 0x000000 });
    if (s.boss.cn && s.overlayCn) {
      s.overlayCn('boss-name', s.boss.cn, bx + pixelTextWidth(s.boss.name, 1) + 7, by - 2, 9, '#ffd88a', 'left');
    }
    if (s.timer !== undefined && s.timer !== null) {
      const t = `TIME ${String(Math.max(0, Math.ceil(s.timer))).padStart(2, '0')}`;
      drawPixelText(p, t, bx + bw - pixelTextWidth(t, 1) - 1, by - 1, s.timer <= 10 ? 0xff6a5a : 0xffe066, 1, { outline: 0x000000 });
    }
  }

  if (s.credit !== undefined && !s.boss) {
    drawPixelText(p, `CREDIT ${s.credit}`, 4, p.h - 9, 0x8f9fb3, 1, { outline: 0x000000 });
  }
}
