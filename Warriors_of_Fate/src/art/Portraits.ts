import { Painter, P, Color, dark, bright, mix } from './Painter';
import { Chars } from './Chars';
import { drawPixelText } from './PixelFont';

/** Portraits are painted procedurally: bust of the warrior inside a frame. */
export function drawPortrait(id: string, size = 40): Painter {
  const c = Chars.hero(id);
  const p = new Painter(size, size);
  const pal = c.palette;
  const cx = size * 0.5;
  // backdrop
  p.rect(0, 0, size, size, mix(pal.armorDark, 0x000000, 0.35));
  p.rect(0, 0, size, size * 0.45, mix(pal.armorDark, 0x000000, 0.15));
  for (let i = 0; i < size; i += 3) p.rect(0, i, size, 1, 0x000000, 26);

  const headR = size * 0.27;
  const hy = size * 0.42;
  // shoulders
  p.poly(
    [
      [cx - size * 0.46, size],
      [cx - size * 0.34, size * 0.74],
      [cx - size * 0.12, size * 0.62],
      [cx + size * 0.12, size * 0.62],
      [cx + size * 0.34, size * 0.74],
      [cx + size * 0.46, size],
    ],
    pal.armor
  );
  p.poly(
    [
      [cx - size * 0.5, size],
      [cx - size * 0.36, size * 0.76],
      [cx - size * 0.14, size * 0.64],
      [cx - size * 0.02, size * 0.64],
      [cx - size * 0.1, size],
    ],
    bright(pal.armor, 0.18)
  );
  // gold trim + pauldrons
  p.poly(
    [
      [cx - size * 0.2, size * 0.63],
      [cx + size * 0.2, size * 0.63],
      [cx + size * 0.14, size * 0.72],
      [cx - size * 0.14, size * 0.72],
    ],
    pal.trim
  );
  p.ellipse(cx - size * 0.3, size * 0.78, size * 0.15, size * 0.1, pal.armorLight);
  p.ellipse(cx + size * 0.3, size * 0.78, size * 0.15, size * 0.1, pal.armorLight);
  // neck
  p.rect(cx - headR * 0.4, hy + headR * 0.5, headR * 0.8, size * 0.16, dark(pal.skin, 0.2));
  // face
  p.ellipse(cx, hy, headR, headR * 1.08, pal.skin);
  p.ellipse(cx + headR * 0.35, hy + headR * 0.1, headR * 0.6, headR * 0.95, dark(pal.skin, 0.16));
  // brows
  p.poly(
    [
      [cx - headR * 0.9, hy - headR * 0.18],
      [cx - headR * 0.15, hy - headR * 0.38],
      [cx - headR * 0.2, hy - headR * 0.14],
      [cx - headR * 0.85, hy + headR * 0.02],
    ],
    pal.hair
  );
  p.poly(
    [
      [cx + headR * 0.15, hy - headR * 0.38],
      [cx + headR * 0.9, hy - headR * 0.18],
      [cx + headR * 0.85, hy + headR * 0.02],
      [cx + headR * 0.2, hy - headR * 0.14],
    ],
    pal.hair
  );
  // eyes
  p.rect(cx - headR * 0.62, hy - headR * 0.02, headR * 0.42, headR * 0.2, 0xf7f6ee);
  p.rect(cx + headR * 0.2, hy - headR * 0.02, headR * 0.42, headR * 0.2, 0xf7f6ee);
  p.rect(cx - headR * 0.5, hy + headR * 0.02, headR * 0.2, headR * 0.18, 0x2a2118);
  p.rect(cx + headR * 0.32, hy + headR * 0.02, headR * 0.2, headR * 0.18, 0x2a2118);
  // nose
  p.rect(cx - 1, hy + headR * 0.18, 2, headR * 0.3, dark(pal.skin, 0.3));
  // mouth
  p.rect(cx - headR * 0.3, hy + headR * 0.62, headR * 0.6, 1.5, dark(pal.skin, 0.45));

  // beard
  if (c.beardStyle !== 'none' && pal.beard) {
    if (c.beardStyle === 'long') {
      // a jaw-hugging beard that leaves the mouth and cheeks visible, then
      // flows down over the chest — the old version covered the whole face
      p.ellipse(cx, hy + headR * 0.72, headR * 0.88, headR * 0.5, pal.beard);
      p.poly(
        [
          [cx - headR * 0.72, hy + headR * 0.6],
          [cx + headR * 0.72, hy + headR * 0.6],
          [cx + headR * 0.6, hy + headR * 1.35],
          [cx, size * 0.99],
          [cx - headR * 0.6, hy + headR * 1.35],
        ],
        pal.beard
      );
      // lit strand highlights so it reads as hair, not a black bib
      p.stroke(cx - headR * 0.35, hy + headR * 0.8, cx - headR * 0.2, size * 0.94, 1.2, bright(pal.beard, 0.22));
      p.stroke(cx + headR * 0.3, hy + headR * 0.8, cx + headR * 0.16, size * 0.92, 1, bright(pal.beard, 0.14));
      // moustache sweeping out from under the nose
      p.poly(
        [
          [cx - headR * 0.62, hy + headR * 0.45],
          [cx, hy + headR * 0.4],
          [cx + headR * 0.62, hy + headR * 0.45],
          [cx, hy + headR * 0.62],
        ],
        pal.beard
      );
    } else if (c.beardStyle === 'full') {
      p.ellipse(cx, hy + headR * 0.55, headR * 1.0, headR * 0.72, pal.beard);
      p.poly(
        [
          [cx - headR, hy - headR * 0.1],
          [cx + headR, hy - headR * 0.1],
          [cx + headR * 0.9, hy + headR * 1.1],
          [cx - headR * 0.9, hy + headR * 1.1],
        ],
        pal.beard
      );
    } else if (c.beardStyle === 'goatee') {
      p.poly(
        [
          [cx - headR * 0.22, hy + headR * 0.7],
          [cx + headR * 0.22, hy + headR * 0.7],
          [cx, hy + headR * 1.75],
        ],
        pal.beard
      );
    } else if (c.beardStyle === 'moustache') {
      p.rect(cx - headR * 0.5, hy + headR * 0.5, headR, 1.5, pal.beard);
    }
  }

  // headgear
  if (c.helmet === 'band') {
    p.rect(cx - headR, hy - headR * 0.85, headR * 2, headR * 0.3, pal.cloth);
    p.rect(cx - headR, hy - headR * 0.72, headR * 2, 1, pal.trim);
    p.poly(
      [
        [cx + headR * 0.8, hy - headR * 0.8],
        [cx + size * 0.46, hy - headR * 0.2],
        [cx + size * 0.4, hy + headR * 0.1],
        [cx + headR * 0.7, hy - headR * 0.4],
      ],
      dark(pal.cloth, 0.2)
    );
  } else if (c.helmet === 'helm' || c.helmet === 'crown') {
    p.ellipse(cx, hy - headR * 0.7, headR * 1.05, headR * 0.72, pal.armorDark);
    p.rect(cx - headR * 1.05, hy - headR * 0.78, headR * 2.1, 2, pal.trim);
    if (c.helmet === 'crown') {
      p.poly(
        [
          [cx - headR * 1.0, hy - headR * 0.8],
          [cx - headR * 0.65, hy - headR * 1.6],
          [cx - headR * 0.35, hy - headR * 0.82],
        ],
        pal.trim
      );
      p.poly(
        [
          [cx + headR * 0.0, hy - headR * 0.82],
          [cx + headR * 0.45, hy - headR * 1.9],
          [cx + headR * 0.9, hy - headR * 0.8],
        ],
        pal.trim
      );
    } else {
      p.rect(cx - 1, hy - headR * 1.9, 2, headR * 0.7, pal.trim);
      p.ellipse(cx, hy - headR * 1.95, 2.5, 2.5, pal.cloth);
    }
  } else if (c.helmet === 'plume') {
    p.ellipse(cx, hy - headR * 0.62, headR * 1.02, headR * 0.8, bright(pal.armor, 0.1));
    p.rect(cx - headR, hy - headR * 0.7, headR * 2, 2, pal.trim);
    p.poly(
      [
        [cx + headR * 0.2, hy - headR * 1.35],
        [cx - headR * 0.4, hy - headR * 1.5],
        [cx - size * 0.46, hy - headR * 0.4],
        [cx - headR * 1.2, hy - headR * 0.1],
        [cx - headR * 0.2, hy - headR * 0.95],
      ],
      0xf2f6ff
    );
  } else if (c.helmet === 'mask') {
    p.ellipse(cx, hy + headR * 0.05, headR * 0.98, headR * 0.8, 0x8f2f28);
    p.poly(
      [
        [cx - headR, hy - headR * 0.4],
        [cx - headR * 0.5, hy - headR * 1.0],
        [cx - headR * 0.2, hy - headR * 0.4],
      ],
      0x8f2f28
    );
    p.rect(cx - headR * 0.7, hy - headR * 0.1, headR * 0.45, headR * 0.28, 0xffe066);
    p.rect(cx + headR * 0.25, hy - headR * 0.1, headR * 0.45, headR * 0.28, 0xffe066);
    p.rect(cx - headR * 0.75, hy + headR * 0.35, headR * 1.5, 1.5, 0x1a1420);
  }

  p.outline(0x0a0a10);
  return p;
}

/** Tiny enemy portrait for the boss banner. */
export function drawBossBadge(id: string, size = 28): Painter {
  const c = Chars.enemy(id);
  const p = new Painter(size, size);
  const pal = c.palette;
  p.rect(0, 0, size, size, mix(pal.armorDark, 0x000000, 0.3));
  for (let i = 0; i < size; i += 2) p.rect(0, i, size, 1, 0x000000, 40);
  const cx = size / 2;
  const hy = size * 0.46;
  const headR = size * 0.3;
  p.poly(
    [
      [cx - size * 0.45, size],
      [cx - size * 0.3, size * 0.75],
      [cx, size * 0.66],
      [cx + size * 0.3, size * 0.75],
      [cx + size * 0.45, size],
    ],
    pal.armor
  );
  p.ellipse(cx, hy, headR, headR * 1.05, pal.skin);
  p.poly(
    [
      [cx - headR * 0.9, hy - headR * 0.2],
      [cx - headR * 0.1, hy - headR * 0.5],
      [cx - headR * 0.95, hy + headR * 0.1],
    ],
    pal.hair
  );
  p.poly(
    [
      [cx + headR * 0.1, hy - headR * 0.5],
      [cx + headR * 0.9, hy - headR * 0.2],
      [cx + headR * 0.95, hy + headR * 0.1],
    ],
    pal.hair
  );
  p.rect(cx - headR * 0.55, hy - headR * 0.1, headR * 0.35, headR * 0.22, 0xf7f6ee);
  p.rect(cx + headR * 0.2, hy - headR * 0.1, headR * 0.35, headR * 0.22, 0xf7f6ee);
  p.rect(cx - headR * 0.45, hy - headR * 0.05, headR * 0.16, headR * 0.16, 0x1a1420);
  p.rect(cx + headR * 0.3, hy - headR * 0.05, headR * 0.16, headR * 0.16, 0x1a1420);
  if (pal.beard) p.ellipse(cx, hy + headR * 0.6, headR * 0.95, headR * 0.6, pal.beard);
  p.ellipse(cx, hy - headR * 0.7, headR * 1.05, headR * 0.75, pal.armorDark);
  p.rect(cx - headR * 1.05, hy - headR * 0.8, headR * 2.1, 1.5, pal.trim);
  p.outline(0x0a0a10);
  return p;
}

/** Section header used on the stage intro card. */
export function drawTitlePlate(w: number, h: number, text: string, cn: string): Painter {
  const p = new Painter(w, h);
  p.rect(0, 0, w, h, 0x0b0c14, 230);
  p.rect(0, 0, w, 2, P.gold);
  p.rect(0, h - 2, w, 2, P.gold);
  p.rect(2, 2, w - 4, h - 4, 0x000000, 0);
  drawPixelText(p, text, 8, 6, 0xf2f4ff, 2, { outline: 0x000000 });
  drawPixelText(p, cn, 8, h - 14, P.gold, 1, { outline: 0x000000 });
  return p;
}

export type ColorLike = Color;
