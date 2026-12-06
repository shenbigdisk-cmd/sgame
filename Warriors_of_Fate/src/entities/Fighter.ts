import { AttackFrameData, Box3D, FighterState } from '../core/types';
import { FighterRig } from '../graphics/SpriteRegistry';
import { Entity } from './Entity';

let nextAttackId = 1;

export interface ActiveAttack {
  attackId: number;
  data: AttackFrameData;
  hitEntities: Set<string>;
}

export class Fighter extends Entity {
  public hp = 100;
  public maxHp = 100;
  public state: FighterState = 'IDLE';
  public stateFrame = 0;
  public animTime = 0;

  public hitstunTimer = 0;
  public invulnTimer = 0;
  public hitFlashTimer = 0;
  public hasBounced = false;
  public deathTimer = 0;

  public activeAttack: ActiveAttack | null = null;
  public rig: FighterRig;

  public hasWeapon = false;
  public weaponDurability = 0;
  public isMounted = false;

  constructor(prefix: string, rig: FighterRig) {
    super(prefix);
    this.rig = rig;
    this.container.addChild(this.rig);
  }

  public setState(next: FighterState): void {
    if (this.state !== next) {
      this.state = next;
      this.stateFrame = 0;
    }
  }

  public startAttack(data: AttackFrameData): void {
    this.activeAttack = {
      attackId: nextAttackId++,
      data,
      hitEntities: new Set(),
    };
  }

  public clearAttack(): void {
    this.activeAttack = null;
  }

  public isAttackBoxActive(): boolean {
    if (!this.activeAttack) return false;
    const d = this.activeAttack.data;
    return this.stateFrame >= d.startupFrames && this.stateFrame < d.startupFrames + d.activeFrames;
  }

  public getActiveHitbox(): Box3D | null {
    if (!this.activeAttack || !this.isAttackBoxActive()) return null;
    const d = this.activeAttack.data;
    const width = d.hitboxWidth;
    const offsetX = d.hitboxOffsetX;
    const centerX = this.x + this.facing * (offsetX + width * 0.5);
    return {
      x: centerX - width * 0.5,
      y: this.y + (d.hitboxOffsetY ?? 8),
      z: this.z - d.hitboxDepth * 0.5,
      width,
      height: d.hitboxHeight,
      depth: d.hitboxDepth,
    };
  }

  public isInvulnerable(): boolean {
    return (
      this.invulnTimer > 0 ||
      this.state === 'DODGE' ||
      this.state === 'MUSOU' ||
      this.state === 'GETUP' ||
      this.state === 'DEAD' ||
      (this.state === 'KNOCKDOWN' && this.y <= 1)
    );
  }

  public takeHit(
    damage: number,
    knockbackX: number,
    knockbackY: number,
    hitstunFrames: number,
    knockdown: boolean,
    attackerX: number
  ): void {
    if (this.isInvulnerable()) return;

    this.hp = Math.max(0, this.hp - damage);
    this.hitFlashTimer = 6;
    this.clearAttack();

    const dir = this.x >= attackerX ? 1 : -1;
    this.facing = (dir === 1 ? -1 : 1);
    this.vx = dir * knockbackX;
    this.vz = 0;

    if (this.hp <= 0) {
      this.setState('KNOCKDOWN');
      this.vy = Math.max(190, knockbackY);
      this.hasBounced = false;
      return;
    }

    if (knockdown || knockbackY > 0) {
      this.setState('KNOCKDOWN');
      this.vy = Math.max(160, knockbackY);
      this.hasBounced = false;
    } else {
      this.setState('HURT');
      this.hitstunTimer = hitstunFrames;
    }
  }

  public updateCommonTimers(dt: number): void {
    this.animTime += dt;
    this.stateFrame++;

    if (this.invulnTimer > 0) this.invulnTimer--;
    if (this.hitFlashTimer > 0) this.hitFlashTimer--;

    // Blink during invulnerability
    if (this.invulnTimer > 0 && this.state !== 'DEAD') {
      this.container.alpha = Math.floor(this.invulnTimer / 3) % 2 === 0 ? 0.55 : 1;
    } else if (this.state === 'DEAD') {
      this.container.alpha = Math.max(0, 1 - this.deathTimer / 35);
    } else {
      this.container.alpha = 1;
    }
  }

  public updateKnockdownPhysics(): boolean {
    // Returns true while still in knockdown/getup/dead
    if (this.state === 'KNOCKDOWN') {
      if (this.y <= 0 && this.vy <= 0) {
        if (!this.hasBounced) {
          this.hasBounced = true;
          this.vy = 115; // arcade ground bounce
          this.vx *= 0.45;
        } else {
          this.vx *= 0.7;
          if (this.stateFrame > 26) {
            if (this.hp <= 0) {
              this.setState('DEAD');
              this.deathTimer = 0;
            } else {
              this.setState('GETUP');
              this.invulnTimer = 28; // wakeup i-frames
            }
          }
        }
      }
      return true;
    }

    if (this.state === 'GETUP') {
      this.vx *= 0.8;
      if (this.stateFrame >= 16) {
        this.setState('IDLE');
      }
      return true;
    }

    if (this.state === 'DEAD') {
      this.vx *= 0.8;
      this.deathTimer++;
      if (this.deathTimer >= 35) {
        this.dead = true;
      }
      return true;
    }

    return false;
  }

  public renderVisuals(): void {
    this.rig.renderPose(
      this.state,
      this.animTime,
      this.hasWeapon,
      this.isMounted,
      this.hitFlashTimer > 0
    );
    this.syncTransform();
  }
}
