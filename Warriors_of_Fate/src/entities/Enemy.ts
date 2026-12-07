import { Audio } from '../core/Audio';
import { Fighter } from '../core/Fighter';
import { EnemyKind, Z_MAX, Z_MIN } from '../core/types';
import { EnemyMove, movesFor } from './Movesets';

export interface EnemyStats {
  hp: number;
  speed: number;
  score: number;
  boss: boolean;
  ranged?: boolean;
  guard?: boolean;
}

export const ENEMY_STATS: Record<string, EnemyStats> = {
  soldier: { hp: 34, speed: 46, score: 100, boss: false },
  spearman: { hp: 44, speed: 42, score: 150, boss: false },
  archer: { hp: 28, speed: 40, score: 150, boss: false, ranged: true },
  brute: { hp: 92, speed: 34, score: 300, boss: false },
  assassin: { hp: 40, speed: 62, score: 250, boss: false },
  lidian: { hp: 300, speed: 52, score: 2000, boss: true },
  xiahoudun: { hp: 380, speed: 56, score: 3000, boss: true },
  xuchu: { hp: 460, speed: 44, score: 3500, boss: true },
  caoren: { hp: 480, speed: 54, score: 4000, boss: true },
  chunyu: { hp: 520, speed: 58, score: 4500, boss: true },
  yanming: { hp: 440, speed: 58, score: 4200, boss: true },
  xiahoujie: { hp: 420, speed: 66, score: 4200, boss: true },
  zhangliao: { hp: 560, speed: 60, score: 5000, boss: true },
  xuhuang: { hp: 600, speed: 56, score: 5500, boss: true },
  lubu: { hp: 760, speed: 66, score: 8000, boss: true },
  caocao: { hp: 700, speed: 58, score: 9000, boss: true },
};

export type EnemyAI = 'approach' | 'flank' | 'wait' | 'retreat';

/**
 * Grunt / boss AI with the classic "attack token" model: only a couple of
 * enemies may commit to an attack at once, the rest circle and wait.
 */
export class Enemy extends Fighter {
  public enemyKind: EnemyKind;
  public stats: EnemyStats;
  public moves: EnemyMove[];
  public hasToken = false;
  public aiTimer = 0;
  public aiState: EnemyAI = 'approach';
  public telegraph = 0;
  public attackCd = 40;
  public preferredSide: 1 | -1;
  public laneBias: number;
  public isBoss: boolean;
  public isRanged: boolean;
  public isThrownBody = false;
  /** boss script clock (frames since the stage started) */
  public specialTimer = 0;
  /** last shouted line, surfaced by the world as floating text */
  public lastShout = '';
  public shoutTimer = 0;
  /** projectile request routed to the world */
  public castKind: 'arrow' | 'bomb' | 'fire' | 'meteor' | 'knife' | null = null;

  public faceTarget(tx: number): void {
    this.facing = tx >= this.x ? 1 : -1;
  }

  public cast(kind: 'arrow' | 'bomb' | 'fire' | 'meteor' | 'knife'): void {
    this.castKind = kind;
  }

  public shout(text: string, _time: number): void {
    this.lastShout = text;
    this.shoutTimer = 60;
  }
  public throwerVX = 0;
  public name: string;
  public cnName: string;
  public arrowTimer = 0;

  constructor(kind: EnemyKind, x: number, z: number, spriteKey: string) {
    super(`enemy_${kind}_${Math.floor(Math.random() * 1e6)}`, 'enemy', spriteKey);
    this.enemyKind = kind;
    this.stats = ENEMY_STATS[kind] ?? ENEMY_STATS.soldier;
    this.moves = movesFor(kind);
    this.x = x;
    this.z = z;
    this.hp = this.stats.hp;
    this.maxHp = this.stats.hp;
    this.isBoss = this.stats.boss;
    this.isRanged = Boolean(this.stats.ranged);
    this.preferredSide = Math.random() < 0.5 ? 1 : -1;
    this.laneBias = 30 + Math.random() * 90;
    this.attackCd = 30 + Math.floor(Math.random() * 40);
    this.hurtH = this.isBoss ? 60 : 54;
    this.hurtW = this.isBoss ? 26 : 20;
    this.name = kind.toUpperCase();
    this.cnName = '';
    void Z_MIN;
    void Z_MAX;
  }

  public animFor(): string {
    switch (this.state) {
      case 'WALK':
        return 'walk';
      case 'JUMP':
        return 'jump';
      case 'ATTACK_1':
        return 'attack1';
      case 'ATTACK_2':
        return 'attack2';
      case 'ATTACK_3':
        return 'attack3';
      case 'SPECIAL':
        return 'special';
      case 'HURT':
        return 'hurt';
      case 'DOWN':
        return 'down';
      case 'GETUP':
        return 'getup';
      default:
        return 'idle';
    }
  }

  public isBossUnit(): boolean {
    return this.isBoss;
  }

  public updateEnemy(dt: number, targetX: number, targetZ: number, audio: Audio, time: number): void {
    this.stateTimer++;
    if (this.flash > 0) this.flash--;
    if (this.attackCd > 0) this.attackCd--;
    if (this.telegraph > 0) this.telegraph--;
    if (this.aiTimer > 0) this.aiTimer--;
    if (this.invuln > 0) this.invuln--;

    if (this.dying || this.state === 'DOWN') {
      this.applyGravity(dt);
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.clampLane();
      if (this.y <= 0 && this.vy <= 0) {
        this.vx *= 0.76;
        if (!this.bounceDone) {
          this.bounceDone = true;
          this.vy = this.dying ? 80 : 60;
        } else if (this.stateTimer > 34) {
          if (this.dying) {
            this.deadFlag = true;
          } else {
            this.setState('GETUP');
          }
        }
      }
      return;
    }
    if (this.state === 'GETUP') {
      this.vx *= 0.8;
      if (this.stateTimer > 20) this.setState('IDLE');
      this.x += this.vx * dt;
      this.applyGravity(dt);
      return;
    }
    if (this.state === 'HURT') {
      this.vx *= 0.85;
      this.vz *= 0.85;
      this.hitstun--;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.clampLane();
      if (this.hitstun <= 0) this.setState('IDLE');
      return;
    }

    // active attack: keep momentum and finish the swing
    if (this.activeAttack) {
      const d = this.activeAttack.data;
      if (this.stateTimer < d.startup + d.active) {
        this.vx = this.facing * (d.lunge ?? 0);
      } else {
        this.vx *= 0.7;
      }
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.clampLane();
      this.applyGravity(dt);
      if (this.attackFinished()) {
        this.activeAttack = null;
        this.attackCd = this.isBoss ? 26 : 50 + Math.floor(Math.random() * 40);
        this.setState('IDLE');
      }
      return;
    }

    if (this.state === 'JUMP') {
      this.applyGravity(dt);
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      return;
    }

    const dx = targetX - this.x;
    const dz = targetZ - this.z;
    this.facing = dx >= 0 ? 1 : -1;

    // archers keep their distance and loose arrows
    if (this.isRanged) {
      const dist = Math.abs(dx);
      if (this.arrowTimer > 0) this.arrowTimer--;
      if (dist < 90) {
        this.vx = -Math.sign(dx) * this.stats.speed * 1.1;
        this.vz = Math.sign(dz) * this.stats.speed * 0.4;
        this.setState('WALK');
      } else if (dist > 190) {
        this.vx = Math.sign(dx) * this.stats.speed;
        this.vz = Math.sign(dz) * this.stats.speed * 0.5;
        this.setState('WALK');
      } else {
        this.vx *= 0.7;
        this.vz = Math.abs(dz) > 6 ? Math.sign(dz) * this.stats.speed * 0.5 : 0;
        this.setState('IDLE');
        if (this.attackCd <= 0 && this.hasToken && this.arrowTimer <= 0) {
          this.attackCd = 90;
          this.arrowTimer = 12;
          this.setState('ATTACK_1');
          this.startAttack({ ...this.moves[0].data, startup: 14, active: 1, recovery: 16 });
          audio.play('arrow');
          this.onShoot?.();
        }
      }
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.clampLane();
      return;
    }

    // melee
    const reach = this.moves[0].data.reach;
    const engageX = reach * 0.62;
    const wantX = targetX - this.facing * engageX;
    const wantZ = targetZ;

    if (this.hasToken) {
      const near = Math.abs(dx) < engageX + 12 && Math.abs(dz) < 14;
      if (near) {
        this.vx = 0;
        this.vz = 0;
        if (this.attackCd <= 0) {
          const move = this.moves[Math.floor(Math.random() * this.moves.length)];
          this.setState(move.anim === 'special' ? 'SPECIAL' : move.anim === 'attack2' ? 'ATTACK_2' : 'ATTACK_1');
          this.startAttack(move.data);
          this.telegraph = 0;
          audio.play('swing');
        } else {
          this.setState('IDLE');
          // sidestep a little so the player cannot simply walk past
          if (Math.abs(dz) > 4) this.vz = Math.sign(dz) * this.stats.speed * 0.3;
        }
      } else {
        const dirX = Math.sign(wantX - this.x);
        const dirZ = Math.sign(wantZ - this.z);
        this.vx = dirX * this.stats.speed;
        this.vz = dirZ * this.stats.speed * 0.75;
        this.setState('WALK');
      }
    } else {
      // flank: orbit the player at a polite distance
      const side = this.preferredSide;
      const orbitX = targetX + side * (this.laneBias + 40);
      const orbitZ = Math.max(Z_MIN + 6, Math.min(Z_MAX - 6, targetZ + (this.laneBias - 70)));
      const ddx = orbitX - this.x;
      const ddz = orbitZ - this.z;
      const bob = Math.sin(time * 2 + this.laneBias) * 6;
      this.vx = Math.abs(ddx) > 10 ? Math.sign(ddx) * this.stats.speed * 0.72 : 0;
      this.vz = Math.abs(ddz + bob) > 6 ? Math.sign(ddz + bob) * this.stats.speed * 0.5 : 0;
      this.setState(Math.abs(this.vx) > 1 || Math.abs(this.vz) > 1 ? 'WALK' : 'IDLE');
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.clampLane();
    this.applyGravity(dt);
  }

  public onShoot: (() => void) | null = null;

  /** Boss "shadow" dash: a fast telegraphed lunge that covers distance. */
  public startLunge(speed: number): void {
    this.vx = this.facing * speed;
    this.stateTimer = 0;
  }

  /** knock this enemy into the air as a thrown body */
  public launchAsBody(dir: 1 | -1, vx: number, vy: number): void {
    this.isThrownBody = true;
    this.throwerVX = vx;
    this.vx = dir * vx;
    this.vy = vy;
    this.setState('DOWN');
    this.bounceDone = false;
    this.activeAttack = null;
  }
}
