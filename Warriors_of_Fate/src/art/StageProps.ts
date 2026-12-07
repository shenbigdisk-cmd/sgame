import { Painter, P, dark, bright, mix } from './Painter';

export type PickupKind = 'meat' | 'chicken' | 'jar' | 'sword' | 'axe' | 'spear' | 'horse';

/** Breakable scenery: crates, barrels, tents. */
export function drawCrate(damaged = false): Painter {
  const p = new Painter(26, 30);
  const c0 = damaged ? 0x8a5f30 : 0xa87a44;
  p.rect(2, 6, 22, 24, c0);
  p.rect(2, 6, 22, 2, bright(c0, 0.25));
  p.rect(2, 6, 2, 24, bright(c0, 0.32));
  p.rect(22, 6, 2, 24, dark(c0, 0.3));
  p.rect(2, 28, 22, 2, dark(c0, 0.45));
  // planks
  p.rect(3, 12, 20, 1, dark(c0, 0.3));
  p.rect(3, 20, 20, 1, dark(c0, 0.3));
  // iron bands
  p.rect(4, 9, 18, 2, 0x5a5a62);
  p.rect(4, 25, 18, 2, 0x5a5a62);
  // diagonal brace
  p.stroke(5, 28, 21, 8, 2, dark(c0, 0.2));
  if (damaged) {
    p.stroke(6, 14, 14, 20, 1, 0x2a1a10);
    p.stroke(14, 20, 19, 15, 1, 0x2a1a10);
    p.rect(9, 22, 3, 1, 0x2a1a10);
  }
  p.outline();
  return p;
}

export function drawBarrel(): Painter {
  const p = new Painter(24, 28);
  p.rect(4, 4, 16, 22, 0x7a4a22);
  p.ellipse(12, 6, 8, 3, 0x9a6a33);
  p.rect(3, 9, 18, 2, 0x4a4a52);
  p.rect(3, 20, 18, 2, 0x4a4a52);
  p.rect(4, 4, 2, 22, 0x9a6a33);
  p.rect(18, 4, 2, 22, 0x40240f);
  p.outline();
  return p;
}

/** War camp tent with ridge pole, pennant and staked guy-ropes. */
export function drawTent(): Painter {
  const p = new Painter(112, 84);
  // ground mat
  p.ellipse(56, 80, 52, 5, 0x000000, 70);
  // guy ropes
  p.line(6, 76, 40, 14, 0x5a4a30);
  p.line(106, 76, 72, 14, 0x5a4a30);
  p.rect(5, 74, 2, 3, 0x3a2e1c);
  p.rect(105, 74, 2, 3, 0x3a2e1c);
  // canvas body
  p.poly([[8, 78], [56, 10], [104, 78]], 0x3f5a44);
  p.poly([[8, 78], [56, 10], [60, 78]], 0x4e6f52);
  // seams
  for (let i = 1; i < 4; i++) p.line(56 - i * 12, 78 - i * 17 + 4, 56 + i * 12, 78 - i * 17 + 4, 0x354c39);
  // entrance
  p.poly([[44, 78], [56, 46], [68, 78]], 0x1e2a1c);
  p.poly([[48, 78], [56, 54], [64, 78]], 0x101a10);
  // ridge pole + finial
  p.rect(55, 6, 2, 10, 0x6b4a22);
  p.rect(54, 4, 4, 3, 0x8a6a32);
  // pennant + small banner
  p.poly([[58, 8], [86, 15], [58, 24]], 0x8f2f28);
  p.poly([[58, 8], [74, 13], [58, 18]], 0xc23a2e);
  // shield leaning on the tent
  p.ellipse(94, 68, 8, 9, 0x6b4a22);
  p.ellipse(94, 68, 5, 6, 0x8a6238);
  p.rect(93, 64, 2, 8, 0x4a3520);
  p.outline();
  return p;
}

export function drawTree(): Painter {
  const p = new Painter(66, 108);
  p.rect(28, 56, 9, 52, 0x4a3520);
  p.poly([[24, 62], [16, 50], [28, 56]], 0x4a3520);
  p.poly([[37, 60], [50, 44], [38, 54]], 0x4a3520);
  // canopy
  p.ellipse(33, 38, 30, 26, 0x2e4a2c);
  p.ellipse(26, 30, 20, 17, 0x3a5c34);
  p.ellipse(42, 34, 19, 16, 0x355330);
  p.ellipse(33, 24, 16, 12, 0x466b3c);
  for (let i = 0; i < 60; i++) {
    const x = 4 + ((i * 37) % 58);
    const y = 8 + ((i * 53) % 40);
    p.px(x, y, i % 3 === 0 ? 0x527a44 : 0x2a4426);
  }
  p.outline();
  return p;
}

export function drawLantern(): Painter {
  const p = new Painter(14, 26);
  p.rect(6, 0, 2, 5, 0x2a2018);
  p.ellipse(7, 13, 6, 8, 0xc8382f);
  p.ellipse(7, 13, 3, 6, 0xef6a52);
  p.rect(2, 11, 10, 1, 0x8a1f1b);
  p.rect(2, 16, 10, 1, 0x8a1f1b);
  p.rect(6, 20, 2, 4, 0xf2c544);
  p.outline();
  return p;
}

export function drawHaystack(): Painter {
  const p = new Painter(40, 26);
  p.ellipse(20, 18, 19, 10, 0xb08a3a);
  p.ellipse(20, 12, 16, 9, 0xc9a44a);
  for (let i = 0; i < 26; i++) {
    const x = 4 + ((i * 29) % 32);
    const y = 6 + ((i * 17) % 18);
    p.stroke(x, y, x + 4, y + 3, 1, 0x8a6a24);
  }
  p.outline();
  return p;
}

export function drawRock(): Painter {
  const p = new Painter(30, 22);
  p.poly([[2, 20], [6, 8], [16, 2], [27, 9], [28, 20]], 0x6a6a74);
  p.poly([[2, 20], [6, 8], [16, 2], [14, 20]], 0x83838e);
  p.outline();
  return p;
}

/** Pickup art. */
export function drawPickup(kind: PickupKind, t = 0): Painter {
  const p = new Painter(26, 26);
  const bob = Math.round(Math.sin(t * 4));
  switch (kind) {
    case 'meat': {
      const y = 12 + bob;
      p.ellipse(13, y, 10, 6, 0xc03a2a);
      p.ellipse(12, y - 1, 7, 4, 0xe05a44);
      p.rect(19, y - 3, 7, 3, 0xf2ead8);
      p.ellipse(22, y - 4, 3, 2.4, 0xf6f2e4);
      p.rect(20, y + 1, 4, 2, 0xf2ead8);
      break;
    }
    case 'chicken': {
      const y = 14 + bob;
      p.ellipse(12, y, 9, 6, 0xb0682a);
      p.ellipse(11, y - 2, 6, 4, 0xd08a44);
      p.rect(19, y - 4, 5, 2, 0xf2ead8);
      p.rect(20, y + 2, 5, 2, 0xf2ead8);
      break;
    }
    case 'jar': {
      const y = 13 + bob;
      p.ellipse(13, y, 8, 9, 0x3f6b8f);
      p.rect(6, y - 3, 14, 3, 0x2c4f6b);
      p.ellipse(13, y - 8, 5, 2, 0x8aa0b4);
      p.rect(8, y - 1, 3, 6, 0x6a94b4);
      break;
    }
    case 'sword': {
      const y = 13 + bob;
      p.rect(4, y - 2, 18, 3, 0xbfd8ee);
      p.rect(4, y - 2, 18, 1, 0xffffff);
      p.poly([[22, y - 3], [26, y - 0.5], [22, y + 2]], 0xe8f4ff);
      p.rect(2, y - 4, 3, 7, 0xf2c544);
      p.rect(0, y - 1, 3, 3, 0x7a2018);
      // azure aura
      for (let i = 0; i < 8; i++) p.px(4 + i * 3, y - 5 - (i % 3), 0x6ba6e0, 150);
      break;
    }
    case 'axe': {
      const y = 13 + bob;
      p.stroke(4, y + 6, 20, y - 6, 2, 0x7a4a22);
      p.poly([[18, y - 10], [25, y - 6], [18, y + 2]], 0xc9d4e0);
      p.poly([[18, y - 10], [21, y - 8], [18, y - 2]], 0xffffff);
      break;
    }
    case 'spear': {
      const y = 13 + bob;
      p.stroke(2, y + 8, 22, y - 8, 2, 0x7a4a22);
      p.poly([[20, y - 11], [25, y - 7], [20, y - 3]], 0xd0dae6);
      break;
    }
    case 'horse':
    default: {
      const y = 13 + bob;
      p.ellipse(13, y, 9, 7, 0xc9a227);
      p.rect(10, y - 10, 6, 10, 0xe2c25a);
      p.ellipse(13, y + 5, 10, 3, 0x8a6c11);
      break;
    }
  }
  p.outline();
  return p;
}

/** A warhorse waiting to be mounted (full size, 3/4 view facing left). */
export function drawHorseProp(t = 0): Painter {
  const p = new Painter(84, 62);
  const bob = Math.round(Math.sin(t * 2));
  const bodyY = 34 + bob;
  // legs
  p.rect(20, bodyY + 8, 5, 18, 0x4a2f20);
  p.rect(30, bodyY + 10, 5, 16, 0x5a3a26);
  p.rect(52, bodyY + 8, 5, 18, 0x4a2f20);
  p.rect(60, bodyY + 10, 5, 16, 0x5a3a26);
  // body
  p.ellipse(42, bodyY, 26, 13, 0x6b4231);
  p.ellipse(40, bodyY - 4, 24, 9, 0x8a5638);
  // neck + head
  p.poly([[62, bodyY - 6], [70, bodyY - 26], [78, bodyY - 24], [72, bodyY - 2]], 0x7a4c33);
  p.ellipse(75, bodyY - 26, 7, 5, 0x8a5638);
  p.poly([[78, bodyY - 30], [84, bodyY - 24], [81, bodyY - 19], [76, bodyY - 22]], 0x8a5638);
  p.poly([[70, bodyY - 29], [72, bodyY - 35], [74, bodyY - 28]], 0x5a3827);
  p.rect(80, bodyY - 26, 1, 1, 0x120c0c);
  // mane
  p.poly([[60, bodyY - 10], [66, bodyY - 30], [72, bodyY - 29], [66, bodyY - 4]], 0x2a1a14);
  // saddle + caparison
  p.poly([[28, bodyY - 8], [56, bodyY - 9], [59, bodyY + 12], [24, bodyY + 13]], 0x2b3f6b);
  p.rect(27, bodyY + 8, 33, 2, P.gold);
  p.rect(36, bodyY - 13, 14, 5, 0x8a2f28);
  p.rect(36, bodyY - 13, 14, 1, P.gold);
  // tail
  p.poly([[16, bodyY - 6], [4, bodyY + 4], [8, bodyY + 14], [18, bodyY + 2]], 0x2a1a14);
  p.outline();
  return p;
}

/** Throwable / stage weapon (pickup) aura ring. */
export function drawAuraRing(size: number, color: number, phase: number): Painter {
  const p = new Painter(size, size);
  const r = size * 0.4;
  p.ring(size / 2, size / 2, r, r * 0.4, color, 1.6);
  for (let i = 0; i < 6; i++) {
    const a = phase + (i / 6) * Math.PI * 2;
    p.px(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r * 0.4, 0xffffff);
  }
  return p;
}

export { mix };
