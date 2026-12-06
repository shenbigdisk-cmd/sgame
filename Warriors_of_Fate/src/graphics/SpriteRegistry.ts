import { Assets, ColorMatrixFilter, Container, Spritesheet, Sprite, Texture } from 'pixi.js';
import { FighterState, HeroId } from '../core/types';
import { FighterVisualConfig, ProceduralFighterRig } from './ProceduralSprites';

export interface FighterRig extends Container {
  renderPose(
    state: FighterState,
    animTime: number,
    hasWeapon: boolean,
    isMounted: boolean,
    hitFlash: boolean
  ): void;
}

const KNOWN_SHEET_IDS = ['guanyu'];
const PORTRAIT_IDS: HeroId[] = ['guanyu', 'zhangfei', 'zhaoyun', 'huangzhong', 'weiyan'];

export class SpriteRegistry {
  private static sheets = new Map<string, Spritesheet>();
  private static portraits = new Map<HeroId, Texture>();

  public static async preload(): Promise<void> {
    await Promise.all([
      ...KNOWN_SHEET_IDS.map(async (id) => {
        try {
          const sheet = await Assets.load<Spritesheet>(`assets/sprites/${id}.json`);
          if (sheet && sheet.textures) {
            for (const tex of Object.values(sheet.textures)) {
              tex.source.scaleMode = 'nearest';
            }
            this.sheets.set(id, sheet);
          }
        } catch {
          // No external spritesheet for this character; procedural rig will be used.
        }
      }),
      ...PORTRAIT_IDS.map(async (id) => {
        try {
          const tex = await Assets.load<Texture>(`assets/portraits/${id}.png`);
          if (tex) {
            tex.source.scaleMode = 'nearest';
            this.portraits.set(id, tex);
          }
        } catch {
          // Missing portrait fallback
        }
      }),
    ]);
  }

  public static getPortrait(id: HeroId): Texture | undefined {
    return this.portraits.get(id);
  }

  public static getSheet(id: string): Spritesheet | undefined {
    return this.sheets.get(id);
  }

  public static createFighterRig(id: string, fallbackCfg: FighterVisualConfig): FighterRig {
    const sheet = this.sheets.get(id);
    if (sheet) {
      return new SpriteFighterRig(sheet, fallbackCfg);
    }
    return new ProceduralFighterRig(fallbackCfg);
  }
}

export class SpriteFighterRig extends Container implements FighterRig {
  private sheet: Spritesheet;
  private sprite: Sprite;
  private fallbackRig: ProceduralFighterRig;
  private flashFilter: ColorMatrixFilter;

  constructor(sheet: Spritesheet, fallbackCfg: FighterVisualConfig) {
    super();
    this.sheet = sheet;
    this.fallbackRig = new ProceduralFighterRig(fallbackCfg);
    this.fallbackRig.visible = false;

    const firstAnim = sheet.animations['idle'] ?? Object.values(sheet.animations)[0];
    this.sprite = new Sprite(firstAnim ? firstAnim[0] : undefined);
    this.sprite.anchor.set(0.5, 1.0);
    // Scale normalized 80px-tall sprite down to match our ~44px world character height
    this.sprite.scale.set(0.62);

    this.flashFilter = new ColorMatrixFilter();
    this.flashFilter.brightness(4, false);

    this.addChild(this.sprite);
    this.addChild(this.fallbackRig);
  }

  public renderPose(
    state: FighterState,
    animTime: number,
    hasWeapon: boolean,
    isMounted: boolean,
    hitFlash: boolean
  ): void {
    // Use procedural rig when mounted until dedicated mounted sprites are provided
    if (isMounted) {
      this.sprite.visible = false;
      this.fallbackRig.visible = true;
      this.fallbackRig.renderPose(state, animTime, hasWeapon, isMounted, hitFlash);
      return;
    }

    this.sprite.visible = true;
    this.fallbackRig.visible = false;

    const animKey = this.mapStateToAnim(state);
    const frames = this.sheet.animations[animKey] ?? this.sheet.animations['idle'];
    if (frames && frames.length > 0) {
      const fps = state === 'DASH' ? 14 : state === 'WALK' ? 8 : 6;
      const idx = Math.floor(animTime * fps) % frames.length;
      this.sprite.texture = frames[idx];
    }

    if (state === 'DODGE') {
      this.sprite.rotation = animTime * 18;
      this.sprite.y = -18;
    } else {
      this.sprite.rotation = 0;
      this.sprite.y = 0;
    }

    this.sprite.filters = hitFlash ? [this.flashFilter] : [];
  }

  private mapStateToAnim(state: FighterState): string {
    switch (state) {
      case 'WALK':
      case 'DASH':
        return 'walk';
      case 'JUMP':
      case 'JUMP_ATTACK':
        return 'jump';
      case 'ATTACK_1':
      case 'GRAB_PUMMEL':
        return 'attack_1';
      case 'ATTACK_2':
      case 'ATTACK_3':
      case 'ATTACK_FINISHER':
      case 'DASH_ATTACK':
      case 'SPECIAL':
      case 'MUSOU':
        return 'attack_2';
      case 'HURT':
      case 'GRAB_HOLD':
        return 'hurt';
      case 'KNOCKDOWN':
      case 'DEAD':
        return 'knockdown';
      default:
        return 'idle';
    }
  }
}
