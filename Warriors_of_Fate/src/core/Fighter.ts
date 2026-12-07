import { Container, Sprite } from 'pixi.js';
import { FighterSprite, RiderSprite, SpriteBank, painterSprite } from '../art/SpriteBank';
import { SpriteAccess } from './SpriteAccess';
import { AttackData, Box3D, FighterState, Facing, GRAVITY, Z_MAX, Z_MIN } from './types';
import { Audio } from './Audio';

let attackCounter = 1;

export interface ActiveAttack {
  id: number;
  data: AttackData;
  hit: Set<string>;
}

export type SpriteKey = string;

/**
 * Shared 2.5D fighter body. x = along the stage, z = lane depth, y = height.
 * Height is expressed in world units where 1 unit = 1 pixel of elevation.
 */
export class Fighter {
  public id: string;
  public kind: 'player' | 'enemy';
  public spriteKey: string;

  public x = 0;
  public z = 170;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public facing: Facing = 1;

  public hp = 100;
  public maxHp = 100;
  public state: FighterState = 'IDLE';
  public stateTimer = 0;

  public activeAttack: ActiveAttack | null = null;
  public hitstun = 0;
  public invuln = 0;
  public flash = 0;
  public deadFlag = false;
  public dying = false;
  public bounceDone = false;

  public hurtW = 20;
  public hurtD = 16;
  public hurtH = 52;

  public onGround = true;
  public grabbedBy: string | null = null;
  public grabbedTarget: string | null = null;

  public view: Container;
  public sprite: FighterSprite | null = null;
  public shadow: Sprite;
  public riderView: RiderSprite | null = null;
  public mountSprite: Sprite | null = null;

  public isMounted = false;
  public weaponPickup: 'sword' | 'axe' | 'spear' | null = null;

  constructor(id: string, kind: 'player' | 'enemy', spriteKey: string) {
    this.id = id;
    this.kind = kind;
    this.spriteKey = spriteKey;
    this.view = new Container();
    this.shadow = painterSprite(SpriteAccess.shadow(24), 0.5, 0.5);
    this.shadow.alpha = 0.45;
  }

  /** Builds the on-foot sheet, and the mounted (horse + rider) sheet when one exists. */
  public attachSprite(): void {
    this.sprite = new FighterSprite(this.spriteKey);
    this.sprite.container.visible = false;
    this.view.addChild(this.sprite.container);
    if (SpriteBank.rider(this.spriteKey)) {
      this.riderView = new RiderSprite(this.spriteKey);
      this.riderView.container.visible = false;
      this.view.addChild(this.riderView.container);
    }
  }

  /** Free the horse back to the world when the rider is knocked off. */
  public dismount(): void {
    if (!this.isMounted) return;
    this.isMounted = false;
    this.hurtH = 54;
    if (this.riderView) this.riderView.container.visible = false;
    if (this.sprite) this.sprite.container.visible = true;
    this.setState('DOWN');
    this.vy = 130;
    this.bounceDone = false;
  }

  public get mounted(): boolean {
    return this.isMounted;
  }

  public setState(s: FighterState): void {
    if (this.state !== s) {
      this.state = s;
      this.stateTimer = 0;
    }
  }

  public startAttack(data: AttackData): void {
    this.activeAttack = { id: attackCounter++, data, hit: new Set() };
  }

  public attackHitbox(): Box3D | null {
    const a = this.activeAttack;
    if (!a) return null;
    const d = a.data;
    if (this.stateTimer < d.startup || this.stateTimer >= d.startup + d.active) return null;
    const w = d.reach;
    const cx = this.x + this.facing * (w * 0.5 + 8);
    return {
      x: cx - w * 0.5,
      y: this.y,
      z: this.z - d.depth * 0.5,
      width: w,
      height: d.height,
      depth: d.depth,
    };
  }

  public hurtbox(): Box3D {
    return {
      x: this.x - this.hurtW * 0.5,
      y: this.y,
      z: this.z - this.hurtD * 0.5,
      width: this.hurtW,
      height: this.hurtH,
      depth: this.hurtD,
    };
  }

  public invulnerable(): boolean {
    return (
      this.invuln > 0 ||
      this.state === 'DOWN' ||
      this.state === 'GETUP' ||
      this.state === 'DEAD' ||
      this.dying ||
      this.state === 'MUSOU'
    );
  }

  public attackActive(): boolean {
    const a = this.activeAttack;
    if (!a) return false;
    const d = a.data;
    return this.stateTimer >= d.startup && this.stateTimer < d.startup + d.active;
  }

  public attackFinished(): boolean {
    const a = this.activeAttack;
    if (!a) return true;
    const d = a.data;
    return this.stateTimer >= d.startup + d.active + d.recovery;
  }

  public applyGravity(dt: number): void {
    if (this.y > 0 || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        if (this.vy < 0) this.vy = 0;
        if (this.state === 'JUMP' || this.state === 'JUMP_ATTACK') {
          this.setState('IDLE');
        }
      }
    }
  }

  public clampLane(): void {
    if (this.z < Z_MIN) this.z = Z_MIN;
    if (this.z > Z_MAX) this.z = Z_MAX;
  }

  public hurt(dmg: number, kbx: number, kby: number, stun: number, knockdown: boolean, fromX: number): boolean {
    if (this.invulnerable()) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 5;
    this.activeAttack = null;
    const hook = (this as unknown as { onKnockedOut?: () => void }).onKnockedOut;
    if (hook) hook.call(this);
    const dir: Facing = this.x >= fromX ? 1 : -1;
    this.facing = dir === 1 ? -1 : 1;
    this.vx = dir * kbx;
    if (this.hp <= 0) {
      this.setState('DOWN');
      this.dying = true;
      this.vy = Math.max(150, kby);
      this.bounceDone = false;
      this.hitstun = 0;
      return true;
    }
    if (knockdown || kby > 0) {
      this.setState('DOWN');
      this.vy = Math.max(140, kby);
      this.bounceDone = false;
    } else {
      this.setState('HURT');
      this.hitstun = stun;
    }
    return true;
  }

  public addFlash(): void {
    this.flash = Math.max(this.flash, 2);
  }

  /** Animation name for the current state; subclasses override. */
  public animFor(): string {
    return 'idle';
  }

  /** Visual sync: screen position is (x, z - y). */
  public syncVisual(dt = 1 / 60): void {
    this.view.x = Math.round(this.x);
    this.view.y = Math.round(this.z - this.y);
    this.shadow.x = Math.round(this.x);
    this.shadow.y = Math.round(this.z);
    const k = Math.max(0.45, 1 - this.y / 110);
    this.shadow.scale.set(k);
    if (this.sprite) {
      this.sprite.setAnim(this.animFor());
      this.sprite.update(dt, this.facing);
      this.sprite.setFlash(this.flash > 0);
      this.sprite.container.visible = !this.isMounted;
    }
    if (this.riderView) {
      this.riderView.container.visible = this.isMounted;
      this.riderView.update(this.stateTimer / 60, this.facing, this.state);
      this.riderView.setFlash(this.flash > 0);
    }
    if (this.mountSprite) this.mountSprite.visible = false;
  }

  public playSfx(audio: Audio, kind: 'swing' | 'hit' | 'heavy'): void {
    if (kind === 'swing') audio.play('swing');
    else if (kind === 'hit') audio.play('hit');
    else audio.play('hitHeavy');
  }
}

