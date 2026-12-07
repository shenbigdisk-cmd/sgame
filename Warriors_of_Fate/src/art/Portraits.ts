import { Painter, P, Color, dark, bright, mix } from './Painter';
import { Chars } from './Chars';
import { drawPixelText } from './PixelFont';

/**
 * Portraits are painted procedurally: a bust of the warrior inside a frame.
 *
 * Kept deliberately flat and graphic - at 40px a face only survives if it is
 * built from a few big shapes (brow bar, eye blocks, nose wedge, mouth) on a
 * single lit skin tone. Soft gradients and overlapping beard blobs are what
 * turned the old portraits into brown mush.
 */
export function drawPortrait(id: string, size = 40): Painter {
  const c = Chars.hero(id);
  const pal = c.palette;
  const p = new Painter(size, size);
  const cx = size * 0.5;

  // ---------- backdrop: coloured vignette + scanlines ----------
  const bg0 = mix(pal.armorDark, 0x000000, 0.42);
  const bg1 = mix(pal.armor, 0x000000, 0.55);
  p.rect(0, 0, size, size, bg0);
  p.ellipse(cx, size * 0.42, size * 0.62, size * 0.5, bg1);
  for (let i = 0; i < size; i += 3) p.rect(0, i, size, 1, 0x000000, 30);

  const hr = size * 0.255;   // head half-width
  const hy = size * 0.44;    // head centre
  const skin = pal.skin;
  const shade = dark(skin, 0.3);

  // ---------- shoulders / bust ----------
  const shoulderY = hy + hr * 1.15;
  p.poly(
    [
      [cx - size * 0.5, size + 1],
      [cx - size * 0.44, shoulderY + size * 0.03],
      [cx - hr * 0.55, shoulderY],
      [cx + hr * 0.55, shoulderY],
      [cx + size * 0.44, shoulderY + size * 0.03],
      [cx + size * 0.5, size + 1],
    ],
    c.bareChest ? skin : pal.armor
  );
  // lit side of the chest
  p.poly(
    [
      [cx - size * 0.5, size + 1],
      [cx - size * 0.42, shoulderY + size * 0.04],
      [cx - hr * 0.2, shoulderY + 1],
      [cx - hr * 0.35, size + 1],
    ],
    c.bareChest ? bright(skin, 0.14) : bright(pal.armor, 0.16)
  );
  // collar / pauldron caps
  p.poly(
    [
      [cx - hr * 0.95, shoulderY - size * 0.01],
      [cx + hr * 0.95, shoulderY - size * 0.01],
      [cx + hr * 0.7, shoulderY + size * 0.055],
      [cx - hr * 0.7, shoulderY + size * 0.055],
    ],
    c.bareChest ? dark(skin, 0.22) : pal.trim
  );
  p.ellipse(cx - size * 0.33, shoulderY + size * 0.035, size * 0.13, size * 0.075, c.bareChest ? bright(skin, 0.2) : pal.armorLight);
  p.ellipse(cx + size * 0.33, shoulderY + size * 0.035, size * 0.13, size * 0.075, c.bareChest ? bright(skin, 0.2) : pal.armorLight);

  // ---------- neck ----------
  p.rect(cx - hr * 0.38, hy + hr * 0.55, hr * 0.76, size * 0.2, shade);

  // ---------- hair mass behind the head ----------
  const hair = pal.hair;
  if (c.helmet === 'none') {
    // big mane spreading well past the skull: Zhang Fei's silhouette
    p.ellipse(cx, hy - hr * 0.05, hr * 1.42, hr * 1.25, hair);
    for (let i = 0; i < 6; i++) {
      const a = -1.15 + i * 0.42;
      p.poly(
        [
          [cx + Math.cos(a) * hr * 1.2, hy + Math.sin(a) * hr * 1.1],
          [cx + Math.cos(a) * hr * 1.85, hy + Math.sin(a) * hr * 1.7],
          [cx + Math.cos(a + 0.3) * hr * 1.2, hy + Math.sin(a + 0.3) * hr * 1.1],
        ],
        i % 2 ? hair : dark(hair, 0.3)
      );
    }
  } else {
    p.ellipse(cx, hy - hr * 0.2, hr * 1.1, hr * 1.02, hair);
  }

  // ---------- face ----------
  p.ellipse(cx, hy, hr, hr * 1.12, skin);
  // cheek/jaw shading on the shadow side
  p.poly(
    [
      [cx + hr * 0.15, hy - hr * 1.05],
      [cx + hr, hy - hr * 0.5],
      [cx + hr * 0.92, hy + hr * 0.75],
      [cx + hr * 0.1, hy + hr * 1.1],
    ],
    shade
  );
  // forehead highlight
  p.ellipse(cx - hr * 0.25, hy - hr * 0.62, hr * 0.5, hr * 0.3, bright(skin, 0.18));

  // ---------- brows: one heavy slab each, angled by temperament ----------
  const browTilt = c.id === 'zhangfei' || c.id === 'weiyan' ? 0.14 : c.id === 'huangzhong' ? -0.05 : 0.04;
  const browCol = c.id === 'huangzhong' ? 0xe9ecf2 : hair;
  const browThin = c.id === 'zhaoyun' ? 0.55 : 1; // the young hero is not beetle-browed
  for (const sgn of [-1, 1]) {
    const bx = cx + sgn * hr * 0.5;
    const t = hr * 0.2 * browThin;
    p.poly(
      [
        [bx - hr * 0.4, hy - hr * 0.42 + sgn * browTilt * hr],
        [bx + hr * 0.4, hy - hr * 0.5 - sgn * browTilt * hr],
        [bx + hr * 0.4, hy - hr * 0.5 - sgn * browTilt * hr + t],
        [bx - hr * 0.4, hy - hr * 0.42 + sgn * browTilt * hr + t],
      ],
      browCol
    );
  }
  // ---------- eyes ----------
  const eyeY = hy - hr * 0.02;
  const eyeW = hr * 0.36;
  const eyeH = hr * 0.26;
  for (const sgn of [-1, 1]) {
    const ex = cx + sgn * hr * 0.48;
    p.rect(ex - eyeW / 2, eyeY, eyeW, eyeH, 0xf7f4ee);
    // iris looking slightly to the viewer's left
    const iw = Math.max(1, eyeW * 0.5);
    p.rect(ex - iw * 0.55, eyeY, iw, eyeH, 0x2a2118);
    // upper lid shadow
    p.rect(ex - eyeW / 2, eyeY, eyeW, 1, dark(skin, 0.42));
  }
  // ---------- nose ----------
  p.poly(
    [
      [cx - hr * 0.08, hy + hr * 0.12],
      [cx + hr * 0.16, hy + hr * 0.46],
      [cx - hr * 0.24, hy + hr * 0.5],
    ],
    shade
  );
  p.rect(cx - hr * 0.26, hy + hr * 0.46, hr * 0.42, 1, dark(skin, 0.5));
  // ---------- mouth: a hard dark bar, open mouthed for the shouters ----------
  if (c.id === 'zhangfei' || c.id === 'weiyan') {
    p.rect(cx - hr * 0.34, hy + hr * 0.62, hr * 0.68, hr * 0.3, 0x1c1014);
    p.rect(cx - hr * 0.26, hy + hr * 0.66, hr * 0.52, hr * 0.12, 0xe8e2dc); // teeth
  } else {
    p.rect(cx - hr * 0.3, hy + hr * 0.66, hr * 0.6, Math.max(1, hr * 0.1), dark(skin, 0.55));
  }

  // ---------- beards ----------
  const beard = pal.beard;
  if (beard && c.beardStyle !== 'none') {
    const bc = beard;
    const bl = bright(beard, 0.25);
    if (c.beardStyle === 'long') {
      // moustache wings
      p.poly(
        [
          [cx - hr * 0.8, hy + hr * 0.44],
          [cx, hy + hr * 0.5],
          [cx + hr * 0.8, hy + hr * 0.44],
          [cx + hr * 0.45, hy + hr * 0.78],
          [cx - hr * 0.45, hy + hr * 0.78],
        ],
        bc
      );
      // the body of the beard: below the mouth, over the chest
      p.poly(
        [
          [cx - hr * 0.82, hy + hr * 0.78],
          [cx + hr * 0.82, hy + hr * 0.78],
          [cx + hr * 0.7, hy + hr * 1.7],
          [cx + hr * 0.18, size * 1.02],
          [cx - hr * 0.5, hy + hr * 1.55],
        ],
        bc
      );
      // lit strands
      for (let i = -2; i <= 2; i++) {
        p.stroke(cx + i * hr * 0.22, hy + hr * 0.95, cx + i * hr * 0.3, hy + hr * 1.55, 1, i % 2 ? bl : dark(bc, 0.25));
      }
    } else if (c.beardStyle === 'full') {
      // heavy cheek fringe that stops above the mouth
      p.poly(
        [
          [cx - hr * 0.95, hy + hr * 0.2],
          [cx - hr * 0.55, hy + hr * 0.75],
          [cx + hr * 0.55, hy + hr * 0.75],
          [cx + hr * 0.95, hy + hr * 0.2],
          [cx + hr * 0.95, hy + hr * 0.9],
          [cx, hy + hr * 1.75],
          [cx - hr * 0.95, hy + hr * 0.9],
        ],
        bc
      );
      p.poly(
        [
          [cx - hr * 0.9, hy + hr * 0.52],
          [cx, hy + hr * 0.46],
          [cx + hr * 0.9, hy + hr * 0.52],
          [cx + hr * 0.6, hy + hr * 0.86],
          [cx - hr * 0.6, hy + hr * 0.86],
        ],
        bc
      );
      p.stroke(cx - hr * 0.3, hy + hr * 0.95, cx - hr * 0.35, hy + hr * 1.5, 1, bl);
      p.stroke(cx + hr * 0.28, hy + hr * 0.95, cx + hr * 0.3, hy + hr * 1.5, 1, dark(bc, 0.3));
    } else if (c.beardStyle === 'goatee') {
      p.poly(
        [
          [cx - hr * 0.34, hy + hr * 0.6],
          [cx + hr * 0.34, hy + hr * 0.6],
          [cx + hr * 0.1, hy + hr * 1.5],
          [cx - hr * 0.16, hy + hr * 1.5],
        ],
        bc
      );
      p.stroke(cx - hr * 0.75, hy + hr * 0.5, cx - hr * 0.25, hy + hr * 0.58, 1.5, bc);
      p.stroke(cx + hr * 0.75, hy + hr * 0.5, cx + hr * 0.25, hy + hr * 0.58, 1.5, bc);
    } else if (c.beardStyle === 'moustache') {
      p.rect(cx - hr * 0.55, hy + hr * 0.52, hr * 1.1, Math.max(1, hr * 0.16), bc);
    }
  }

  // ---------- headgear ----------
  const trim = pal.trim;
  if (c.helmet === 'band') {
    // cloth headband, knotted on the side
    p.rect(cx - hr * 1.02, hy - hr * 0.74, hr * 2.04, hr * 0.22, pal.cloth);
    p.rect(cx - hr * 1.02, hy - hr * 0.56, hr * 2.04, Math.max(1, hr * 0.1), trim);
    p.rect(cx - hr * 1.02, hy - hr * 0.46, hr * 2.04, Math.max(1, hr * 0.05), dark(trim, 0.3));
    p.ellipse(cx, hy - hr * 1.0, hr * 0.5, hr * 0.3, hair);
    p.poly(
      [
        [cx + hr * 0.9, hy - hr * 0.7],
        [cx + hr * 1.6, hy - hr * 0.35],
        [cx + hr * 1.5, hy - hr * 0.05],
        [cx + hr * 0.85, hy - hr * 0.42],
      ],
      dark(pal.cloth, 0.2)
    );
  } else if (c.helmet === 'plume') {
    // Silver helm that leaves the brow visible, with the white plume flowing
    // back off the crest - not a white slab over the whole head.
    p.poly(
      [
        [cx - hr * 0.96, hy - hr * 0.62],
        [cx - hr * 0.88, hy - hr * 1.06],
        [cx - hr * 0.15, hy - hr * 1.24],
        [cx + hr * 0.85, hy - hr * 1.02],
        [cx + hr * 1.0, hy - hr * 0.6],
        [cx + hr * 0.66, hy - hr * 0.7],
        [cx - hr * 0.66, hy - hr * 0.72],
      ],
      bright(pal.armor, 0.05)
    );
    // brow band
    p.rect(cx - hr * 0.96, hy - hr * 0.74, hr * 1.9, Math.max(1, hr * 0.14), trim);
    // crest fin
    p.poly(
      [
        [cx - hr * 0.24, hy - hr * 1.2],
        [cx + hr * 0.12, hy - hr * 1.78],
        [cx + hr * 0.52, hy - hr * 1.16],
      ],
      trim
    );
    // plume trailing to the right (behind the head)
    p.poly(
      [
        [cx + hr * 0.2, hy - hr * 1.5],
        [cx + hr * 1.5, hy - hr * 1.15],
        [cx + hr * 1.62, hy - hr * 0.72],
        [cx + hr * 1.1, hy - hr * 0.85],
        [cx + hr * 0.5, hy - hr * 1.15],
      ],
      0xf4f7ff
    );
    p.poly(
      [
        [cx + hr * 0.2, hy - hr * 1.5],
        [cx + hr * 1.2, hy - hr * 1.18],
        [cx + hr * 1.0, hy - hr * 0.98],
        [cx + hr * 0.4, hy - hr * 1.3],
      ],
      0xc9d4e6
    );
  } else if (c.helmet === 'helm' || c.helmet === 'crown') {
    p.ellipse(cx, hy - hr * 0.62, hr * 1.08, hr * 0.8, pal.armorDark);
    p.rect(cx - hr * 1.08, hy - hr * 0.7, hr * 2.16, hr * 0.16, trim);
    p.rect(cx - hr * 1.08, hy - hr * 0.44, hr * 0.26, hr * 0.62, pal.armorDark); // cheek flap
    // crest
    p.poly(
      [
        [cx - hr * 0.5, hy - hr * 0.9],
        [cx, hy - hr * 1.85],
        [cx + hr * 0.55, hy - hr * 0.9],
      ],
      trim
    );
    p.poly(
      [
        [cx - hr * 0.18, hy - hr * 0.95],
        [cx, hy - hr * 1.6],
        [cx + hr * 0.2, hy - hr * 0.95],
      ],
      bright(trim, 0.4)
    );
  } else if (c.helmet === 'none') {
    // Hair cap sits over the skull: the mane behind is hidden by the face, so
    // the crown must be painted last or the warrior reads as bald.
    p.poly(
      [
        [cx - hr * 0.98, hy - hr * 0.42],
        [cx - hr * 0.8, hy - hr * 1.0],
        [cx - hr * 0.1, hy - hr * 1.24],
        [cx + hr * 0.75, hy - hr * 1.0],
        [cx + hr * 1.02, hy - hr * 0.35],
        [cx + hr * 0.82, hy - hr * 0.12],
        [cx + hr * 0.5, hy - hr * 0.66],
        [cx - hr * 0.5, hy - hr * 0.62],
        [cx - hr * 0.85, hy - hr * 0.1],
      ],
      hair
    );
    // widow's peak + a couple of stray locks over the brow
    p.poly(
      [
        [cx - hr * 0.3, hy - hr * 0.66],
        [cx + hr * 0.05, hy - hr * 0.36],
        [cx + hr * 0.35, hy - hr * 0.68],
      ],
      hair
    );
    p.stroke(cx - hr * 0.55, hy - hr * 0.9, cx - hr * 0.2, hy - hr * 1.06, 1, bright(hair, 0.35));
    p.stroke(cx + hr * 0.2, hy - hr * 1.05, cx + hr * 0.6, hy - hr * 0.86, 1, bright(hair, 0.22));
    // hide thong binding the topknot
    p.rect(cx - hr * 0.16, hy - hr * 1.3, hr * 0.36, 2, pal.trimDark);
  } else if (c.helmet === 'mask') {
    p.ellipse(cx, hy + hr * 0.05, hr * 0.98, hr * 0.8, 0x8f2f28);
    p.rect(cx - hr * 0.6, hy - hr * 0.02, hr * 0.4, hr * 0.22, 0xffe066);
    p.rect(cx + hr * 0.2, hy - hr * 0.02, hr * 0.4, hr * 0.22, 0xffe066);
  }
  // ---------- rim light + outline ----------
  p.stroke(cx - hr * 0.95, hy - hr * 0.6, cx - hr * 1.0, hy + hr * 0.5, 1, bright(skin, 0.28));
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
