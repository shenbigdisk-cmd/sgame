import { AudioManager } from '../core/AudioManager';
import { InputManager } from '../core/InputManager';
import { AttackFrameData, HERO_CONFIGS, HeroConfig, HeroId } from '../core/types';
import { getHeroVisualConfig } from '../graphics/ProceduralSprites';
import { SpriteRegistry } from '../graphics/SpriteRegistry';
import { VFXSystem } from '../systems/VFXSystem';
import { Fighter } from './Fighter';

export interface ThrowEvent {
  targetId: string;
  dir: 1 | -1;
  isPiledriver: boolean;
}

export class Player extends Fighter {
  public readonly heroConfig: HeroConfig;
  public musou = 40;
  public readonly maxMusou = 100;
  public score = 0;

  public comboCount = 0;
  public comboTimer = 0;

  public grabbedEnemyId: string | null = null;
  private pummelCount = 0;
  private queuedCombo = false;
  private specialCooldown = 0;
  private dashTimer = 0;

  public onThrowEnemy: ((ev: ThrowEvent) => void) | null = null;
  public onDismount: ((x: number, z: number, facing: 1 | -1) => void) | null = null;
  public onFireArrow: ((x: number, y: number, z: number, facing: 1 | -1, damage: number, vz?: number) => void) | null = null;

  constructor(heroId: HeroId) {
    const cfg = HERO_CONFIGS[heroId];
    const rig = SpriteRegistry.createFighterRig(heroId, getHeroVisualConfig(heroId));
    super('player', rig);
    this.heroConfig = cfg;
    this.hp = cfg.maxHp;
    this.maxHp = cfg.maxHp;
    this.hurtboxWidth = 24;
    this.hurtboxHeight = 44;
    this.hurtboxDepth = 22;
  }

  public addMusou(amount: number): void {
    this.musou = Math.min(this.maxMusou, this.musou + amount);
  }

  public registerHitLanded(isHeavy: boolean): void {
    this.comboCount++;
    this.comboTimer = 150; // 2.5s combo window
    this.addMusou(isHeavy ? 10 : 5);
    if (this.hasWeapon) {
      this.weaponDurability--;
      if (this.weaponDurability <= 0) {
        this.hasWeapon = false;
      }
    }
  }

  public getStyleRank(): 'D' | 'C' | 'B' | 'A' | 'S' {
    if (this.comboCount >= 25) return 'S';
    if (this.comboCount >= 16) return 'A';
    if (this.comboCount >= 9) return 'B';
    if (this.comboCount >= 4) return 'C';
    return 'D';
  }

  public override takeHit(
    damage: number,
    knockbackX: number,
    knockbackY: number,
    hitstunFrames: number,
    knockdown: boolean,
    attackerX: number
  ): void {
    if (this.isInvulnerable()) return;
    if (this.isMounted && (knockdown || knockbackY > 0)) {
      this.isMounted = false;
      this.onDismount?.(this.x, this.z, this.facing);
    }
    if (this.grabbedEnemyId) {
      this.grabbedEnemyId = null;
    }
    this.comboCount = 0;
    this.comboTimer = 0;
    super.takeHit(damage, knockbackX, knockbackY, hitstunFrames, knockdown, attackerX);
  }

  public updatePlayer(
    dt: number,
    input: InputManager,
    audio: AudioManager,
    vfx: VFXSystem,
    minX: number,
    maxX: number
  ): void {
    this.updateCommonTimers(dt);
    if (this.specialCooldown > 0) this.specialCooldown--;
    if (this.comboTimer > 0) {
      this.comboTimer--;
      if (this.comboTimer === 0) this.comboCount = 0;
    }

    if (this.updateKnockdownPhysics()) {
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    if (this.state === 'HURT') {
      this.vx *= 0.84;
      this.hitstunTimer--;
      if (this.hitstunTimer <= 0) {
        this.setState(this.isMounted ? 'MOUNTED_IDLE' : 'IDLE');
      }
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Grab Hold state
    if (this.state === 'GRAB_HOLD') {
      this.vx = 0;
      this.vz = 0;
      if (!this.grabbedEnemyId || this.stateFrame > 110) {
        this.grabbedEnemyId = null;
        this.setState('IDLE');
      } else if (input.consumeBuffered('attack')) {
        const pushingDir = Math.abs(input.moveX) > 0.35;
        if (pushingDir || this.pummelCount >= 2) {
          const throwDir: 1 | -1 = input.moveX < -0.35 ? -1 : input.moveX > 0.35 ? 1 : this.facing;
          this.facing = throwDir;
          this.setState('THROW');
          audio.playHit(true);
          this.onThrowEnemy?.({
            targetId: this.grabbedEnemyId,
            dir: throwDir,
            isPiledriver: this.heroConfig.id === 'zhangfei',
          });
          this.grabbedEnemyId = null;
          this.pummelCount = 0;
        } else {
          this.pummelCount++;
          this.setState('GRAB_PUMMEL');
          this.startAttack(this.buildAttackData(12, 0, 0, 12, 3, false, 2, 4, 8, 12, 26, 36, 22));
          audio.playSwing();
        }
      } else if (input.consumeBuffered('jump')) {
        this.grabbedEnemyId = null;
        this.vy = this.heroConfig.jumpForce;
        this.setState('JUMP');
        audio.playJump();
      }
      this.renderVisuals();
      return;
    }

    if (this.state === 'GRAB_PUMMEL') {
      if (this.stateFrame >= 14) {
        this.clearAttack();
        this.setState(this.grabbedEnemyId ? 'GRAB_HOLD' : 'IDLE');
      }
      this.renderVisuals();
      return;
    }

    if (this.state === 'THROW') {
      if (this.stateFrame >= 18) {
        this.setState('IDLE');
      }
      this.renderVisuals();
      return;
    }

    // Dodge Roll
    if (this.state === 'DODGE') {
      if (this.stateFrame >= 18) {
        this.vx = 0;
        this.setState('IDLE');
      }
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Musou / Special
    if (this.state === 'MUSOU' || this.state === 'SPECIAL') {
      const total = this.state === 'MUSOU' ? 32 : 24;
      if (this.state === 'SPECIAL' && this.heroConfig.id === 'guanyu' && this.stateFrame < 14) {
        this.vx = this.facing * 240;
      } else if (
        this.state === 'SPECIAL' &&
        (this.heroConfig.id === 'zhaoyun' || this.heroConfig.id === 'weiyan') &&
        this.stateFrame === 4
      ) {
        this.vy = this.heroConfig.id === 'weiyan' ? 290 : 260;
        this.vx = this.facing * 125;
      } else {
        this.vx *= 0.85;
      }
      if (this.stateFrame >= total) {
        this.clearAttack();
        this.vx = 0;
        this.setState(this.y > 0 ? 'JUMP' : 'IDLE');
      }
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Mounted Attack & Charge
    if (this.state === 'MOUNTED_ATTACK' || this.state === 'MOUNTED_CHARGE') {
      const dur = this.state === 'MOUNTED_CHARGE' ? 24 : 18;
      if (this.state === 'MOUNTED_CHARGE') {
        this.vx = this.facing * 310;
      } else {
        this.vx *= 0.82;
      }
      if (this.stateFrame >= dur) {
        this.clearAttack();
        this.setState('MOUNTED_IDLE');
      }
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Ground Attacks & Combo Chain
    if (
      this.state === 'ATTACK_1' ||
      this.state === 'ATTACK_2' ||
      this.state === 'ATTACK_3' ||
      this.state === 'ATTACK_FINISHER' ||
      this.state === 'DASH_ATTACK'
    ) {
      if (this.state !== 'DASH_ATTACK') {
        this.vx *= 0.72;
      } else {
        this.vx *= 0.94;
      }
      this.vz = 0;

      if (input.consumeBuffered('attack', 8)) {
        this.queuedCombo = true;
      }

      const d = this.activeAttack?.data;
      const totalFrames = d ? d.startupFrames + d.activeFrames + d.recoveryFrames : 16;

      // Allow chaining during recovery
      if (this.queuedCombo && d && this.stateFrame >= d.startupFrames + d.activeFrames) {
        this.queuedCombo = false;
        if (this.state === 'ATTACK_1') {
          this.triggerComboStep('ATTACK_2', audio, vfx);
          this.renderVisuals();
          return;
        }
        if (this.state === 'ATTACK_2') {
          this.triggerComboStep('ATTACK_3', audio, vfx);
          this.renderVisuals();
          return;
        }
        if (this.state === 'ATTACK_3') {
          this.triggerComboStep('ATTACK_FINISHER', audio, vfx);
          this.renderVisuals();
          return;
        }
      }

      if (this.stateFrame >= totalFrames) {
        this.clearAttack();
        this.queuedCombo = false;
        this.setState('IDLE');
      }

      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Airborne states
    if (this.state === 'JUMP' || this.state === 'JUMP_ATTACK') {
      this.vx = input.moveX * this.heroConfig.walkSpeed * 0.95;
      this.vz = input.moveZ * this.heroConfig.walkSpeed * 0.55;
      if (this.state === 'JUMP' && input.consumeBuffered('attack')) {
        this.setState('JUMP_ATTACK');
        this.startAttack(this.buildAttackData(16, 130, 120, 14, 4, true, 2, 12, 6, 8, 34, 34, 24, true));
        audio.playSwing();
      }
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      if (this.y <= 0) {
        this.clearAttack();
        vfx.spawnDust(this.x, this.z);
        this.setState('IDLE');
      }
      this.renderVisuals();
      return;
    }

    // Mounted Movement & Actions
    if (this.isMounted) {
      if (input.consumeBuffered('musou') && this.musou >= this.maxMusou) {
        this.isMounted = false;
        this.onDismount?.(this.x, this.z, this.facing);
        this.triggerMusou(audio, vfx);
        this.renderVisuals();
        return;
      }
      if (input.consumeBuffered('special') || input.isDashTriggered()) {
        this.setState('MOUNTED_CHARGE');
        this.startAttack(this.buildAttackData(22, 190, 150, 18, 4, true, 2, 18, 4, 10, 44, 42, 28, true));
        audio.playHorseMount();
        vfx.spawnDust(this.x, this.z);
        this.renderVisuals();
        return;
      }
      if (input.consumeBuffered('attack')) {
        this.setState('MOUNTED_ATTACK');
        this.startAttack(this.buildAttackData(20, 150, 80, 14, 4, false, 4, 7, 7, 14, 48, 42, 26, true));
        audio.playSwing();
        vfx.spawnSlashArc(this.x, this.y + 14, this.z, this.facing, 0xf1c40f);
        this.renderVisuals();
        return;
      }
      if (input.consumeBuffered('jump') && input.moveZ > 0.4) {
        // Dismount intentionally
        this.isMounted = false;
        this.onDismount?.(this.x, this.z, this.facing);
        this.vy = 220;
        this.setState('JUMP');
        audio.playJump();
        this.renderVisuals();
        return;
      }

      const mSpeed = this.heroConfig.walkSpeed * 1.45;
      this.vx = input.moveX * mSpeed;
      this.vz = input.moveZ * mSpeed * 0.68;
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      this.setState(Math.abs(this.vx) > 5 || Math.abs(this.vz) > 5 ? 'MOUNTED_MOVE' : 'MOUNTED_IDLE');
      this.applyPhysics(dt);
      this.clampX(minX, maxX);
      this.renderVisuals();
      return;
    }

    // Grounded Neutral States (IDLE / WALK / DASH)
    if (input.consumeBuffered('musou') && this.musou >= this.maxMusou) {
      this.triggerMusou(audio, vfx);
      this.renderVisuals();
      return;
    }

    if (input.consumeBuffered('special') && this.specialCooldown <= 0) {
      this.triggerSpecial(audio, vfx);
      this.renderVisuals();
      return;
    }

    if (input.consumeBuffered('dodge')) {
      this.setState('DODGE');
      const dir = input.moveX !== 0 ? (input.moveX > 0 ? 1 : -1) : this.facing;
      this.facing = dir;
      this.vx = dir * 270;
      this.vz = input.moveZ * 110;
      this.invulnTimer = 18;
      audio.playDash();
      vfx.spawnDust(this.x, this.z);
      this.renderVisuals();
      return;
    }

    if (input.consumeBuffered('jump')) {
      this.vy = this.heroConfig.jumpForce;
      this.setState('JUMP');
      audio.playJump();
      vfx.spawnDust(this.x, this.z);
      this.applyPhysics(dt);
      this.renderVisuals();
      return;
    }

    if (input.consumeBuffered('attack')) {
      if (this.state === 'DASH') {
        this.setState('DASH_ATTACK');
        this.vx = this.facing * 260;
        this.startAttack(this.buildAttackData(20, 170, 140, 16, 4, true, 3, 8, 8, 12, 38, 38, 24, true));
        audio.playSwing();
        vfx.spawnSlashArc(this.x, this.y, this.z, this.facing, 0xff9f1c);
      } else {
        this.queuedCombo = false;
        this.triggerComboStep('ATTACK_1', audio, vfx);
      }
      this.renderVisuals();
      return;
    }

    // Dash detection
    if (input.isDashTriggered()) {
      this.setState('DASH');
      this.dashTimer = 24;
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      audio.playDash();
      vfx.spawnDust(this.x, this.z);
    }

    if (this.state === 'DASH') {
      this.dashTimer--;
      this.vx = this.facing * this.heroConfig.dashSpeed;
      this.vz = input.moveZ * this.heroConfig.walkSpeed * 0.55;
      if (this.dashTimer <= 0 || Math.abs(input.moveX) < 0.2) {
        this.setState('IDLE');
      }
    } else {
      this.vx = input.moveX * this.heroConfig.walkSpeed;
      this.vz = input.moveZ * this.heroConfig.walkSpeed * 0.68;
      if (input.moveX !== 0) {
        this.facing = input.moveX > 0 ? 1 : -1;
      }
      if (Math.abs(this.vx) > 5 || Math.abs(this.vz) > 5) {
        this.setState('WALK');
      } else {
        this.setState('IDLE');
      }
    }

    this.applyPhysics(dt);
    this.clampX(minX, maxX);
    this.renderVisuals();
  }

  private clampX(minX: number, maxX: number): void {
    if (this.x < minX + 16) this.x = minX + 16;
    if (this.x > maxX - 16) this.x = maxX - 16;
  }

  private triggerComboStep(
    step: 'ATTACK_1' | 'ATTACK_2' | 'ATTACK_3' | 'ATTACK_FINISHER',
    audio: AudioManager,
    vfx: VFXSystem
  ): void {
    this.setState(step);
    audio.playSwing();
    if (step === 'ATTACK_1') {
      this.startAttack(this.buildAttackData(11, 28, 0, 14, 2, false, 3, 4, 8, 10, 34, 38, 24));
      if (this.heroConfig.id === 'huangzhong') {
        this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 13);
      }
    } else if (step === 'ATTACK_2') {
      this.startAttack(this.buildAttackData(13, 35, 0, 15, 2, false, 3, 5, 8, 10, 36, 38, 24));
      vfx.spawnSlashArc(this.x, this.y, this.z, this.facing);
      if (this.heroConfig.id === 'huangzhong') {
        this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 15);
      }
    } else if (step === 'ATTACK_3') {
      this.startAttack(this.buildAttackData(16, 48, 0, 16, 3, false, 4, 5, 9, 12, 40, 40, 26));
      vfx.spawnSlashArc(this.x, this.y, this.z, this.facing, 0xffd166);
      if (this.heroConfig.id === 'huangzhong') {
        this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 18);
      }
    } else {
      this.startAttack(this.buildAttackData(24, 185, 175, 20, 5, true, 5, 6, 12, 12, 44, 44, 28, true, true));
      vfx.spawnSlashArc(this.x, this.y, this.z, this.facing, 0xff595e);
      if (this.heroConfig.id === 'huangzhong') {
        this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 24);
      }
    }
  }

  private triggerSpecial(audio: AudioManager, vfx: VFXSystem): void {
    this.setState('SPECIAL');
    this.specialCooldown = 48;
    this.invulnTimer = 14;
    audio.playHit(true);
    vfx.spawnSlashArc(this.x, this.y, this.z, this.facing, 0x5dade2);
    if (this.heroConfig.id === 'zhangfei') {
      // 360 degree whirlwind smash
      this.startAttack(this.buildAttackData(26, 200, 170, 20, 5, true, 3, 12, 9, -30, 74, 46, 36, true));
    } else if (this.heroConfig.id === 'huangzhong') {
      // Triple arrow fan
      this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 18, 0);
      this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 16, -45);
      this.onFireArrow?.(this.x + this.facing * 14, this.y + 22, this.z, this.facing, 16, 45);
      this.startAttack(this.buildAttackData(16, 140, 100, 16, 3, true, 3, 8, 9, 6, 34, 40, 24, true));
    } else {
      this.startAttack(this.buildAttackData(25, 180, 175, 20, 5, true, 3, 12, 9, 6, 46, 48, 28, true));
    }
  }

  private triggerMusou(audio: AudioManager, vfx: VFXSystem): void {
    this.musou = 0;
    this.setState('MUSOU');
    this.invulnTimer = 36;
    audio.playMusou();
    vfx.spawnHitSpark(this.x, this.y + 10, this.z, true);
    vfx.spawnSlashArc(this.x, this.y, this.z, this.facing, 0xf1c40f);
    this.startAttack(this.buildAttackData(48, 230, 220, 24, 6, true, 4, 20, 8, -45, 110, 64, 48, true, true));
  }

  private buildAttackData(
    baseDmg: number,
    kbX: number,
    kbY: number,
    hitstun: number,
    hitstop: number,
    knockdown: boolean,
    startup: number,
    active: number,
    recovery: number,
    offsetX: number,
    width: number,
    height: number,
    depth: number,
    isHeavy = false,
    isFinisher = false
  ): AttackFrameData {
    const weaponDmg = this.hasWeapon ? 1.35 : 1.0;
    const weaponReach = this.hasWeapon ? 16 : 0;
    return {
      damage: Math.round(baseDmg * this.heroConfig.damageMultiplier * weaponDmg),
      knockbackX: kbX,
      knockbackY: kbY,
      hitstunFrames: hitstun,
      hitstopFrames: hitstop,
      knockdown,
      startupFrames: startup,
      activeFrames: active,
      recoveryFrames: recovery,
      hitboxOffsetX: offsetX,
      hitboxWidth: width + this.heroConfig.reachBonus + weaponReach,
      hitboxHeight: height,
      hitboxDepth: depth,
      isHeavy,
      isFinisher,
    };
  }
}
