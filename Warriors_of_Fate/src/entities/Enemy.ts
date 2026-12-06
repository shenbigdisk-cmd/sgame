import { Graphics } from 'pixi.js';
import { AudioManager } from '../core/AudioManager';
import { EnemyArchetype, Z_MAX, Z_MIN } from '../core/types';
import { getEnemyVisualConfig } from '../graphics/ProceduralSprites';
import { SpriteRegistry } from '../graphics/SpriteRegistry';
import { Fighter } from './Fighter';

export interface EnemySpawnOptions {
  archetype: EnemyArchetype;
  x: number;
  z: number;
  name?: string;
}

export class Enemy extends Fighter {
  public readonly archetype: EnemyArchetype;
  public readonly displayName: string;
  public hasAttackToken = false;
  public isGrabbed = false;
  public isThrownProjectile = false;

  private moveSpeed: number;
  private attackCooldown = 0;
  private preferredSide: 1 | -1;
  private strafeOffsetZ: number;
  private telegraphTimer = 0;
  private telegraphGfx = new Graphics();

  public onFireArrow?: (x: number, y: number, z: number, facing: 1 | -1) => void;

  constructor(opts: EnemySpawnOptions) {
    const rig = SpriteRegistry.createFighterRig(opts.archetype, getEnemyVisualConfig(opts.archetype));
    super(`enemy_${opts.archetype}`, rig);
    this.archetype = opts.archetype;
    this.x = opts.x;
    this.z = opts.z;
    this.preferredSide = Math.random() < 0.5 ? 1 : -1;
    this.strafeOffsetZ = (Math.random() - 0.5) * 44;

    switch (opts.archetype) {
      case 'grunt':
        this.maxHp = 55;
        this.moveSpeed = 78;
        this.displayName = opts.name ?? 'Wei Footman';
        break;
      case 'archer':
        this.maxHp = 42;
        this.moveSpeed = 72;
        this.displayName = opts.name ?? 'Wei Archer';
        break;
      case 'heavy':
        this.maxHp = 110;
        this.moveSpeed = 58;
        this.hurtboxWidth = 30;
        this.hurtboxHeight = 50;
        this.displayName = opts.name ?? 'Wei Vanguard';
        break;
      case 'boss':
        this.maxHp = 340;
        this.moveSpeed = 92;
        this.hurtboxWidth = 32;
        this.hurtboxHeight = 54;
        this.displayName = opts.name ?? 'General Li Dian (李典)';
        break;
    }
    this.hp = this.maxHp;
    this.telegraphGfx.rect(-1.5, -52, 3, 7);
    this.telegraphGfx.rect(-1.5, -43, 3, 3);
    this.telegraphGfx.fill(0xff595e);
    this.telegraphGfx.visible = false;
    this.container.addChild(this.telegraphGfx);
  }

  public updateEnemy(
    dt: number,
    playerX: number,
    playerZ: number,
    camMinX: number,
    camMaxX: number,
    audio: AudioManager
  ): void {
    this.updateCommonTimers(dt);
    if (this.attackCooldown > 0) this.attackCooldown--;
    this.telegraphGfx.visible = this.telegraphTimer > 0 && this.state === 'IDLE';

    if (this.isGrabbed) {
      this.vx = 0;
      this.vz = 0;
      this.vy = 0;
      this.setState('HURT');
      this.renderVisuals();
      return;
    }

    if (this.updateKnockdownPhysics()) {
      this.applyPhysics(dt);
      if (this.y <= 0) {
        this.isThrownProjectile = false;
      }
      this.renderVisuals();
      return;
    }

    if (this.state === 'HURT') {
      this.vx *= 0.84;
      this.hitstunTimer--;
      if (this.hitstunTimer <= 0) {
        this.setState('IDLE');
      }
      this.applyPhysics(dt);
      this.renderVisuals();
      return;
    }

    // Active attack execution
    if (this.state === 'ATTACK_1' || this.state === 'SPECIAL') {
      const d = this.activeAttack?.data;
      const total = d ? d.startupFrames + d.activeFrames + d.recoveryFrames : 22;

      if (this.archetype === 'boss' && this.state === 'SPECIAL' && this.stateFrame < 16) {
        this.vx = this.facing * 200;
      } else {
        this.vx *= 0.78;
      }
      this.vz = 0;

      if (this.archetype === 'archer' && this.stateFrame === 10) {
        this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing);
        audio.playSwing();
      }

      if (this.stateFrame >= total) {
        this.clearAttack();
        this.attackCooldown = this.archetype === 'boss' ? 38 : 65;
        this.setState('IDLE');
      }
      this.applyPhysics(dt);
      this.renderVisuals();
      return;
    }

    // AI Movement & Attacking
    const dx = playerX - this.x;
    const dz = playerZ - this.z;
    this.facing = dx >= 0 ? 1 : -1;

    // Ensure enemies enter visible screen before attacking
    const insideView = this.x > camMinX + 24 && this.x < camMaxX - 24;

    if (!insideView) {
      const targetX = Math.max(camMinX + 48, Math.min(camMaxX - 48, playerX));
      const dir = targetX >= this.x ? 1 : -1;
      this.vx = dir * this.moveSpeed;
      this.vz = Math.sign(dz) * this.moveSpeed * 0.4;
      this.setState('WALK');
      this.applyPhysics(dt);
      this.renderVisuals();
      return;
    }

    if (this.archetype === 'archer') {
      const idealDist = 185;
      const dist = Math.abs(dx);
      if (this.hasAttackToken && this.attackCooldown <= 0 && Math.abs(dz) < 22 && dist > 90 && dist < 290) {
        this.vx = 0;
        this.vz = 0;
        this.setState('ATTACK_1');
        // Dummy melee frame data for timing; projectile spawns at frame 10
        this.startAttack({
          damage: 0,
          knockbackX: 0,
          knockbackY: 0,
          hitstunFrames: 0,
          hitstopFrames: 0,
          knockdown: false,
          startupFrames: 26,
          activeFrames: 0,
          recoveryFrames: 12,
          hitboxOffsetX: 0,
          hitboxWidth: 0,
          hitboxHeight: 0,
          hitboxDepth: 0,
        });
      } else {
        const targetX = playerX - this.facing * idealDist;
        const moveDir = Math.abs(targetX - this.x) > 14 ? Math.sign(targetX - this.x) : 0;
        this.vx = moveDir * this.moveSpeed;
        this.vz = Math.abs(dz) > 10 ? Math.sign(dz) * this.moveSpeed * 0.55 : 0;
        this.setState(this.vx !== 0 || this.vz !== 0 ? 'WALK' : 'IDLE');
      }
      this.applyPhysics(dt);
      this.renderVisuals();
      return;
    }

    // Melee / Boss AI
    const engageRange = this.archetype === 'heavy' || this.archetype === 'boss' ? 44 : 36;
    if (this.hasAttackToken) {
      const targetX = playerX - this.facing * (engageRange - 6);
      const diffX = targetX - this.x;
      const diffZ = playerZ - this.z;

      if (Math.abs(diffX) <= 16 && Math.abs(diffZ) <= 14 && this.attackCooldown <= 0) {
        this.vx = 0;
        this.vz = 0;
        if (this.telegraphTimer < 10) {
          this.telegraphTimer++;
          this.setState('IDLE');
        } else {
          this.telegraphTimer = 0;
          if (this.archetype === 'boss' && Math.random() < 0.38) {
            this.setState('SPECIAL');
            this.startAttack({
              damage: 22,
              knockbackX: 190,
              knockbackY: 165,
              hitstunFrames: 18,
              hitstopFrames: 4,
              knockdown: true,
              startupFrames: 10,
              activeFrames: 12,
              recoveryFrames: 16,
              hitboxOffsetX: 6,
              hitboxWidth: 46,
              hitboxHeight: 46,
              hitboxDepth: 28,
              isHeavy: true,
            });
          } else {
            this.setState('ATTACK_1');
            const dmg = this.archetype === 'boss' ? 16 : this.archetype === 'heavy' ? 14 : 9;
            const kb = this.archetype === 'boss' || this.archetype === 'heavy' ? 140 : 45;
            this.startAttack({
              damage: dmg,
              knockbackX: kb,
              knockbackY: this.archetype === 'boss' ? 120 : 0,
              hitstunFrames: 14,
              hitstopFrames: 2,
              knockdown: this.archetype === 'boss',
              startupFrames: 10,
              activeFrames: 5,
              recoveryFrames: 14,
              hitboxOffsetX: 6,
              hitboxWidth: engageRange,
              hitboxHeight: 40,
              hitboxDepth: 24,
            });
          }
          audio.playSwing();
        }
      } else {
        this.telegraphTimer = 0;
        this.vx = Math.abs(diffX) > 8 ? Math.sign(diffX) * this.moveSpeed : 0;
        this.vz = Math.abs(diffZ) > 6 ? Math.sign(diffZ) * this.moveSpeed * 0.65 : 0;
        this.setState('WALK');
      }
    } else {
      // Flanker / Waiter behavior
      this.telegraphTimer = 0;
      const flankX = playerX + this.preferredSide * 105;
      const flankZ = Math.max(Z_MIN + 10, Math.min(Z_MAX - 10, playerZ + this.strafeOffsetZ));
      const diffX = flankX - this.x;
      const diffZ = flankZ - this.z;
      this.vx = Math.abs(diffX) > 18 ? Math.sign(diffX) * this.moveSpeed * 0.72 : 0;
      this.vz = Math.abs(diffZ) > 10 ? Math.sign(diffZ) * this.moveSpeed * 0.5 : 0;
      this.setState(Math.abs(this.vx) > 2 || Math.abs(this.vz) > 2 ? 'WALK' : 'IDLE');
    }

    this.applyPhysics(dt);
    this.renderVisuals();
  }
}
