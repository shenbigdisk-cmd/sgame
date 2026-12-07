import { Audio } from '../core/Audio';
import { Fighter } from '../core/Fighter';
import { Input } from '../core/Input';
import { HEROES, HeroConfig, HeroId } from '../core/types';
import { HERO_MOVES } from './Movesets';

/**
 * Player fighter: the five Shu generals implemented after the arcade original.
 * The moveset mirrors Warriors of Fate: J = attack combo, K = jump, L = special,
 * J+K = desperation, double tap = dash, walk into an enemy to grab and throw,
 * and horses change the whole moveset.
 */
export class Player extends Fighter {
  public hero: HeroConfig;
  public combo = 0;
  public comboTimer = 0;
  public chainQueued = false;
  public chainStep = 1;
  public specialCooldown = 0;
  public score = 0;
  public lives = 3;
  public runTimer = 0;
  public isRunning = false;
  public diveActive = false;
  public airJumps = 0;
  public grabTimer = 0;
  public throwTimer = 0;
  public arrowCooldown = 0;
  public bowStep = 0;
  public maxMusou = 100;
  public musou = 0;
  public musouTimer = 0;
  public hurtSoundCooldown = 0;

  constructor(heroId: HeroId, spriteKey: string) {
    super('player', 'player', spriteKey);
    this.hero = HEROES.find((h) => h.id === heroId)!;
    this.heroId = heroId;
    this.hp = this.hero.hp;
    this.maxHp = this.hero.hp;
    this.hurtH = 54;
    this.hurtW = 22;
    this.hurtD = 18;
  }

  public heroId: HeroId;
  public attackBonus = 0;
  public reachBonus = 0;
  /** world-provided hint so the hero auto-faces the closest enemy, arcade style */
  public nearestFoe: { x: number; z: number } | null = null;

  /** Turn toward the nearest threat when the player is not steering. */
  private autoFace(ax: number): void {
    const foe = this.nearestFoe;
    if (!foe) return;
    const dx = foe.x - this.x;
    // only enemies the hero is actually fighting (not the ones still walking in)
    if (Math.abs(foe.z - this.z) > 26) return;
    const near = Math.abs(dx) > 1 && Math.abs(dx) < 70;
    if (near || (Math.abs(ax) <= 0.15 && Math.abs(dx) < 96)) {
      this.facing = dx > 0 ? 1 : -1;
    }
  }

  public hitstopOnHit(): void {
    /* hitstop is owned by the world */
  }

  /** Explicit state transition helper shared by the world / game shell. */
  public get isMountedActive(): boolean {
    return this.isMounted;
  }

  public startMusouSafe(): void {
    if (this.musou >= this.maxMusou) {
      this.musou = 0;
      this.musouTimer = 90;
      this.startAttack(this.moves.musou);
      this.setState('MUSOU');
      this.invuln = 40;
    }
  }

  public get moves() {
    return HERO_MOVES[this.heroId];
  }

  public animFor(): string {
    switch (this.state) {
      case 'IDLE':
        return 'idle';
      case 'WALK':
        return this.isRunning ? 'run' : 'walk';
      case 'DASH':
        return 'run';
      case 'JUMP':
        return 'jump';
      case 'JUMP_ATTACK':
        return 'jumpattack';
      case 'DASH_ATTACK':
        return 'dashattack';
      case 'ATTACK_1':
        return 'attack1';
      case 'ATTACK_2':
        return 'attack2';
      case 'ATTACK_3':
        return 'attack3';
      case 'FINISHER':
        return 'finisher';
      case 'SPECIAL':
        return 'special';
      case 'MUSOU':
        return 'musou';
      case 'HURT':
        return 'hurt';
      case 'DOWN':
        return 'down';
      case 'GETUP':
        return 'getup';
      case 'GRAB':
        return 'grab';
      case 'GRAB_HIT':
        return 'grab';
      case 'THROW':
        return 'throw';
      case 'MOUNTED_IDLE':
        return 'idle';
      case 'MOUNTED_WALK':
        return 'run';
      case 'MOUNTED_ATTACK':
        return 'attack1';
      case 'MOUNTED_CHARGE':
        return 'run';
      case 'MOUNTED_HURT':
        return 'hurt';
      case 'VICTORY':
        return 'victory';
      default:
        return 'idle';
    }
  }

  public mountedAnim(): string {
    if (this.state === 'MOUNTED_ATTACK') return 'attack';
    if (this.state === 'MOUNTED_CHARGE') return 'charge';
    if (this.state === 'MOUNTED_WALK' || this.state === 'MOUNTED_HURT') return 'run';
    return 'idle';
  }

  /** Main per-frame update, called once per fixed tick. */
  /** Huang Zhong keeps shooting his bow from the saddle. */
  public fireArrowRequest: (() => void) | null = null;

  /** World hook: the hero mounts the horse "Dora" found in the stage. */
  public mountHorse(): void {
    if (this.isMounted) return;
    this.isMounted = true;
    this.setState('MOUNTED_IDLE');
    this.hurtH = 62;
    this.vx = 0;
    this.vy = 0;
    this.y = 0;
  }

  public update(dt: number, input: Input, audio: Audio): void {
    this.stateTimer++;
    if (this.invuln > 0) this.invuln--;
    if (this.flash > 0) this.flash--;
    if (this.specialCooldown > 0) this.specialCooldown--;
    if (this.arrowCooldown > 0) this.arrowCooldown--;
    if (this.comboTimer > 0) {
      this.comboTimer--;
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.musouTimer > 0) {
      this.musouTimer--;
      if (this.musouTimer === 0 && this.state === 'MUSOU') {
        this.setState('IDLE');
        this.activeAttack = null;
      }
    }

    // ---------------- dying / down ----------------
    if (this.dying || this.state === 'DOWN') {
      this.downPhysics(dt);
      return;
    }
    if (this.state === 'GETUP') {
      this.vx *= 0.82;
      if (this.stateTimer > 18) this.setState('IDLE');
      this.move(dt, true);
      return;
    }
    if (this.state === 'HURT') {
      this.vx *= 0.86;
      this.hitstun--;
      if (this.hitstun <= 0) this.setState('IDLE');
      this.move(dt, true);
      return;
    }
    if (this.state === 'VICTORY') {
      this.vx *= 0.8;
      this.move(dt, true);
      return;
    }

    // ---------------- mount transitions ----------------
    if (this.isMounted) {
      this.updateMounted(dt, input, audio);
      return;
    }

    // ---------------- grab ----------------
    if (this.state === 'GRAB' || this.state === 'GRAB_HIT' || this.state === 'THROW') {
      this.updateGrab(dt, input, audio);
      return;
    }

    // ---------------- airborne ----------------
    if (this.state === 'JUMP' || this.state === 'JUMP_ATTACK') {
      this.updateAir(dt, input, audio);
      return;
    }

    // ---------------- attack states ----------------
    if (
      this.state === 'ATTACK_1' ||
      this.state === 'ATTACK_2' ||
      this.state === 'ATTACK_3' ||
      this.state === 'FINISHER' ||
      this.state === 'DASH_ATTACK'
    ) {
      this.updateAttackState(dt, input, audio);
      return;
    }

    if (this.state === 'SPECIAL') {
      this.updateSpecial(dt);
      return;
    }

    // ---------------- free movement ----------------
    const ax = input.axisX;
    const az = input.axisZ;

    // musou
    if (input.consume('special', 4) && this.musou >= this.maxMusou) {
      this.startMusou(audio);
      return;
    }

    // jump
    if (input.consume('jump', 4)) {
      this.vy = this.hero.jumps >= 2 ? 240 : 232;
      this.vx = ax * this.hero.walkSpeed * 0.9;
      this.vz = az * this.hero.walkSpeed * 0.55;
      this.setState('JUMP');
      this.airJumps = this.hero.jumps;
      audio.play('jump');
      if (ax !== 0) this.facing = ax > 0 ? 1 : -1;
      this.autoFace(ax);
      return;
    }

    // attack
    if (input.consume('attack', 5)) {
      if (this.state === 'DASH') {
        this.startAttack(this.moves.dash);
        this.setState('DASH_ATTACK');
        this.vx = this.facing * 180;
        audio.play('swing');
        return;
      }
      this.chainStep = 1;
      this.chainQueued = false;
      this.startAttack(this.moves.attack1);
      this.setState('ATTACK_1');
      if (ax !== 0) this.facing = ax > 0 ? 1 : -1;
      // forgiving arcade targeting: an adjacent enemy wins over the stick
      this.autoFace(0);
      audio.play('swing');
      return;
    }

    // special (also J+K)
    if (input.consume('special', 4) && this.specialCooldown <= 0) {
      this.startSpecial(audio);
      this.autoFace(0);
      return;
    }

    // dash by double tap
    const dashDir = input.consumeDash();
    if (dashDir !== 0) {
      this.isRunning = true;
      this.runTimer = 26;
      this.facing = dashDir as 1 | -1;
      this.setState('DASH');
      audio.play('dash');
    }

    if (this.state === 'DASH') {
      this.runTimer--;
      this.vx = this.facing * this.hero.walkSpeed * 2.1;
      this.vz = az * this.hero.walkSpeed * 0.5;
      if (ax !== 0) this.facing = ax > 0 ? 1 : -1;
      if (this.runTimer <= 0) {
        this.isRunning = false;
        this.setState('IDLE');
      }
      this.move(dt, false);
      return;
    }

    // walk
    this.vx = ax * this.hero.walkSpeed;
    this.vz = az * this.hero.walkSpeed * 0.62;
    if (ax !== 0) this.facing = ax > 0 ? 1 : -1;
    // arcade auto-turn: an adjacent enemy pulls the hero's facing around
    this.autoFace(ax);
    this.setState(Math.abs(ax) > 0.1 || Math.abs(az) > 0.1 ? 'WALK' : 'IDLE');
    this.move(dt, false);
  }

  private move(dt: number, gravityOnly: boolean): void {
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (!gravityOnly) this.clampLane();
    this.applyGravity(dt);
  }

  private downPhysics(dt: number): void {
    this.applyGravity(dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();
    if (this.y <= 0 && this.vy <= 0) {
      this.vx *= 0.78;
      if (!this.bounceDone) {
        this.bounceDone = true;
        if (this.dying) {
          this.vy = 90;
        } else {
          this.vy = 70;
        }
      } else if (this.stateTimer > 30) {
        if (this.dying) {
          this.hp = 0;
          this.deadFlag = true;
        } else {
          this.setState('GETUP');
          this.invuln = 40;
        }
      }
    }
  }

  private updateAir(dt: number, input: Input, audio: Audio): void {
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();
    this.applyGravity(dt);
    this.vy -= 0;
    if (this.state === 'JUMP') {
      if (input.consume('attack', 5)) {
        this.startAttack(this.moves.jumpAttack);
        this.setState('JUMP_ATTACK');
        audio.play('swing');
      } else if (input.consume('jump', 4) && this.airJumps > 1) {
        this.airJumps--;
        this.vy = 210;
        audio.play('jump');
        if (this.heroId === 'zhaoyun') {
          // Zhao Yun's signature air throw is represented by an extra dive
          this.vx += this.facing * 60;
        }
      }
    }
    if (this.y <= 0) {
      this.activeAttack = null;
      this.setState('IDLE');
      this.vx = 0;
      this.vz = 0;
    }
  }

  private updateAttackState(dt: number, input: Input, audio: Audio): void {
    const a = this.activeAttack;
    const data = a?.data;
    if (data) {
      // small forward slide while the swing is live
      const lunge = data.lunge ?? 0;
      if (this.stateTimer < data.startup + data.active) {
        this.vx = this.facing * (this.state === 'DASH_ATTACK' ? 190 : lunge);
      } else {
        this.vx *= 0.72;
      }
    } else {
      this.vx *= 0.8;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();

    // chain the combo (buffered input, window opens as the swing lands)
    if (input.consume('attack', 10)) this.chainQueued = true;
    if (data && this.chainQueued && this.stateTimer >= data.startup + data.active - 1) {
      if (this.state === 'ATTACK_1') {
        this.chainQueued = false;
        this.chainStep = 2;
        this.startAttack(this.moves.attack2);
        this.setState('ATTACK_2');
        audio.play('swing');
        return;
      }
      if (this.state === 'ATTACK_2') {
        this.chainQueued = false;
        this.chainStep = 3;
        this.startAttack(this.moves.attack3);
        this.setState('ATTACK_3');
        audio.play('swing');
        return;
      }
      if (this.state === 'ATTACK_3') {
        this.chainQueued = false;
        this.chainStep = 4;
        this.startAttack(this.moves.finisher);
        this.setState('FINISHER');
        audio.play('swing');
        return;
      }
    }
    if (this.attackFinished()) {
      this.activeAttack = null;
      this.chainQueued = false;
      this.setState('IDLE');
      this.vx = 0;
    }
  }

  private startSpecial(audio: Audio): void {
    this.specialCooldown = 42;
    this.startAttack(this.moves.special);
    this.setState('SPECIAL');
    this.specialTimer = this.moves.special.startup + this.moves.special.active + this.moves.special.recovery;
    audio.play('swing');
    if (this.heroId === 'weiyan') audio.play('dash');
  }

  private specialTimer = 0;

  private updateSpecial(dt: number): void {
    this.specialTimer--;
    if (this.heroId === 'guanyu' && this.specialTimer > 18) {
      this.vx = this.facing * 230;
    } else if (this.heroId === 'weiyan' && this.specialTimer > 20) {
      if (this.y === 0) this.vy = 250;
      this.vx = this.facing * 140;
    } else {
      this.vx *= 0.9;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();
    this.applyGravity(dt);
    if (this.specialTimer <= 0) {
      this.activeAttack = null;
      this.vx = 0;
      this.setState('IDLE');
    }
  }

  public startMusou(audio: Audio): void {
    this.musou = 0;
    this.musouTimer = 90;
    this.startAttack(this.moves.musou);
    this.setState('MUSOU');
    this.invuln = 40;
    this.combo = 0;
    audio.play('roar');
  }

  private updateGrab(dt: number, input: Input, audio: Audio): void {
    this.vx = 0;
    this.vz = 0;
    if (this.state === 'THROW') {
      if (this.stateTimer > 22) {
        this.grabbedTarget = null;
        this.setState('IDLE');
      }
      return;
    }
    this.grabTimer++;
    if (this.grabTimer > 120) {
      this.grabbedTarget = null;
      this.setState('IDLE');
      return;
    }
    if (input.consume('attack', 6)) {
      const dir = input.axisX > 0.4 ? 1 : input.axisX < -0.4 ? -1 : this.facing;
      if (this.grabHits >= 2 || Math.abs(input.axisX) > 0.4) {
        this.facing = dir as 1 | -1;
        this.setState('THROW');
        this.throwTimer = 0;
        this.grabHits = 0;
        audio.play('throw');
      } else {
        this.grabHits++;
        this.setState('GRAB_HIT');
        this.startAttack(this.moves.grabHit);
        audio.play('hit');
      }
      return;
    }
    void dt;
  }

  public grabHits = 0;

  public registerGrab(): void {
    this.setState('GRAB');
    this.grabTimer = 0;
    this.grabHits = 0;
    this.activeAttack = null;
  }

  /* ---------------- mounted combat ---------------- */
  private updateMounted(dt: number, input: Input, audio: Audio): void {
    if (this.state === 'MOUNTED_ATTACK' || this.state === 'MOUNTED_CHARGE') {
      const total = this.state === 'MOUNTED_CHARGE' ? 26 : 20;
      if (this.state === 'MOUNTED_CHARGE') {
        this.vx = this.facing * 300;
      } else {
        // the horse keeps cantering through the swing
        this.vx = this.facing * 74;
      }
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.clampLane();
      if (this.stateTimer > total) {
        this.activeAttack = null;
        this.setState('MOUNTED_IDLE');
        this.vx = 0;
      }
      return;
    }

    const speed = this.hero.walkSpeed * 1.5;
    const ax = input.axisX;
    const az = input.axisZ;

    if (input.consume('special', 4) && this.musou >= this.maxMusou) {
      this.startMusou(audio);
      return;
    }
    if (input.consume('special', 4)) {
      this.startAttack(this.moves.mountedCharge);
      this.setState('MOUNTED_CHARGE');
      this.vx = this.facing * 300;
      audio.play('throw');
      return;
    }
    if (input.consume('attack', 4)) {
      this.startAttack(this.moves.mountedAttack);
      this.setState('MOUNTED_ATTACK');
      audio.play('swing');
      if (this.heroId === 'huangzhong' && this.arrowCooldown <= 0) {
        this.arrowCooldown = 42;
        this.fireArrowRequest?.();
        audio.play('arrow');
      }
      return;
    }
    const dashDir = input.consumeDash();
    if (dashDir !== 0) {
      this.facing = dashDir as 1 | -1;
      this.startAttack(this.moves.mountedCharge);
      this.setState('MOUNTED_CHARGE');
      this.vx = this.facing * 300;
      audio.play('throw');
      return;
    }

    this.vx = ax * speed;
    this.vz = az * speed * 0.62;
    if (ax !== 0) this.facing = ax > 0 ? 1 : -1;
    this.setState(Math.abs(ax) > 0.1 || Math.abs(az) > 0.1 ? 'MOUNTED_WALK' : 'MOUNTED_IDLE');
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();
  }

  /** Knock the player out of a swing; releases any grabbed enemy. */
  public onKnockedOut(): void {
    if (this.grabbedTarget) this.grabbedTarget = null;
    this.chainQueued = false;
    this.activeAttack = null;
  }

  public addMusou(amount: number): void {
    this.musou = Math.min(this.maxMusou, this.musou + amount);
  }

  /** Called by the world when this player lands a hit. */
  public onHitLanded(dmg: number): void {
    this.combo++;
    this.comboTimer = 130;
    this.addMusou(3);
    this.score += dmg * 3;
  }
}
