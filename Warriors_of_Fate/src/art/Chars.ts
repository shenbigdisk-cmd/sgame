import { Color, Painter, P, dark, bright, mix, rgb } from './Painter';

export type WeaponKind = 'guandao' | 'spear' | 'bow' | 'saber' | 'fist' | 'halberd' | 'sword' | 'hammer' | 'twinblade' | 'staff' | 'axe' | 'whipsword';

export interface Palette {
  skin: Color;
  skinDark: Color;
  hair: Color;
  beard: Color | null;
  armor: Color;
  armorDark: Color;
  armorLight: Color;
  cloth: Color;
  clothDark: Color;
  clothLight: Color;
  trim: Color;
  trimDark: Color;
  cape: Color | null;
  pants: Color;
  boots: Color;
  weaponMetal: Color;
  weaponDark: Color;
  weaponAccent: Color;
}

export interface Chars {
  id: string;
  palette: Palette;
  /** total standing height in world px */
  height: number;
  /** body bulk multiplier */
  bulk: number;
  weapon: WeaponKind;
  helmet: 'plume' | 'band' | 'helm' | 'crown' | 'none' | 'mask';
  beardStyle: 'long' | 'full' | 'goatee' | 'none' | 'moustache';
  cape: boolean;
  /** pauldron size multiplier */
  pauldron: number;
  /** bare torso: no chest plate, muscles + tattoos instead of armour */
  bareChest?: boolean;
  /** tattered / ragged armour edge instead of clean plates */
  ragged?: boolean;
  /** hunched old-man posture (head sits lower, shoulders roll forward) */
  hunch?: number;
  /** rider flag (sits on horse: legs are drawn short/bent) */
  accentGlow?: Color;
}

const basePalette = (): Palette => ({
  skin: P.skin,
  skinDark: P.skinShade,
  hair: 0x161219,
  beard: null,
  armor: P.blue,
  armorDark: P.blueDark,
  armorLight: P.blueLight,
  cloth: P.red,
  clothDark: P.redDark,
  clothLight: P.redLight,
  trim: P.gold,
  trimDark: P.goldShade,
  cape: null,
  pants: 0x24283a,
  boots: 0x1a1c26,
  weaponMetal: 0xd7dde8,
  weaponDark: 0x7d8798,
  weaponAccent: 0x8b5a2b,
});

export const Chars = {
  hero(id: string): Chars {
    const p = basePalette();
    switch (id) {
      case 'guanyu': {
        Object.assign(p, {
          hair: 0x101015,
          beard: 0x14141c,
          armor: 0x2f6fbf,
          armorDark: 0x17406f,
          armorLight: 0x7ab4ea,
          cloth: 0x2f6fbf,
          clothDark: 0x143c68,
          clothLight: 0x8cc4f2,
          trim: 0xf2c544,
          trimDark: 0xa8801a,
          cape: 0x1c6b4a,
          pants: 0x2c4a63,
          boots: 0x23262e,
          weaponMetal: 0xcfe3ef,
          weaponDark: 0x7f99a8,
          weaponAccent: 0x8b5a2b,
        });
        return {
          id, palette: p, height: 63, bulk: 1.02, weapon: 'fist', helmet: 'band',
          beardStyle: 'long', cape: true, pauldron: 1.15,
        };
      }
      case 'zhangfei': {
        Object.assign(p, {
          hair: 0x3a2f42, beard: 0x2e2636,
          armor: 0xe0a326, armorDark: 0x8d5a10, armorLight: 0xffd45e,
          cloth: 0xd9701c, clothDark: 0x8a3f0c, clothLight: 0xffa03c,
          trim: 0x8a4a1c, trimDark: 0x5a2c0e,
          cape: 0xc23a2e, pants: 0x6b4a1c, boots: 0x171210,
          weaponMetal: 0xc9c9c9, weaponDark: 0x707070, weaponAccent: 0x5b3b1f,
        });
        return {
          id, palette: p, height: 67, bulk: 1.42, weapon: 'fist', helmet: 'none',
          beardStyle: 'full', cape: false, pauldron: 1.5, bareChest: true,
        };
      }
      case 'zhaoyun': {
        Object.assign(p, {
          hair: 0x1a1622, beard: null,
          armor: 0xe8eff8, armorDark: 0x8fa4c4, armorLight: 0xffffff,
          cloth: 0x2f6fbf, clothDark: 0x1a3a63, clothLight: 0x9ccdf5,
          trim: 0x9fc7ee, trimDark: 0x5b83ae,
          cape: 0xf4f7ff, pants: 0xc3ccdb, boots: 0x2a2f3d,
          weaponMetal: 0xe8f2ff, weaponDark: 0x9db0c8, weaponAccent: 0xb8963f,
        });
        return {
          id, palette: p, height: 61, bulk: 0.9, weapon: 'sword', helmet: 'plume',
          beardStyle: 'none', cape: true, pauldron: 0.95,
          accentGlow: 0x6ba6e0,
        };
      }
      case 'huangzhong': {
        Object.assign(p, {
          hair: 0x2a2a30, beard: 0xe4e7ec,
          armor: 0xd8b12c, armorDark: 0x8a6c11, armorLight: 0xffe37a,
          cloth: 0xf0f2f6, clothDark: 0xb0b8c4, clothLight: 0xffffff,
          trim: 0xc2402a, trimDark: 0x7d2a17,
          cape: 0xc9a227, pants: 0x8a5c34, boots: 0x2b1e14,
          weaponMetal: 0xcfd8e2, weaponDark: 0x8b7a4a, weaponAccent: 0x6b4a22,
        });
        return {
          id, palette: p, height: 58, bulk: 0.94, weapon: 'bow', helmet: 'band',
          beardStyle: 'long', cape: true, pauldron: 1.0, hunch: 1,
        };
      }
      case 'weiyan': {
        Object.assign(p, {
          hair: 0x1a1015, beard: 0x1a1015,
          armor: 0xa8322a, armorDark: 0x5e1410, armorLight: 0xe8654e,
          cloth: 0x6b3a8a, clothDark: 0x3c1f52, clothLight: 0xa06dc4,
          trim: 0xf2c544, trimDark: 0x9c7a14,
          cape: 0x2d6b3f, pants: 0x40465a, boots: 0x1a1a22,
          weaponMetal: 0xdfe5ee, weaponDark: 0x8b93a4, weaponAccent: 0x9c6b2f,
        });
        return {
          id, palette: p, height: 62, bulk: 1.18, weapon: 'fist', helmet: 'helm',
          beardStyle: 'goatee', cape: true, pauldron: 1.05, ragged: true,
        };
      }
      default:
        return Chars.hero('guanyu');
    }
  },

  enemy(kind: string): Chars {
    const p = basePalette();
    switch (kind) {
      case 'soldier': {
        Object.assign(p, {
          hair: 0x1d1a1f, armor: 0x54607a, armorDark: 0x2e3749, armorLight: 0x8593ad,
          cloth: 0x7a4a2a, clothDark: 0x4b2c17, clothLight: 0xa87a4a,
          trim: 0xa9b3c4, trimDark: 0x5f6a7d, pants: 0x3a3f4e, boots: 0x1c1e26,
          weaponMetal: 0xc2cbd8, weaponDark: 0x767f8f, weaponAccent: 0x5b3b1f,
        });
        return { id: kind, palette: p, height: 55, bulk: 0.94, weapon: 'spear', helmet: 'helm', beardStyle: 'none', cape: false, pauldron: 0.85 };
      }
      case 'spearman': {
        Object.assign(p, {
          hair: 0x1d1a1f, armor: 0x3f6b4a, armorDark: 0x234030, armorLight: 0x6ba57c,
          cloth: 0x2f4a6b, clothDark: 0x1b2d43, clothLight: 0x57789b,
          trim: 0xc8a44a, trimDark: 0x7d6623, pants: 0x33402f, boots: 0x1b1f1a,
          weaponMetal: 0xccd5e0, weaponDark: 0x7a8494, weaponAccent: 0x6b4626,
        });
        return { id: kind, palette: p, height: 56, bulk: 0.98, weapon: 'spear', helmet: 'helm', beardStyle: 'moustache', cape: false, pauldron: 0.95 };
      }
      case 'archer': {
        Object.assign(p, {
          hair: 0x22201c, armor: 0x6b5433, armorDark: 0x3d2f1b, armorLight: 0x9c8154,
          cloth: 0x2c6b62, clothDark: 0x1a423d, clothLight: 0x4f9c90,
          trim: 0xd0b15a, trimDark: 0x836b26, pants: 0x3b3628, boots: 0x201d16,
          weaponMetal: 0xd7c08a, weaponDark: 0x8a7448, weaponAccent: 0x6b4626,
        });
        return { id: kind, palette: p, height: 55, bulk: 0.92, weapon: 'bow', helmet: 'band', beardStyle: 'none', cape: false, pauldron: 0.8 };
      }
      case 'brute': {
        Object.assign(p, {
          hair: 0x191318, armor: 0x5c4a72, armorDark: 0x332640, armorLight: 0x8f77ab,
          cloth: 0x8a2f28, clothDark: 0x541a16, clothLight: 0xbd5348,
          trim: 0xc9a227, trimDark: 0x7d6414, pants: 0x2c2838, boots: 0x17141d,
          weaponMetal: 0xa8a8b4, weaponDark: 0x63636f, weaponAccent: 0x4a3a22,
        });
        return { id: kind, palette: p, height: 67, bulk: 1.4, weapon: 'hammer', helmet: 'helm', beardStyle: 'full', cape: false, pauldron: 1.35 };
      }
      case 'lidian': {
        Object.assign(p, {
          hair: 0x1a1a22, beard: 0x1f1a24, armor: 0x2b3f6b, armorDark: 0x172439, armorLight: 0x527196,
          cloth: 0x8f2f28, clothDark: 0x591a16, clothLight: 0xd0554a,
          trim: 0xf2c544, trimDark: 0x9e7c14, cape: 0x8f2f28,
          pants: 0x2a2e3d, boots: 0x161821,
          weaponMetal: 0xdae3ee, weaponDark: 0x8894a6, weaponAccent: 0x8b5a2b,
        });
        return { id: kind, palette: p, height: 68, bulk: 1.12, weapon: 'halberd', helmet: 'crown', beardStyle: 'goatee', cape: true, pauldron: 1.2 };
      }
      case 'assassin': {
        Object.assign(p, {
          hair: 0x14101a, beard: null, skin: 0xf6cfae, skinDark: 0xc89b78,
          armor: 0x9c3b6e, armorDark: 0x5e2143, armorLight: 0xd06c9c,
          cloth: 0x3f2a56, clothDark: 0x261838, clothLight: 0x6b4c8c,
          trim: 0xe8c86a, trimDark: 0x94802f, cape: 0x9c3b6e,
          pants: 0x3a2233, boots: 0x1d1220,
          weaponMetal: 0xe0e6f0, weaponDark: 0x93a0b4, weaponAccent: 0x9c3b6e,
        });
        return { id: kind, palette: p, height: 57, bulk: 0.86, weapon: 'twinblade', helmet: 'band', beardStyle: 'none', cape: true, pauldron: 0.75 };
      }
      case 'xiahoudun': {
        Object.assign(p, {
          hair: 0x120f16, beard: 0x120f16, armor: 0x3a2a4e, armorDark: 0x201630, armorLight: 0x6a5185,
          cloth: 0x241a30, clothDark: 0x140e1d, clothLight: 0x4a3a60,
          trim: 0xd0b15a, trimDark: 0x83702a, cape: 0x241a30,
          pants: 0x241f30, boots: 0x120f18,
          weaponMetal: 0xd5dbe6, weaponDark: 0x828d9f, weaponAccent: 0x7a2f28,
        });
        return { id: kind, palette: p, height: 68, bulk: 1.16, weapon: 'guandao', helmet: 'helm', beardStyle: 'full', cape: true, pauldron: 1.25 };
      }
      case 'xuchu': {
        Object.assign(p, {
          hair: 0x191318, beard: 0x191318, armor: 0x7a5a30, armorDark: 0x46311a, armorLight: 0xb08a52,
          cloth: 0x2f4a6b, clothDark: 0x1b2d43, clothLight: 0x5b7ea6,
          trim: 0xd8c27a, trimDark: 0x8a7530, cape: 0x7a2f28,
          pants: 0x34302a, boots: 0x1b1712,
          weaponMetal: 0xaeb4c0, weaponDark: 0x6a707c, weaponAccent: 0x5c3a1f,
        });
        return { id: kind, palette: p, height: 72, bulk: 1.5, weapon: 'hammer', helmet: 'helm', beardStyle: 'full', cape: false, pauldron: 1.45 };
      }
      case 'caoren': {
        Object.assign(p, {
          hair: 0x1a161e, beard: 0x1a161e, armor: 0x3d6b8f, armorDark: 0x22425a, armorLight: 0x6ea3c4,
          cloth: 0x8a6a22, clothDark: 0x54400f, clothLight: 0xc2a04a,
          trim: 0xe2d9a8, trimDark: 0x8e8452, cape: 0x2f4a6b,
          pants: 0x2b3444, boots: 0x161a22,
          weaponMetal: 0xd6dfea, weaponDark: 0x8692a4, weaponAccent: 0x6b4a22,
        });
        return { id: kind, palette: p, height: 68, bulk: 1.14, weapon: 'sword', helmet: 'crown', beardStyle: 'goatee', cape: true, pauldron: 1.2 };
      }
      case 'chunyu': {
        Object.assign(p, {
          hair: 0x141018, beard: 0x201820, armor: 0x6b2f6b, armorDark: 0x3d1a3d, armorLight: 0xa05aa0,
          cloth: 0x2f6b4f, clothDark: 0x1a4230, clothLight: 0x5a9c78,
          trim: 0xd8c27a, trimDark: 0x8a7530, cape: 0x2f6b4f,
          pants: 0x33284a, boots: 0x191320,
          weaponMetal: 0xdfe6f0, weaponDark: 0x8b94a6, weaponAccent: 0x8b5a2b,
        });
        return { id: kind, palette: p, height: 69, bulk: 1.16, weapon: 'guandao', helmet: 'crown', beardStyle: 'full', cape: true, pauldron: 1.25 };
      }
      case 'yanming': {
        Object.assign(p, {
          hair: 0x1a1418, beard: 0x1a1418, armor: 0x2f5a2a, armorDark: 0x1a3517, armorLight: 0x5f9455,
          cloth: 0x8a6a22, clothDark: 0x54400f, clothLight: 0xc2a04a,
          trim: 0xd0e0a0, trimDark: 0x7f8a52, cape: 0x8a6a22,
          pants: 0x2a3826, boots: 0x141a12,
          weaponMetal: 0xdae3ee, weaponDark: 0x8894a6, weaponAccent: 0x6b4a22,
        });
        return { id: kind, palette: p, height: 72, bulk: 1.35, weapon: 'halberd', helmet: 'helm', beardStyle: 'full', cape: true, pauldron: 1.3 };
      }
      case 'xiahoujie': {
        Object.assign(p, {
          hair: 0x181420, beard: 0x181420, armor: 0x4a3a6b, armorDark: 0x2a1f42, armorLight: 0x7f6aa8,
          cloth: 0xb03a2a, clothDark: 0x6b2018, clothLight: 0xe0735a,
          trim: 0xe0c878, trimDark: 0x8f7a2f, cape: 0xb03a2a,
          pants: 0x2e2a3e, boots: 0x171420,
          weaponMetal: 0xd8e0ea, weaponDark: 0x8790a2, weaponAccent: 0x7a2f28,
        });
        return { id: kind, palette: p, height: 68, bulk: 1.08, weapon: 'spear', helmet: 'crown', beardStyle: 'goatee', cape: true, pauldron: 1.15 };
      }
      case 'zhangliao': {
        Object.assign(p, {
          hair: 0x14101a, beard: 0x14101a, armor: 0x27446b, armorDark: 0x142740, armorLight: 0x5a7fa8,
          cloth: 0xc2a04a, clothDark: 0x7a6020, clothLight: 0xf0d88a,
          trim: 0xf4e2a0, trimDark: 0x9a8548, cape: 0x27446b,
          pants: 0x24303e, boots: 0x141a22,
          weaponMetal: 0xe8eef8, weaponDark: 0x93a0b4, weaponAccent: 0x8b5a2b,
        });
        return { id: kind, palette: p, height: 70, bulk: 1.1, weapon: 'sword', helmet: 'crown', beardStyle: 'goatee', cape: true, pauldron: 1.2 };
      }
      case 'xuhuang': {
        Object.assign(p, {
          hair: 0x1e1a16, beard: 0x1e1a16, armor: 0x6b4a22, armorDark: 0x3d2a10, armorLight: 0xa87a3a,
          cloth: 0x3a5a7a, clothDark: 0x203648, clothLight: 0x6a90b4,
          trim: 0xd8c27a, trimDark: 0x8a7530, cape: 0x3a5a7a,
          pants: 0x372e26, boots: 0x1b1612,
          weaponMetal: 0xcdd6e2, weaponDark: 0x7d879a, weaponAccent: 0x6b4626,
        });
        return { id: kind, palette: p, height: 70, bulk: 1.2, weapon: 'halberd', helmet: 'helm', beardStyle: 'full', cape: true, pauldron: 1.25 };
      }
      case 'lubu': {
        Object.assign(p, {
          hair: 0x100e14, beard: null, armor: 0x9c2222, armorDark: 0x5a1010, armorLight: 0xd0503a,
          cloth: 0x1a1a26, clothDark: 0x0e0e16, clothLight: 0x3a3a52,
          trim: 0xf2c544, trimDark: 0x9e7c14, cape: 0x9c2222,
          pants: 0x1e1a24, boots: 0x0e0c12,
          weaponMetal: 0xf0f4fa, weaponDark: 0x9aa4b6, weaponAccent: 0xc23a2e,
        });
        return { id: kind, palette: p, height: 76, bulk: 1.28, weapon: 'guandao', helmet: 'crown', beardStyle: 'none', cape: true, pauldron: 1.35 };
      }
      case 'caocao': {
        Object.assign(p, {
          hair: 0x16121a, beard: 0x16121a, armor: 0x2a2a4a, armorDark: 0x15152a, armorLight: 0x5a5a8a,
          cloth: 0x8a1020, clothDark: 0x4a0810, clothLight: 0xc23040,
          trim: 0xf2c544, trimDark: 0x9e7c14, cape: 0x8a1020,
          pants: 0x1e1e30, boots: 0x101018,
          weaponMetal: 0xe4ebf5, weaponDark: 0x8d97a9, weaponAccent: 0x8b5a2b,
        });
        return { id: kind, palette: p, height: 72, bulk: 1.15, weapon: 'sword', helmet: 'crown', beardStyle: 'goatee', cape: true, pauldron: 1.22 };
      }
      default:
        return Chars.enemy('soldier');
    }
  },
};

/* ------------------------------------------------------------------ *
 *  Skeleton + drawing                                                *
 * ------------------------------------------------------------------ */

export interface Limb {
  a: [number, number];
  b: [number, number];
  c: [number, number]; // end (foot/hand)
}

export interface Pose {
  /** hip height */
  hipY: number;
  hipX: number;
  /** torso lean in radians (positive = leaning forward/left-facing forward) */
  lean: number;
  /** head extra offset */
  headX: number;
  headY: number;
  backArm: Limb;
  frontArm: Limb;
  backLeg: Limb;
  frontLeg: Limb;
  /** weapon tip relative to hand (unit-ish vector, scaled by weapon length) */
  wa: number;
  wl: number;
  crouch: number;
  /** body vertical squash */
  tilt: number;
}

const rot = (x: number, y: number, a: number): [number, number] => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];

/** Convert a pose-space (y up, feet at 0) point to painter space. */
export const toPixel = (ox: number, oy: number, x: number, y: number): [number, number] => [ox + x, oy - y];

/**
 * Draws a full warrior. Left-facing by default; `facingRight` mirrors the end result.
 * Returns the painter used (sized to the frame).
 */
export function drawWarrior(
  chars: Chars,
  pose: Pose,
  opts: {
    frameW: number;
    frameH: number;
    groundY: number;
    centerX: number;
    phase?: number;
    action?: 'idle' | 'walk' | 'attack' | 'hurt' | 'air' | 'guard' | 'down' | 'ride';
    tint?: Color | null;
  }
): Painter {
  const p = new Painter(opts.frameW, opts.frameH);
  const pal = chars.palette;
  const H = chars.height;
  const bulk = chars.bulk;
  const ox = opts.centerX;
  const oy = opts.groundY;
  const phase = opts.phase ?? 0;
  const tint = opts.tint ?? null;

  const base = (c: Color) => tint ?? c;
  const darken = (c: Color) => tint ?? dark(c, 0.24);
  const lite = (c: Color) => tint ?? bright(c, 0.24);
  const deep = (c: Color) => tint ?? dark(c, 0.45);

  const shoulderW = H * 0.152 * bulk;
  const hipW = H * 0.122 * bulk;
  const armR = H * 0.049 * bulk;
  const legR = H * 0.068 * bulk;
  const W = (x: number, y: number): [number, number] => toPixel(ox, oy, x, y);

  const hip: [number, number] = [pose.hipX, pose.hipY];
  const lean = pose.lean;
  const up = rot(0, 1, lean);
  const sd = rot(1, 0, lean);
  const shoulder: [number, number] = [hip[0] + up[0] * H * 0.33, hip[1] + up[1] * H * 0.33];
  const neckPt: [number, number] = [hip[0] + up[0] * H * 0.415, hip[1] + up[1] * H * 0.415];

  const S = W(shoulder[0], shoulder[1]);
  const HP = W(hip[0], hip[1]);
  const NP = W(neckPt[0], neckPt[1]);

  const limb = (l: Limb) => ({
    a: W(l.a[0], l.a[1]),
    b: W(l.b[0], l.b[1]),
    c: W(l.c[0], l.c[1]),
  });

  const backArm = limb(pose.backArm);
  const frontArm = limb(pose.frontArm);
  const backLeg = limb(pose.backLeg);
  const frontLeg = limb(pose.frontLeg);

  /* ---------------- back arm (shaded, behind everything) ---------------- */
  {
    const aw = armR;
    // sleeve tapers into the forearm, the elbow gets a real joint
    p.taper(backArm.a[0], backArm.a[1], backArm.b[0], backArm.b[1], aw * 2.65, aw * 2.0, deep(pal.cloth));
    p.ellipse(backArm.b[0], backArm.b[1], aw * 1.05, aw * 1.0, deep(pal.cloth));
    // bracer cuff catches the rim light even on the shaded arm
    p.taper(backArm.b[0], backArm.b[1], backArm.c[0], backArm.c[1], aw * 2.1, aw * 1.65, deep(pal.skin));
    p.ellipse(backArm.c[0], backArm.c[1], aw * 1.15, aw * 1.05, deep(pal.skin));
  }

  /* ---------------- back leg ---------------- */
  {
    // thigh swells, knee narrows, boot flares out at the ankle
    p.taper(backLeg.a[0], backLeg.a[1], backLeg.b[0], backLeg.b[1], legR * 2.45, legR * 1.8, deep(pal.pants));
    p.ellipse(backLeg.b[0], backLeg.b[1], legR * 1.0, legR * 0.9, deep(pal.pants));
    p.taper(backLeg.b[0], backLeg.b[1], backLeg.c[0], backLeg.c[1], legR * 1.8, legR * 2.0, deep(pal.pants));
    // boot: ankle + sole
    {
      const bx = backLeg.c[0];
      const by = backLeg.c[1];
      const r = legR;
      p.ellipse(bx + r * 0.2, by - r * 0.3, r * 1.3, r * 0.9, deep(pal.boots));
      p.poly(
        [
          [bx - r * 1.7, by + r * 0.15],
          [bx - r * 0.6, by - r * 0.65],
          [bx + r * 1.0, by - r * 0.5],
          [bx + r * 1.2, by + r * 0.45],
          [bx - r * 1.6, by + r * 0.55],
        ],
        deep(pal.boots)
      );
      p.rect(bx - r * 1.65, by + r * 0.38, r * 2.9, 1, bright(deep(pal.boots), 0.35));
      p.rect(bx - r * 1.65, by + r * 0.55, r * 2.9, 2, dark(deep(pal.boots), 0.5));
    }
  }

  /* ---------------- cape ---------------- */
  if (chars.cape && pal.cape && opts.action !== 'down') {
    const sway = Math.sin(phase * 1.1) * H * 0.03;
    const a0 = W(shoulder[0] - sd[0] * H * 0.01, shoulder[1] - H * 0.02);
    const a1 = W(hip[0] - sd[0] * H * 0.1, hip[1] + H * 0.02);
    const a2 = W(hip[0] - sd[0] * H * 0.16 - up[0] * H * 0.1, hip[1] - H * 0.16 + sway * 0.4);
    const a3 = W(hip[0] - sd[0] * H * 0.02 + up[0] * H * 0.05, hip[1] - H * 0.2);
    p.poly([a0, a1, a2, a3], darken(pal.cape));
    p.poly([a0, a1, a2], tint ?? pal.cape);

  }

  /* ---------------- torso ---------------- */
  {
    const t = [
      W(shoulder[0] - sd[0] * shoulderW, shoulder[1] - sd[1] * shoulderW),
      W(shoulder[0] + sd[0] * shoulderW, shoulder[1] + sd[1] * shoulderW),
      W(hip[0] + sd[0] * hipW, hip[1] + sd[1] * hipW),
      W(hip[0] - sd[0] * hipW, hip[1] - sd[1] * hipW),
    ];
    // bare-chested fighters show skin where everyone else shows a cuirass
    const torsoBase = chars.bareChest ? base(pal.skin) : base(pal.armor);
    const torsoLite = chars.bareChest ? bright(base(pal.skin), 0.14) : lite(pal.armor);
    const torsoDeep = chars.bareChest ? deep(pal.skinDark) : deep(pal.armorDark);
    p.poly(t, torsoBase);
    // lit chest plate on the facing side
    p.poly(
      [
        [t[0][0] + 1, t[0][1]],
        [t[1][0], t[1][1]],
        [t[2][0], t[2][1]],
        [t[3][0] + 2, t[3][1]],
      ],
      torsoLite
    );
    if (chars.bareChest) {
      // Bare torso: the arcade Zhang Fei fights stripped to the waist. Pecs,
      // abs and a shoulder tattoo instead of lames, so he reads instantly.
      const cx = (NP[0] + HP[0]) / 2 + hipW * 0.25;
      const cy = (NP[1] + HP[1]) / 2;
      // pectorals
      p.ellipse(cx - hipW * 0.42, cy - hipW * 0.1, hipW * 0.5, hipW * 0.36, bright(base(pal.skin), 0.16));
      p.ellipse(cx + hipW * 0.5, cy - hipW * 0.12, hipW * 0.5, hipW * 0.34, base(pal.skin));
      p.stroke(cx - hipW * 0.05, cy - hipW * 0.45, cx - hipW * 0.05, cy + hipW * 0.18, 1, deep(pal.skinDark));
      // abs: three rows of blocks
      for (let r = 0; r < 3; r++) {
        const yy = cy + hipW * (0.24 + r * 0.3);
        p.ellipse(cx - hipW * 0.3, yy, hipW * 0.24, hipW * 0.15, bright(base(pal.skin), 0.14));
        p.ellipse(cx + hipW * 0.28, yy, hipW * 0.24, hipW * 0.15, base(pal.skin));
        p.rect(cx - hipW * 0.52, yy + hipW * 0.17, hipW * 1.05, 1, deep(pal.skinDark));
      }
      // tattoo band across the chest + shoulder
      p.stroke(NP[0] - shoulderW * 0.5, NP[1] + 3, NP[0] + shoulderW * 0.7, NP[1] + 7, 2, base(pal.clothDark));
      p.ellipse(cx - hipW * 0.9, cy - hipW * 0.55, hipW * 0.3, hipW * 0.22, base(pal.cloth));
      // leather strap slung over one shoulder only
      p.stroke(NP[0] - 2, NP[1] + 1, HP[0] + 2, HP[1] - 3, 2, base(pal.trimDark));
    } else if (chars.ragged) {
      // Ragged Wei Yan: plates with torn, uneven bottom edges
      for (let i = 1; i <= 2; i++) {
        const yy = NP[1] + (HP[1] - NP[1]) * (i / 3);
        const xx = S[0] + (HP[0] - S[0]) * (i / 3);
        for (let k = -2; k <= 2; k++) {
          const hh = 1 + ((i * 3 + k * 5) % 2);
          p.rect(xx + k * hipW * 0.34, yy, hipW * 0.3, hh, deep(pal.armorDark));
        }
      }
      p.stroke(NP[0] - 1, NP[1] + 2, HP[0] + 1, HP[1] - 2, 2.4, base(pal.trim));
    } else {
      // chest lamellar bands
      for (let i = 1; i <= 3; i++) {
        const yy = NP[1] + ((HP[1] - NP[1]) * i) / 4;
        const xx = S[0] + ((HP[0] - S[0]) * i) / 4;
        p.rect(xx - hipW * 0.8, yy, hipW * 1.8, 1, deep(pal.armorDark));
      }
      // harness cross strap
      p.stroke(NP[0] - 1, NP[1] + 2, HP[0] + 1, HP[1] - 2, 2.4, base(pal.trim));
      p.stroke(NP[0] - 1, NP[1] + 2, HP[0] + 1, HP[1] - 2, 1, base(pal.trimDark));
    }
    // rim light down the back edge and a specular on the chest plate
    p.stroke(t[0][0] + 1, t[0][1] + 2, t[3][0] + 1, t[3][1] - 2, 1.4, torsoLite);
    p.ellipse(NP[0] - shoulderW * 0.35, NP[1] + (HP[1] - NP[1]) * 0.3, hipW * 0.5, hipW * 0.42, chars.bareChest ? bright(base(pal.skin), 0.2) : bright(lite(pal.armor), 0.2));
    // collar
    p.poly(
      [
        [NP[0] - shoulderW * 0.9, NP[1] + 1],
        [NP[0] + shoulderW * 0.9, NP[1] + 1],
        [NP[0] + shoulderW * 0.3, NP[1] + 5],
        [NP[0] - shoulderW * 0.4, NP[1] + 5],
      ],
      torsoDeep
    );
    // belt: gold sash with a dark under-edge so the torso reads separately
    p.rect(HP[0] - hipW * 1.3, HP[1] - 3, hipW * 2.6, 5, base(pal.trim));
    p.rect(HP[0] - hipW * 1.3, HP[1] - 3, hipW * 2.6, 1, bright(base(pal.trim), 0.35));
    p.rect(HP[0] - hipW * 1.3, HP[1] + 1, hipW * 2.6, 2, dark(base(pal.trimDark), 0.35));
    // belt buckle
    p.rect(HP[0] - 2, HP[1] - 3, 5, 5, base(pal.trimDark));
    p.rect(HP[0] - 1, HP[1] - 2, 3, 3, bright(base(pal.trim), 0.2));
    // hanging skirt plates
    const skirtH = H * 0.105;
    const sway = Math.sin(phase) * 1.4;
    const plates = [-1.35, -0.55, 0.35, 1.15];
    for (let i = 0; i < plates.length; i++) {
      const px0 = HP[0] + plates[i] * hipW + sway * (i - 1.5) * 0.4;
      p.poly(
        [
          [px0, HP[1] + 2],
          [px0 + hipW * 0.85, HP[1] + 2],
          [px0 + hipW * 0.9 + sway * 0.5, HP[1] + 2 + skirtH],
          [px0 - sway * 0.3, HP[1] + 2 + skirtH],
        ],
        i % 2 === 0 ? base(pal.cloth) : darken(pal.cloth)
      );

    }
  }

  /* ---------------- pauldrons (over the torso, under the head) ---------------- */
  {
    const pr = H * 0.062 * chars.pauldron * (0.9 + bulk * 0.12);
    const p0 = W(shoulder[0] - sd[0] * shoulderW * 0.55, shoulder[1] + H * 0.012);
    const p1 = W(shoulder[0] + sd[0] * shoulderW * 0.35, shoulder[1] + H * 0.03);
    // back plate (shaded)
    p.ellipse(p1[0], p1[1], pr * 0.95, pr * 0.8, darken(pal.armor));
    p.ellipse(p1[0], p1[1] - 1, pr * 0.8, pr * 0.6, base(pal.armorDark));
    // front plate (lit) with two lamellar bands and a gold rim
    p.ellipse(p0[0], p0[1], pr, pr * 0.86, base(pal.armor));
    p.ellipse(p0[0] - 1, p0[1] - 2, pr * 0.78, pr * 0.6, lite(pal.armor));
    p.ring(p0[0], p0[1], pr, pr * 0.86, base(pal.armorDark), 1.2);
    p.stroke(p0[0] - pr * 0.85, p0[1] + pr * 0.2, p0[0] + pr * 0.85, p0[1] + pr * 0.15, 1, base(pal.trim));
    p.stroke(p0[0] - pr * 0.8, p0[1] + pr * 0.5, p0[0] + pr * 0.8, p0[1] + pr * 0.45, 1, darken(pal.armorDark));
  }

  /* ---------------- head ---------------- */
  {
    const hr = H * 0.118 * (bulk > 1.2 ? 1.02 : 1);
    const hx = NP[0] + Math.sin(lean) * H * 0.03 + pose.headX;
    const hy = NP[1] - hr * 0.95 + pose.headY;
    // neck
    p.rect(NP[0] - hr * 0.35, hy + hr * 0.2, hr * 0.7, NP[1] - hy - hr * 0.2, base(pal.skinDark));
    // skull
    p.ellipse(hx, hy, hr * 0.92, hr, base(pal.skin));
    // shading across the back of the skull
    p.poly(
      [
        [hx + hr * 0.3, hy - hr],
        [hx + hr * 0.95, hy - hr * 0.3],
        [hx + hr * 0.8, hy + hr * 0.7],
        [hx + hr * 0.15, hy + hr * 0.85],
      ],
      darken(pal.skin)
    );
    // jaw / chin
    p.ellipse(hx - hr * 0.15, hy + hr * 0.42, hr * 0.66, hr * 0.5, base(pal.skin));
    // ear
    p.ellipse(hx + hr * 0.62, hy + hr * 0.05, hr * 0.2, hr * 0.28, base(pal.skinDark));
    // cheekbone highlight keeps the face from reading as a flat blob
    p.ellipse(hx - hr * 0.55, hy + hr * 0.1, hr * 0.5, hr * 0.42, bright(base(pal.skin), 0.16));
    // eye (left facing): white, iris, heavy upper lid
    p.rect(hx - hr * 0.82, hy - hr * 0.24, 4, 3, base(0xf6f2ee));
    p.rect(hx - hr * 0.66, hy - hr * 0.24, 2, 2, base(0x201820));
    p.rect(hx - hr * 0.82, hy - hr * 0.38, 4, 1, deep(pal.skinDark));
    // fierce brow
    p.poly(
      [
        [hx - hr * 0.95, hy - hr * 0.42],
        [hx - hr * 0.2, hy - hr * 0.55],
        [hx - hr * 0.3, hy - hr * 0.32],
        [hx - hr * 0.9, hy - hr * 0.24],
      ],
      base(pal.hair)
    );
    // nose
    p.rect(hx - hr * 0.95, hy - hr * 0.02, 2, 2, base(pal.skinDark));
    // mouth shadow
    p.rect(hx - hr * 0.75, hy + hr * 0.34, 3, 1, base(pal.skinDark));

    // beard styles
    if (chars.beardStyle !== 'none' && pal.beard !== null) {
      const bc = base(pal.beard);
      const bd = deep(pal.beard);
      if (chars.beardStyle === 'long') {
        // moustache under the nose
        p.stroke(hx - hr * 0.95, hy + hr * 0.3, hx + hr * 0.55, hy + hr * 0.24, 2.4, bc);
        // flowing beard: starts at the chin line so the face stays readable
        p.ellipse(hx - hr * 0.2, hy + hr * 0.55, hr * 0.85, hr * 0.42, bc);
        p.poly(
          [
            [hx - hr * 0.85, hy + hr * 0.62],
            [hx + hr * 0.55, hy + hr * 0.58],
            [hx + hr * 0.75, hy + hr * 1.45],
            [hx + hr * 0.25, hy + hr * 2.45],
            [hx - hr * 0.15, hy + hr * 2.85],
            [hx - hr * 0.6, hy + hr * 2.0],
            [hx - hr * 0.78, hy + hr * 1.15],
          ],
          bc
        );
        p.poly(
          [
            [hx + hr * 0.15, hy + hr * 0.5],
            [hx + hr * 0.6, hy + hr * 0.45],
            [hx + hr * 0.35, hy + hr * 2.0],
            [hx + hr * 0.2, hy + hr * 2.3],
          ],
          bd
        );
      } else if (chars.beardStyle === 'full') {
        // A full beard must start BELOW the eye line, or it erases the face.
        // Cheek/jaw fringe, a heavy moustache, then the mass under the chin.
        p.poly(
          [
            [hx - hr * 0.9, hy + hr * 0.5],
            [hx + hr * 0.7, hy + hr * 0.45],
            [hx + hr * 0.55, hy + hr * 0.9],
            [hx - hr * 0.45, hy + hr * 0.95],
          ],
          bc
        );
        // moustache sweeping out past the cheeks
        p.stroke(hx - hr * 1.3, hy + hr * 0.52, hx + hr * 0.6, hy + hr * 0.44, 3, bc);
        p.poly(
          [
            [hx - hr * 1.3, hy + hr * 0.46],
            [hx - hr * 0.95, hy + hr * 0.36],
            [hx - hr * 0.9, hy + hr * 0.72],
          ],
          bc
        );
        // beard mass hanging off the jaw
        p.ellipse(hx - hr * 0.1, hy + hr * 1.0, hr * 0.85, hr * 0.55, bc);
        p.poly(
          [
            [hx - hr * 0.88, hy + hr * 0.78],
            [hx + hr * 0.62, hy + hr * 0.72],
            [hx + hr * 0.5, hy + hr * 1.6],
            [hx - hr * 0.1, hy + hr * 1.8],
            [hx - hr * 0.75, hy + hr * 1.45],
          ],
          bc
        );
        p.ellipse(hx - hr * 0.15, hy + hr * 1.0, hr * 0.4, hr * 0.32, bd);
      } else if (chars.beardStyle === 'goatee') {
        p.poly(
          [
            [hx - hr * 0.1, hy + hr * 0.35],
            [hx + hr * 0.55, hy + hr * 0.4],
            [hx + hr * 0.3, hy + hr * 1.45],
          ],
          bc
        );
        p.stroke(hx - hr * 0.9, hy + hr * 0.18, hx + hr * 0.55, hy + hr * 0.12, 2, bc);
      } else if (chars.beardStyle === 'moustache') {
        p.stroke(hx - hr * 0.95, hy + hr * 0.2, hx + hr * 0.6, hy + hr * 0.12, 2, bc);
        p.ellipse(hx + hr * 0.1, hy + hr * 0.6, hr * 0.35, hr * 0.3, bc);
      }
    }

    // headgear
    const hc = base(pal.armorDark);
    const hcl = lite(pal.armor);
    const trim = base(pal.trim);
    if (chars.helmet === 'band') {
      p.poly(
        [
          [hx - hr * 1.0, hy - hr * 0.85],
          [hx + hr * 1.0, hy - hr * 0.8],
          [hx + hr * 0.95, hy - hr * 0.35],
          [hx - hr * 1.0, hy - hr * 0.4],
        ],
        base(pal.cloth)
      );
      p.rect(hx - hr, hy - hr * 0.72, hr * 2, 1, trim);
      // headband tails whipping behind
      const tail = Math.sin(phase * 1.4) * 2;
      p.poly(
        [
          [hx + hr * 0.85, hy - hr * 0.75],
          [hx + hr * 2.1 + tail, hy - hr * 0.4],
          [hx + hr * 2.0 + tail, hy - hr * 0.15],
          [hx + hr * 0.9, hy - hr * 0.45],
        ],
        darken(pal.cloth)
      );
      // bun of hair
      p.ellipse(hx + hr * 0.15, hy - hr * 1.0, hr * 0.55, hr * 0.42, base(pal.hair));
    } else if (chars.helmet === 'plume') {
      p.ellipse(hx, hy - hr * 0.62, hr * 1.02, hr * 0.8, hcl);
      p.poly(
        [
          [hx - hr * 1.02, hy - hr * 0.6],
          [hx - hr * 0.85, hy - hr * 0.15],
          [hx - hr * 0.1, hy - hr * 0.25],
          [hx - hr * 0.2, hy - hr * 0.7],
        ],
        base(pal.armor)
      );
      p.rect(hx - hr, hy - hr * 0.78, hr * 2, 2, trim);
      // crest fin
      p.poly(
        [
          [hx - hr * 0.6, hy - hr * 1.1],
          [hx + hr * 0.1, hy - hr * 1.55],
          [hx + hr * 0.5, hy - hr * 1.05],
        ],
        trim
      );
      // white horsehair plume trailing back
      const sway = Math.sin(phase * 1.3) * 2;
      p.poly(
        [
          [hx + hr * 0.3, hy - hr * 1.35],
          [hx - hr * 0.4, hy - hr * 1.5],
          [hx - hr * 2.4 - sway, hy - hr * 0.7],
          [hx - hr * 1.4 - sway, hy - hr * 0.35],
          [hx - hr * 0.2, hy - hr * 0.95],
        ],
        base(0xf2f6ff)
      );
    } else if (chars.helmet === 'helm') {
      p.ellipse(hx, hy - hr * 0.55, hr * 1.05, hr * 0.85, hc);
      p.ellipse(hx - hr * 0.2, hy - hr * 0.75, hr * 0.6, hr * 0.4, hcl);
      p.rect(hx - hr * 1.05, hy - hr * 0.72, hr * 2.1, 2, trim);
      // cheek flaps
      p.poly(
        [
          [hx - hr * 1.0, hy - hr * 0.5],
          [hx - hr * 0.7, hy - hr * 0.5],
          [hx - hr * 0.75, hy + hr * 0.5],
          [hx - hr * 1.05, hy + hr * 0.3],
        ],
        darken(pal.armorDark)
      );
      // spike
      p.rect(hx - 1, hy - hr * 1.75, 2.5, hr * 0.6, trim);
      p.ellipse(hx, hy - hr * 1.8, 2, 2, base(pal.cloth));
    } else if (chars.helmet === 'crown') {
      p.ellipse(hx, hy - hr * 0.6, hr * 1.05, hr * 0.7, hc);
      p.rect(hx - hr * 1.05, hy - hr * 0.7, hr * 2.1, 2, trim);
      p.poly(
        [
          [hx - hr * 1.02, hy - hr * 0.75],
          [hx - hr * 0.72, hy - hr * 1.55],
          [hx - hr * 0.4, hy - hr * 0.8],
        ],
        trim
      );
      p.poly(
        [
          [hx - hr * 0.1, hy - hr * 0.8],
          [hx + hr * 0.35, hy - hr * 1.95],
          [hx + hr * 0.85, hy - hr * 0.78],
        ],
        trim
      );
      p.poly(
        [
          [hx + hr * 0.15, hy - hr * 1.0],
          [hx + hr * 0.35, hy - hr * 1.75],
          [hx + hr * 0.55, hy - hr * 1.0],
        ],
        base(pal.cloth)
      );
      // brow band
      p.rect(hx - hr, hy - hr * 0.45, hr * 2, 2, base(pal.trimDark));
    } else if (chars.helmet === 'mask') {
      // demon war mask
      p.ellipse(hx - hr * 0.05, hy - hr * 0.1, hr * 0.95, hr * 0.72, base(0x8f2f28));
      p.poly(
        [
          [hx - hr * 0.95, hy - hr * 0.35],
          [hx - hr * 0.55, hy - hr * 0.9],
          [hx - hr * 0.3, hy - hr * 0.35],
        ],
        base(0x8f2f28)
      );
      p.rect(hx - hr * 0.85, hy - hr * 0.2, 2, 2, base(0xffe066));
      p.rect(hx - hr * 0.9, hy + hr * 0.15, 4, 1, base(0x1a1420));
      p.ellipse(hx + hr * 0.2, hy - hr * 1.05, hr * 0.5, hr * 0.4, base(pal.hair));
      p.rect(hx - 1, hy - hr * 1.7, 2, hr * 0.35, trim);
    } else if (chars.helmet === 'none') {
      // The face is on the -x side; the mane lives only behind (+x) and above
      // the brow, so the eye and cheek stay readable. Lighter hair + hard rim
      // highlights keep it from collapsing into a black blob.
      const hc0 = base(pal.hair);
      const hcL = bright(base(pal.hair), 0.3);
      const sway2 = Math.sin(phase * 1.2) * 1.5;
      // mass behind the skull
      p.ellipse(hx + hr * 0.72, hy - hr * 0.08, hr * 0.68, hr * 0.82, hc0);
      // crown cap, stopping at the brow line
      p.poly(
        [
          [hx - hr * 0.72, hy - hr * 0.66],
          [hx - hr * 0.45, hy - hr * 1.12],
          [hx + hr * 0.35, hy - hr * 1.15],
          [hx + hr * 1.1, hy - hr * 0.35],
          [hx + hr * 0.9, hy + hr * 0.3],
          [hx + hr * 0.45, hy - hr * 0.5],
          [hx - hr * 0.5, hy - hr * 0.46],
        ],
        hc0
      );
      // three spiky locks flicking back off the crown
      for (let i = 0; i < 3; i++) {
        const y0 = hy - hr * 0.85 + i * hr * 0.5;
        p.poly(
          [
            [hx + hr * 0.6, y0],
            [hx + hr * (1.75 + i * 0.3) + sway2, y0 + hr * 0.45],
            [hx + hr * 0.55, y0 + hr * 0.6],
          ],
          hc0
        );
      }
      // highlight streaks so the mane reads as hair
      for (let i = 0; i < 4; i++) {
        p.stroke(
          hx + hr * (0.05 + i * 0.28), hy - hr * (1.0 - i * 0.2),
          hx + hr * (1.35 + i * 0.22) + sway2 * 0.5, hy - hr * (0.55 - i * 0.28),
          1, i % 2 ? hcL : bright(hc0, 0.16)
        );
      }
      // topknot bound with a hide thong
      p.ellipse(hx + hr * 0.1, hy - hr * 1.15, hr * 0.4, hr * 0.36, hc0);
      p.rect(hx - hr * 0.1, hy - hr * 1.3, hr * 0.45, 2, base(pal.trimDark));
    }
  }

  /* ---------------- front leg (lit side) ---------------- */
  {
    // thigh reads lighter than the shaded back leg, knee gets a plate
    p.taper(frontLeg.a[0], frontLeg.a[1], frontLeg.b[0], frontLeg.b[1], legR * 2.5, legR * 1.95, base(pal.pants));
    p.ellipse(frontLeg.b[0], frontLeg.b[1], legR * 1.05, legR * 0.95, base(pal.pants));
    p.taper(frontLeg.b[0], frontLeg.b[1], frontLeg.c[0], frontLeg.c[1], legR * 1.95, legR * 1.7, base(pal.pants));
    // front-edge rim light along the thigh and shin
    p.stroke(frontLeg.a[0] - legR * 0.7, frontLeg.a[1] + 1, frontLeg.b[0] - legR * 0.6, frontLeg.b[1], 1, bright(base(pal.pants), 0.22));
    p.stroke(frontLeg.b[0] - legR * 0.5, frontLeg.b[1] + 1, frontLeg.c[0] - legR * 0.45, frontLeg.c[1] - 1, 1, bright(base(pal.pants), 0.16));
    // knee cop
    p.ellipse(frontLeg.b[0] - 1, frontLeg.b[1], legR * 0.95, legR * 0.7, base(pal.armorDark));
    p.ellipse(frontLeg.b[0] - 1.5, frontLeg.b[1] - 1, legR * 0.6, legR * 0.4, bright(base(pal.armorDark), 0.25));
    // boot: ankle mass + a forward toe box + sole slab. Facing is -x.
    {
      const bx = frontLeg.c[0];
      const by = frontLeg.c[1];
      const r = legR;
      // ankle / heel mass
      p.ellipse(bx + r * 0.25, by - r * 0.35, r * 1.35, r * 0.95, base(pal.boots));
      // toe box stepping forward
      p.poly(
        [
          [bx - r * 1.9, by + r * 0.15],
          [bx - r * 0.7, by - r * 0.75],
          [bx + r * 1.1, by - r * 0.55],
          [bx + r * 1.35, by + r * 0.5],
          [bx - r * 1.8, by + r * 0.6],
        ],
        base(pal.boots)
      );
      // top-of-foot highlight
      p.stroke(bx - r * 1.5, by - r * 0.05, bx + r * 0.6, by - r * 0.5, 1, bright(base(pal.boots), 0.3));
      // sole
      p.rect(bx - r * 1.85, by + r * 0.42, r * 3.2, 1, bright(base(pal.boots), 0.5));
      p.rect(bx - r * 1.85, by + r * 0.62, r * 3.2, 2, dark(base(pal.boots), 0.6));
      // ankle strap
      p.rect(bx + r * 0.1, by - r * 0.75, r * 0.6, 2, base(pal.trimDark));
    }
  }

  /* ---------------- front arm (lit side) ---------------- */
  {
    p.taper(frontArm.a[0], frontArm.a[1], frontArm.b[0], frontArm.b[1], armR * 2.7, armR * 2.1, base(pal.cloth));
    p.ellipse(frontArm.b[0], frontArm.b[1], armR * 1.1, armR * 1.0, base(pal.cloth));
    // sleeve trim at the elbow
    p.stroke(frontArm.b[0] - armR * 0.9, frontArm.b[1] + armR * 0.2, frontArm.b[0] + armR * 0.9, frontArm.b[1] + armR * 0.1, 1.2, base(pal.trim));
    p.taper(frontArm.b[0], frontArm.b[1], frontArm.c[0], frontArm.c[1], armR * 2.15, armR * 1.8, base(pal.skin));
    // rim light down the top of the forearm
    p.stroke(frontArm.b[0] - armR * 0.5, frontArm.b[1] - armR * 0.6, frontArm.c[0] - armR * 0.4, frontArm.c[1] - armR * 0.5, 1, bright(base(pal.skin), 0.25));
    // bracer plates
    p.taper(frontArm.b[0] + (frontArm.c[0] - frontArm.b[0]) * 0.45, frontArm.b[1] + (frontArm.c[1] - frontArm.b[1]) * 0.45, frontArm.c[0], frontArm.c[1], armR * 2.2, armR * 1.95, base(pal.trimDark));
    // hand: a squared fist with knuckles, not a round mitten
    {
      const hx = frontArm.c[0], hy = frontArm.c[1];
      const ang = Math.atan2(frontArm.c[1] - frontArm.b[1], frontArm.c[0] - frontArm.b[0]);
      const fx = Math.cos(ang), fy = Math.sin(ang);
      const sx = -fy, sy = fx; // across the knuckles
      p.ellipse(hx, hy, armR * 1.15, armR * 1.0, base(pal.skin));
      p.poly(
        [
          [hx + sx * armR * 1.05 + fx * armR * 0.25, hy + sy * armR * 1.05 + fy * armR * 0.25],
          [hx + sx * armR * 1.15 + fx * armR * 1.0, hy + sy * armR * 1.15 + fy * armR * 1.0],
          [hx - sx * armR * 1.05 + fx * armR * 1.0, hy - sy * armR * 1.05 + fy * armR * 1.0],
          [hx - sx * armR * 0.95 + fx * armR * 0.2, hy - sy * armR * 0.95 + fy * armR * 0.2],
        ],
        base(pal.skin)
      );
      // knuckle ridge + shadow under the fist
      p.stroke(hx + sx * armR * 1.0 + fx * armR * 0.95, hy + sy * armR * 1.0 + fy * armR * 0.95, hx - sx * armR * 0.9 + fx * armR * 0.95, hy - sy * armR * 0.9 + fy * armR * 0.95, 1, deep(pal.skinDark));
      p.stroke(hx + sx * armR * 1.0 + fx * armR * 0.45, hy + sy * armR * 1.0 + fy * armR * 0.45, hx - sx * armR * 0.9 + fx * armR * 0.45, hy - sy * armR * 0.9 + fy * armR * 0.45, 1, bright(base(pal.skin), 0.25));
      // thumb wrapped over the front
      p.ellipse(hx + sx * armR * 0.55 + fx * armR * 0.5, hy + sy * armR * 0.55 + fy * armR * 0.5, armR * 0.42, armR * 0.32, base(pal.skin));
    }
  }

  // pauldrons
  const pauldronR = H * 0.05 * chars.pauldron;
  p.ellipse(S[0], S[1] + 1, pauldronR * 1.2, pauldronR, base(pal.armorLight));
  p.poly(
    [
      [S[0] - pauldronR * 1.2, S[1]],
      [S[0] + pauldronR * 1.2, S[1] - 1],
      [S[0] + pauldronR * 1.0, S[1] + pauldronR * 0.8],
      [S[0] - pauldronR * 1.1, S[1] + pauldronR * 0.7],
    ],
    base(pal.armor)
  );
  p.rect(S[0] - pauldronR * 1.1, S[1] + pauldronR * 0.5, pauldronR * 2.2, 1.5, base(pal.trim));

  drawWeapon(p, chars, frontArm.c, pose, opts, base, darken, lite);

  /* ---------------- strike FX ----------------
   * The arcade sprites bake a white swoosh into the attack frames. Bare hands
   * get knuckle streaks instead of a blade trail, which is what makes a punch
   * read as connecting rather than as an arm sticking out.
   */
  if (opts.action === 'attack') {
    const hx = frontArm.c[0];
    const hy = frontArm.c[1];
    const ang = Math.atan2(frontArm.c[1] - frontArm.b[1], frontArm.c[0] - frontArm.b[0]);
    const back = ang + Math.PI;
    if (chars.weapon === 'fist') {
      // two short speed lines trailing behind the fist
      for (let i = 0; i < 2; i++) {
        const spread = (i - 0.5) * 0.5;
        const len = armR * (3.4 - i * 1.1);
        const x0 = hx + Math.cos(back + spread) * armR * 0.9;
        const y0 = hy + Math.sin(back + spread) * armR * 0.9;
        const x1 = hx + Math.cos(back + spread) * len;
        const y1 = hy + Math.sin(back + spread) * len;
        p.taper(x0, y0, x1, y1, 2.2, 0.6, 0xfdfdff, 190);
      }
      // impact star only when the fist is actually thrown forward, so a kick
      // frame does not sprout a sparkle next to the head
      const extended = Math.cos(ang) < -0.5;
      const kx = hx + Math.cos(ang) * armR * 1.2;
      const ky = hy + Math.sin(ang) * armR * 1.2;
      if (extended)
      p.poly(
        [
          [kx, ky - armR * 1.5],
          [kx + armR * 0.62, ky - armR * 0.3],
          [kx + armR * 1.5, ky],
          [kx + armR * 0.62, ky + armR * 0.3],
          [kx, ky + armR * 1.5],
          [kx - armR * 0.62, ky + armR * 0.3],
          [kx - armR * 1.5, ky],
          [kx - armR * 0.62, ky - armR * 0.3],
        ],
        0xffffff,
        205
      );
    }
  }

  // chunky near-black silhouette, like the CPS1 originals
  p.outline(0x0b0810, 255, 2);
  return p;
}

function drawWeapon(
  p: Painter,
  chars: Chars,
  hand: [number, number],
  pose: Pose,
  opts: { groundY: number },
  base: (c: Color) => Color,
  _darken: (c: Color) => Color,
  lite: (c: Color) => Color
): void {
  const pal = chars.palette;
  const H = chars.height;
  const a = pose.wa;
  const len = pose.wl * H;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = -dy;
  const ny = dx;
  const metal = base(dark(pal.weaponMetal, 0.12));
  const metalD = base(dark(pal.weaponMetal, 0.45));
  const wood = base(pal.weaponAccent);
  const trim = base(pal.trim);

  const tip: [number, number] = [hand[0] + dx * len, hand[1] + dy * len];
  const butt: [number, number] = [hand[0] - dx * len * 0.4, hand[1] - dy * len * 0.4];

  /** A tapering blade widening away from the haft, with a shiny back edge. */
  const wedge = (
    from: [number, number],
    to: [number, number],
    w0: number,
    w1: number,
    col: Color,
    shade: Color,
    shine = true
  ) => {
    p.poly(
      [
        [from[0] + nx * w0, from[1] + ny * w0],
        [to[0] + nx * w1, to[1] + ny * w1],
        [to[0] - nx * w1 * 0.45, to[1] - ny * w1 * 0.45],
        [from[0] - nx * w0 * 0.7, from[1] - ny * w0 * 0.7],
      ],
      col
    );
    // dark back edge and a bright specular running the length of the blade
    p.stroke(from[0] - nx * w0 * 0.15, from[1] - ny * w0 * 0.15, to[0] - nx * w1 * 0.15, to[1] - ny * w1 * 0.15, 1.6, shade);
    if (shine) {
      p.stroke(
        from[0] + nx * w0 * 0.7,
        from[1] + ny * w0 * 0.7,
        to[0] + nx * w1 * 0.55,
        to[1] + ny * w1 * 0.55,
        1.2,
        lite(pal.weaponMetal)
      );
      p.stroke(
        from[0] + nx * w0 * 0.25,
        from[1] + ny * w0 * 0.25,
        to[0] + nx * w1 * 0.2,
        to[1] + ny * w1 * 0.2,
        1,
        bright(metal, 0.28)
      );
    }
  };

  const mountWeapon = () => {
    // draw-on-belt / thigh slot so the character is never empty handed
    const bx = -H * 0.06;
    const by = -H * 0.42;
    p.stroke(bx - H * 0.2, by + H * 0.16, bx + H * 0.24, by - H * 0.2, 2, wood);
    p.poly(
      [
        [bx + H * 0.2, by - H * 0.18],
        [bx + H * 0.36, by - H * 0.34],
        [bx + H * 0.26, by - H * 0.12],
      ],
      metalD
    );
  };

  switch (chars.weapon) {
    case 'guandao':
    case 'halberd': {
      const b0: [number, number] = [hand[0] + dx * len * 0.58, hand[1] + dy * len * 0.58];
      // haft: 3px pole with a lit edge so it never reads as a hairline
      p.taper(butt[0], butt[1], b0[0], b0[1], 3.4, 3.0, wood);
      p.stroke(butt[0] - nx * 0.9, butt[1] - ny * 0.9, b0[0] - nx * 0.8, b0[1] - ny * 0.8, 1, bright(wood, 0.3));
      p.stroke(butt[0] + nx * 0.9, butt[1] + ny * 0.9, b0[0] + nx * 0.8, b0[1] + ny * 0.8, 1, dark(wood, 0.45));
      // grip wrap where the hand is + butt cap
      p.stroke(hand[0] - dx * 5, hand[1] - dy * 5, hand[0] + dx * 5, hand[1] + dy * 5, 3.6, base(pal.trimDark));
      p.ellipse(butt[0], butt[1], 2.2, 2.2, trim);
      // dragon-mouth socket
      p.ellipse(b0[0], b0[1], H * 0.035, H * 0.035, trim);
      p.ellipse(b0[0], b0[1], H * 0.018, H * 0.018, base(pal.trimDark));
      // long crescent blade
      wedge(b0, tip, H * 0.045, H * 0.115, metal, metalD);
      // back spine of the crescent
      p.poly(
        [
          [b0[0] + nx * 1.2, b0[1] + ny * 1.2],
          [b0[0] - dx * len * 0.2 + nx * H * 0.15, b0[1] - dy * len * 0.2 + ny * H * 0.15],
          [b0[0] - dx * len * 0.02 + nx * H * 0.09, b0[1] - dy * len * 0.02 + ny * H * 0.09],
        ],
        metalD
      );
      // red tassel under the socket
      p.poly(
        [
          [b0[0], b0[1]],
          [b0[0] - dx * 4 - nx * 4, b0[1] - dy * 4 - ny * 4],
          [b0[0] - dx * 10 - nx * 6, b0[1] - dy * 10 - ny * 6 + 3],
        ],
        base(pal.cloth)
      );
      break;
    }
    case 'spear': {
      const b0: [number, number] = [hand[0] + dx * len * 0.74, hand[1] + dy * len * 0.74];
      p.taper(butt[0], butt[1], b0[0], b0[1], 2.8, 2.4, wood);
      p.stroke(butt[0] - nx * 0.7, butt[1] - ny * 0.7, b0[0] - nx * 0.6, b0[1] - ny * 0.6, 1, bright(wood, 0.28));
      p.stroke(butt[0] + nx * 0.7, butt[1] + ny * 0.7, b0[0] + nx * 0.6, b0[1] + ny * 0.6, 1, dark(wood, 0.45));
      // bindings along the shaft
      for (let k = 1; k <= 2; k++) {
        const t = k / 3;
        const mx = butt[0] + (b0[0] - butt[0]) * t;
        const my = butt[1] + (b0[1] - butt[1]) * t;
        p.stroke(mx - nx * 1.4, my - ny * 1.4, mx + nx * 1.4, my + ny * 1.4, 1.6, base(pal.trimDark));
      }
      p.ellipse(b0[0], b0[1], H * 0.028, H * 0.028, trim);
      wedge(b0, tip, H * 0.035, H * 0.045, metal, metalD);
      // leaf flare
      p.poly(
        [
          [b0[0] - nx * 3, b0[1] - ny * 3],
          [b0[0] + dx * len * 0.12, b0[1] + dy * len * 0.12],
          [b0[0] + nx * 3, b0[1] + ny * 3],
        ],
        metalD
      );
      p.poly(
        [
          [b0[0], b0[1]],
          [b0[0] - dx * 6 - nx * 5, b0[1] - dy * 6 - ny * 5],
          [b0[0] - dx * 12 - nx * 7, b0[1] - dy * 12 - ny * 7 + 3],
        ],
        base(pal.cloth)
      );
      break;
    }
    case 'saber': {
      p.stroke(butt[0], butt[1], hand[0], hand[1], 2.4, wood);
      p.poly(
        [
          [hand[0] + nx * 3.5, hand[1] + ny * 3.5],
          [tip[0] + nx * 4.5, tip[1] + ny * 4.5],
          [tip[0] - dx * 4 + nx * 1, tip[1] - dy * 4 + ny * 1],
          [hand[0] - nx * 1.5, hand[1] - ny * 1.5],
        ],
        metal
      );
      p.line(hand[0] + nx * 3, hand[1] + ny * 3, tip[0] + nx * 4, tip[1] + ny * 4, lite(pal.weaponMetal));
      // guard + wrap
      p.rect(hand[0] - 3, hand[1] - 3, 6, 6, trim);
      p.rect(hand[0] - 1, hand[1] - 1, 2, 2, base(pal.trimDark));
      break;
    }
    case 'sword': {
      p.stroke(butt[0], butt[1], hand[0], hand[1], 2, wood);
      wedge(hand, tip, H * 0.028, H * 0.036, metal, metalD);
      p.stroke(hand[0] - nx * 5, hand[1] - ny * 5, hand[0] + nx * 5, hand[1] + ny * 5, 2, trim);
      break;
    }
    case 'whipsword': {
      p.stroke(butt[0], butt[1], hand[0], hand[1], 2, wood);
      const mid: [number, number] = [hand[0] + dx * len * 0.5, hand[1] + dy * len * 0.5];
      p.stroke(hand[0], hand[1], mid[0], mid[1], 3, metalD);
      p.stroke(mid[0], mid[1], tip[0], tip[1], 2, metal);
      p.ellipse(tip[0], tip[1], 2, 2, lite(pal.weaponMetal));
      break;
    }
    case 'twinblade': {
      wedge([hand[0] - dx * 3, hand[1] - dy * 3], tip, H * 0.03, H * 0.034, metal, metalD);
      const ox2 = hand[0] - 6;
      const oy2 = hand[1] + 5;
      wedge([ox2, oy2], [ox2 + dx * len * 0.82, oy2 + dy * len * 0.82], H * 0.024, H * 0.028, metalD, metalD, false);
      break;
    }
    case 'hammer': {
      const hx = hand[0] + dx * len * 0.66;
      const hy = hand[1] + dy * len * 0.66;
      p.stroke(butt[0], butt[1], hx, hy, 3, wood);
      p.poly(
        [
          [hx - nx * 9, hy - ny * 9],
          [hx + nx * 9, hy + ny * 9],
          [hx + nx * 9 + dx * 11, hy + ny * 9 + dy * 11],
          [hx - nx * 9 + dx * 11, hy - ny * 9 + dy * 11],
        ],
        metalD
      );
      p.poly(
        [
          [hx - nx * 9, hy - ny * 9],
          [hx + nx * 9, hy + ny * 9],
          [hx + nx * 9 + dx * 5, hy + ny * 9 + dy * 5],
          [hx - nx * 9 + dx * 5, hy - ny * 9 + dy * 5],
        ],
        metal
      );
      p.rect(hx - 2, hy - 2, 5, 5, trim);
      break;
    }
    case 'bow': {
      // Recurve bow held vertically in the fist. Bow tips and the string are
      // clamped to the frame: an unclamped string drew long stray white lines.
      const cx = Math.min(p.w - 6, Math.max(6, hand[0]));
      const cy = Math.min(p.h - 4, Math.max(4, hand[1]));
      const bowR = Math.min(H * 0.2, cy - 2, p.h - cy - 2);
      const bend = Math.cos(a) * 3;
      const limbCol = base(0x8a5a2b);
      const limbHi = bright(limbCol, 0.25);
      const limbDk = dark(limbCol, 0.4);
      // upper limb, grip, lower limb
      p.taper(cx - 1, cy - bowR, cx + bend, cy - bowR * 0.3, 2.0, 2.8, limbCol);
      p.taper(cx + bend, cy - bowR * 0.3, cx + bend, cy + bowR * 0.3, 2.8, 2.8, limbDk);
      p.taper(cx + bend, cy + bowR * 0.3, cx - 1, cy + bowR, 2.8, 2.0, limbCol);
      p.stroke(cx - 1.4, cy - bowR, cx + bend - 1, cy - bowR * 0.3, 1, limbHi);
      // gold nocks
      p.stroke(cx - 1, cy - bowR, cx - 1, cy - bowR + 2.5, 2.4, trim);
      p.stroke(cx - 1, cy + bowR - 2.5, cx - 1, cy + bowR, 2.4, trim);
      // leather grip wrap
      p.rect(cx + bend - 2.5, cy - 3.5, 5, 7, base(pal.cloth));
      p.stroke(cx + bend - 2.5, cy - 2, cx + bend + 2.5, cy - 2, 1, dark(base(pal.cloth), 0.35));
      p.stroke(cx + bend - 2.5, cy + 1, cx + bend + 2.5, cy + 1, 1, dark(base(pal.cloth), 0.35));
      // bowstring: one taut line between the nocks, nudged toward the archer
      p.stroke(cx - 1, cy - bowR + 1, cx - 1, cy + bowR - 1, 1, mix(lite(pal.weaponDark), 0xffffff, 0.45));
      break;
    }
    case 'fist':
    default: {
      p.ellipse(hand[0], hand[1], H * 0.036, H * 0.036, trim);
      p.ellipse(hand[0] - 1, hand[1] - 1, H * 0.026, H * 0.026, base(pal.skin));
      mountWeapon();
      break;
    }
  }
  void opts;
}

export { dark, bright, mix, rgb, P };
