import { Container, Graphics } from 'pixi.js';
import { EnemyArchetype, FighterState, HeroConfig, HERO_CONFIGS, HeroId } from '../core/types';

export interface FighterVisualConfig {
  bodyColor: number;
  trimColor: number;
  skinColor: number;
  helmetColor: number;
  scale: number;
  hasBeard?: boolean;
  hasCape?: boolean;
  isHeavy?: boolean;
  isArcher?: boolean;
  isBoss?: boolean;
  heroId?: HeroId;
}

export function getHeroVisualConfig(heroId: HeroId): FighterVisualConfig {
  const cfg: HeroConfig = HERO_CONFIGS[heroId];
  return {
    bodyColor: cfg.colorPrimary,
    trimColor: cfg.colorSecondary,
    skinColor: heroId === 'guanyu' ? 0xd96b52 : heroId === 'zhangfei' ? 0xc98a63 : 0xf2c9a5,
    helmetColor: cfg.colorAccent,
    scale: heroId === 'zhangfei' ? 1.12 : 1.0,
    hasBeard: heroId === 'guanyu' || heroId === 'zhangfei' || heroId === 'huangzhong',
    hasCape: heroId === 'guanyu' || heroId === 'zhaoyun' || heroId === 'weiyan',
    isHeavy: heroId === 'zhangfei',
    isArcher: heroId === 'huangzhong',
    heroId,
  };
}

export function getEnemyVisualConfig(archetype: EnemyArchetype): FighterVisualConfig {
  switch (archetype) {
    case 'grunt':
      return {
        bodyColor: 0x3b5998,
        trimColor: 0x95a5a6,
        skinColor: 0xe5b899,
        helmetColor: 0x5d6d7e,
        scale: 0.95,
      };
    case 'archer':
      return {
        bodyColor: 0x2c7873,
        trimColor: 0xd4ac0d,
        skinColor: 0xe5b899,
        helmetColor: 0x1b4f72,
        scale: 0.92,
        isArcher: true,
      };
    case 'heavy':
      return {
        bodyColor: 0x4a3b5c,
        trimColor: 0xb7950b,
        skinColor: 0xd5a484,
        helmetColor: 0x2c2c34,
        scale: 1.22,
        isHeavy: true,
      };
    case 'boss':
      return {
        bodyColor: 0x1f3a60,
        trimColor: 0xf1c40f,
        skinColor: 0xe5b899,
        helmetColor: 0x922b21,
        scale: 1.32,
        hasBeard: true,
        hasCape: true,
        isHeavy: true,
        isBoss: true,
      };
  }
}

/**
 * Procedural retro-arcade character rig using PixiJS Graphics.
 * Designed so it can be replaced with Spritesheet animations later without changing gameplay logic.
 */
export class ProceduralFighterRig extends Container {
  private bodyGfx = new Graphics();
  private weaponGfx = new Graphics();
  private cfg: FighterVisualConfig;

  constructor(cfg: FighterVisualConfig) {
    super();
    this.cfg = cfg;
    this.addChild(this.bodyGfx);
    this.addChild(this.weaponGfx);
    this.scale.set(cfg.scale);
  }

  public renderPose(
    state: FighterState,
    animTime: number,
    hasWeapon: boolean,
    isMounted: boolean,
    hitFlash: boolean
  ): void {
    const g = this.bodyGfx;
    const wg = this.weaponGfx;
    g.clear();
    wg.clear();

    const flash = hitFlash;
    const bodyCol = flash ? 0xffffff : this.cfg.bodyColor;
    const trimCol = flash ? 0xffffff : this.cfg.trimColor;
    const skinCol = flash ? 0xffffff : this.cfg.skinColor;
    const helmCol = flash ? 0xffffff : this.cfg.helmetColor;

    // Animation phase
    const walkSwing = state === 'WALK' || state === 'DASH' ? Math.sin(animTime * (state === 'DASH' ? 22 : 13)) : 0;
    const breath = state === 'IDLE' || state === 'MOUNTED_IDLE' ? Math.sin(animTime * 4) * 1.2 : 0;

    let torsoY = -28 + breath;
    let torsoTilt = 0;

    if (state === 'DASH' || state === 'DASH_ATTACK') torsoTilt = 0.2;
    if (state === 'HURT') torsoTilt = -0.25;
    if (state === 'KNOCKDOWN') {
      this.rotation = -Math.PI * 0.48;
      torsoY = -10;
    } else if (state === 'DODGE') {
      this.rotation = animTime * 18;
      torsoY = -20;
    } else {
      this.rotation = torsoTilt;
    }

    // If mounted, draw the horse beneath the rider!
    if (isMounted) {
      this.drawHorseUnderlay(g, animTime, state === 'MOUNTED_MOVE' || state === 'MOUNTED_CHARGE', flash);
      torsoY -= 16;
    }

    // Cape
    if (this.cfg.hasCape && state !== 'KNOCKDOWN') {
      g.poly([-8, torsoY + 2, -16 - Math.abs(walkSwing) * 4, torsoY + 22, -4, torsoY + 20]);
      g.fill(flash ? 0xffffff : 0x922b21);
    }

    // Legs (skip if mounted)
    if (!isMounted) {
      const legOffset = walkSwing * 7;
      g.rect(-6 + legOffset, -14, 5, 14);
      g.fill(flash ? 0xffffff : 0x22222a);
      g.rect(2 - legOffset, -14, 5, 14);
      g.fill(flash ? 0xffffff : 0x181820);
      // Boots
      g.rect(-6 + legOffset, -4, 6, 4);
      g.fill(trimCol);
      g.rect(2 - legOffset, -4, 6, 4);
      g.fill(trimCol);
    } else {
      // Riding leg
      g.rect(-2, torsoY + 14, 6, 12);
      g.fill(flash ? 0xffffff : 0x22222a);
    }

    // Torso / Armor
    const torsoW = this.cfg.isHeavy ? 18 : 14;
    g.roundRect(-torsoW / 2, torsoY, torsoW, 18, 2);
    g.fill(bodyCol);
    g.rect(-torsoW / 2, torsoY + 12, torsoW, 3);
    g.fill(trimCol);
    // Shoulder pauldrons
    g.rect(-torsoW / 2 - 2, torsoY, 5, 6);
    g.fill(trimCol);
    g.rect(torsoW / 2 - 3, torsoY, 5, 6);
    g.fill(trimCol);

    // Head
    g.roundRect(-5, torsoY - 11, 10, 10, 2);
    g.fill(skinCol);

    // Helmet / Hair
    g.roundRect(-6, torsoY - 14, 12, 5, 2);
    g.fill(helmCol);
    if (this.cfg.isBoss) {
      // Twin gold plumes
      g.poly([-2, torsoY - 14, -10, torsoY - 24, -4, torsoY - 14]);
      g.fill(0xf1c40f);
      g.poly([2, torsoY - 14, 10, torsoY - 24, 4, torsoY - 14]);
      g.fill(0xf1c40f);
    } else if (this.cfg.heroId === 'zhaoyun') {
      // Plume
      g.poly([-1, torsoY - 14, -9, torsoY - 21, 1, torsoY - 14]);
      g.fill(0xebf5fb);
    }

    // Beard
    if (this.cfg.hasBeard) {
      g.poly([-3, torsoY - 3, 3, torsoY - 3, 1, torsoY + 6, -2, torsoY + 5]);
      g.fill(flash ? 0xffffff : this.cfg.heroId === 'huangzhong' ? 0xe5e7e9 : 0x111116);
    }

    // Eyes
    g.rect(2, torsoY - 8, 2, 2);
    g.fill(flash ? 0xffffff : 0x111111);

    // Arms & Attack Pose
    const isAttacking =
      state === 'ATTACK_1' ||
      state === 'ATTACK_2' ||
      state === 'ATTACK_3' ||
      state === 'ATTACK_FINISHER' ||
      state === 'DASH_ATTACK' ||
      state === 'JUMP_ATTACK' ||
      state === 'SPECIAL' ||
      state === 'MUSOU' ||
      state === 'MOUNTED_ATTACK' ||
      state === 'MOUNTED_CHARGE' ||
      state === 'GRAB_PUMMEL';

    const armX = isAttacking ? 8 : 4;
    const armY = state === 'ATTACK_3' || state === 'SPECIAL' ? torsoY + 1 : torsoY + 5;

    g.rect(armX - 2, armY, 8, 4);
    g.fill(skinCol);

    // Weapon rendering
    if (this.cfg.isArcher) {
      wg.arc(8, torsoY + 7, 10, -Math.PI * 0.45, Math.PI * 0.45);
      wg.stroke({ width: 2, color: flash ? 0xffffff : 0xd4ac0d });
    } else if (hasWeapon || isMounted || this.cfg.heroId === 'zhaoyun' || this.cfg.isBoss || isAttacking) {
      const bladeLen = hasWeapon ? 30 : isMounted ? 28 : this.cfg.isBoss ? 28 : 20;
      const bladeCol = hasWeapon ? 0x5dade2 : 0xd5d8dc;
      if (isAttacking || isMounted) {
        // Extended slash/thrust weapon
        wg.rect(armX + 4, armY - 1, bladeLen, 3);
        wg.fill(flash ? 0xffffff : bladeCol);
        wg.rect(armX + 2, armY - 3, 3, 7);
        wg.fill(trimCol);
      } else {
        // Held diagonally at rest
        wg.poly([
          armX + 3,
          armY + 2,
          armX + 3 + bladeLen * 0.65,
          armY - bladeLen * 0.55,
          armX + 5 + bladeLen * 0.65,
          armY - bladeLen * 0.52,
          armX + 5,
          armY + 4,
        ]);
        wg.fill(flash ? 0xffffff : bladeCol);
      }
    }
  }

  private drawHorseUnderlay(g: Graphics, animTime: number, moving: boolean, flash: boolean): void {
    const gallop = moving ? Math.sin(animTime * 20) * 6 : 0;
    const horseBody = flash ? 0xffffff : 0x8b3a2b;
    const mane = flash ? 0xffffff : 0x2c1a14;
    const saddle = flash ? 0xffffff : 0xd4af37;

    // Legs
    g.rect(-14 + gallop, -16, 4, 16);
    g.fill(horseBody);
    g.rect(10 - gallop, -16, 4, 16);
    g.fill(horseBody);
    g.rect(-8 - gallop * 0.7, -15, 4, 15);
    g.fill(0x5c241a);
    g.rect(6 + gallop * 0.7, -15, 4, 15);
    g.fill(0x5c241a);

    // Body
    g.roundRect(-18, -28, 36, 14, 5);
    g.fill(horseBody);
    // Saddle
    g.rect(-7, -30, 14, 5);
    g.fill(saddle);
    // Neck & Head
    g.poly([12, -26, 20, -40, 26, -38, 18, -20]);
    g.fill(horseBody);
    g.rect(20, -40, 9, 6);
    g.fill(horseBody);
    // Mane & Tail
    g.rect(11, -38, 4, 12);
    g.fill(mane);
    g.poly([-18, -26, -26 - Math.abs(gallop) * 0.4, -18, -18, -20]);
    g.fill(mane);
  }
}

export function drawHorseSprite(g: Graphics, animTime: number): void {
  g.clear();
  const bob = Math.sin(animTime * 3) * 1;
  g.rect(-14, -16, 4, 16);
  g.fill(0x8b3a2b);
  g.rect(10, -16, 4, 16);
  g.fill(0x8b3a2b);
  g.roundRect(-18, -28 + bob, 36, 14, 5);
  g.fill(0x8b3a2b);
  g.rect(-7, -30 + bob, 14, 5);
  g.fill(0xd4af37);
  g.poly([12, -26 + bob, 20, -40 + bob, 26, -38 + bob, 18, -20 + bob]);
  g.fill(0x8b3a2b);
  g.rect(20, -40 + bob, 9, 6);
  g.fill(0x8b3a2b);
  g.rect(11, -38 + bob, 4, 12);
  g.fill(0x2c1a14);
}

export function drawCrateSprite(g: Graphics, damaged: boolean): void {
  g.clear();
  g.roundRect(-14, -26, 28, 26, 2);
  g.fill(damaged ? 0x7e5109 : 0xa06b2b);
  g.stroke({ width: 2, color: 0x4a2c0f });
  // Cross planks
  g.moveTo(-12, -24);
  g.lineTo(12, -2);
  g.moveTo(12, -24);
  g.lineTo(-12, -2);
  g.stroke({ width: 2, color: 0x5c3714 });
}

export function drawPickupSprite(g: Graphics, kind: 'bun' | 'chicken' | 'sword', time: number): void {
  g.clear();
  const bob = Math.sin(time * 5) * 2;
  if (kind === 'bun') {
    g.circle(0, -8 + bob, 8);
    g.fill(0xfdfefe);
    g.stroke({ width: 1.5, color: 0xd5dbdb });
    g.circle(0, -10 + bob, 2);
    g.fill(0xe5e7e9);
  } else if (kind === 'chicken') {
    g.ellipse(0, -8 + bob, 10, 6);
    g.fill(0xd35400);
    g.rect(7, -10 + bob, 6, 3);
    g.fill(0xfdfefe);
  } else {
    // Qinggang Sword glowing aura
    g.circle(0, -12 + bob, 12);
    g.fill({ color: 0x5dade2, alpha: 0.25 });
    g.rect(-14, -14 + bob, 24, 4);
    g.fill(0x85c1e9);
    g.rect(-16, -16 + bob, 4, 8);
    g.fill(0xf1c40f);
  }
}
