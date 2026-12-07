import { Container, Sprite } from 'pixi.js';
import { Audio } from '../core/Audio';
import { Camera } from './Camera';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Input } from '../core/Input';
import { Box3D, EnemyKind, HEROES, HeroId, VIEW_WIDTH, Z_MAX, Z_MIN } from '../core/types';
import { StageScript } from './Stages';
import { buildStageVisuals, scrollStage, StageVisuals, PropSprite } from './Boot';
import { painterTexture } from '../art/SpriteBank';
import { Painter } from '../art/Painter';
import { drawPickup, PickupKind } from '../art/StageProps';
import { VFX } from './VFX';
import { Sprite as PixiSprite } from 'pixi.js';
import { BOSS_AI } from '../entities/BossAI';

export interface Drop {
  kind: PickupKind;
  sprite: Sprite;
  x: number;
  z: number;
  y: number;
  vy: number;
  life: number;
  taken: boolean;
}

export interface Arrow {
  sprite: Sprite;
  x: number;
  y: number;
  z: number;
  vx: number;
  fromPlayer: boolean;
  life: number;
  damage: number;
}

const overlaps = (a: Box3D, b: Box3D): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x &&
  a.y < b.y + b.height && a.y + a.height > b.y &&
  a.z < b.z + b.depth && a.z + a.depth > b.z;

export type WorldEvent =
  | { type: 'boss-appear'; enemy: Enemy }
  | { type: 'boss-down' }
  | { type: 'finale-appear'; enemy: Enemy }
  | { type: 'boss-escape' }
  | { type: 'stage-clear' }
  | { type: 'go' }
  | { type: 'player-dead' }
  | { type: 'wave-start'; index: number }
  | { type: 'vfx-hit'; x: number; z: number; y: number; heavy: boolean }
  | { type: 'message'; text: string };

export class World {
  public root = new Container();
  public stageLayer = new Container();
  public actorLayer = new Container();
  public vfxLayer = new Container();
  public vfx = new VFX();

  public player!: Player;
  public enemies: Enemy[] = [];
  public arrows: Arrow[] = [];
  public drops: Drop[] = [];
  public bombs: { sprite: Sprite; x: number; z: number; y: number; vy: number; timer: number; damage: number }[] = [];
  public camera = new Camera();
  public stage!: StageVisuals;
  public script!: StageScript;

  public waveIndex = 0;
  public bossSpawned = false;
  public boss: Enemy | null = null;
  /** Huarong finale: Cao Cao's escape timer (frames left). */
  public finaleTimer = 0;
  public finaleActive = false;
  private finaleDelay = 0;
  public cleared = false;
  public escaped = false;
  public goTimer = 0;
  private lockTimer = 0;
  public debug = false;
  public hitstop = 0;
  public time = 0;
  public events: WorldEvent[] = [];
  private waveLock = false;

  public get waveLocked(): boolean {
    return this.waveLock || Boolean(this.boss);
  }

  constructor() {
    this.root.addChild(this.stageLayer);
    this.root.addChild(this.actorLayer);
    this.root.addChild(this.vfxLayer);
    this.actorLayer.sortableChildren = true;
    this.vfxLayer.addChild(this.vfx.container);
    void HEROES;
  }

  public load(script: StageScript, heroId: HeroId): void {
    this.clear();
    this.script = script;
    this.stage = buildStageVisuals(script.theme, { props: script.props, horses: script.horses }, script.width);
    this.stageLayer.addChild(this.stage.root);
    this.camera.reset(script.width);

    this.player = new Player(heroId, `hero:${heroId}`);
    this.player.attachSprite();
    this.player.fireArrowRequest = () =>
      this.fireArrow(true, this.player.x + this.player.facing * 18, 46, this.player.z, this.player.facing, 14);
    this.actorLayer.addChild(this.player.view);
    this.actorLayer.addChild(this.player.shadow);
    this.player.x = 60;
    this.player.z = 176;
    this.player.syncVisual();

    this.waveIndex = 0;
    this.bossSpawned = false;
    this.boss = null;
    this.cleared = false;
    this.escaped = false;
    this.finaleActive = false;
    this.finaleTimer = 0;
    this.finaleDelay = 0;
    this.waveLock = false;
    this.goTimer = 0;
    this.time = 0;
  }

  public clear(): void {
    this.stageLayer.removeChildren();
    this.player = undefined as unknown as Player;
    this.actorLayer.removeChildren();
    this.vfx.clear();
    this.enemies = [];
    this.arrows = [];
    this.drops = [];
    this.bombs = [];
    this.events = [];
  }

  public update(dt: number, input: Input, audio: Audio): void {
    if (!this.player || !this.stage) return;
    this.time += dt;
    if (this.hitstop > 0) {
      this.hitstop--;
      this.player.syncVisual();
      this.camera.update(this.player.x, dt);
      this.syncLayers();
      return;
    }

    this.assignNearestFoe();
    this.player.update(dt, input, audio);

    // keep the hero inside the current arena lock (classic "GO!" gate)
    // the hero is bound to the visible arena while a wave is locked
    const cam = this.camera;
    const stageMax = this.script.width - 18;
    // The hero may never walk off screen: without a locked arena the reachable
    // band is the viewport itself, which is what keeps the camera following.
    const viewLeft = cam.x + 12;
    const viewRight = Math.min(stageMax, cam.x + VIEW_WIDTH - 22);
    const left = cam.locked ? Math.max(viewLeft, cam.x + 12) : Math.max(8, viewLeft);
    const right = cam.locked ? Math.min(viewRight, cam.x + VIEW_WIDTH - 18) : viewRight;
    this.player.x = Math.max(left, Math.min(right, this.player.x));

    // AI tokens: only 2 grunts may attack at once (bosses always get one)
    for (const e of this.enemies) {
      e.updateEnemy(dt, this.player.x, this.player.z, audio, this.time);
      if (e.isBoss) {
        const hook = BOSS_AI[e.enemyKind];
        if (hook && e.hp > 0) hook.tick(e, dt, this.player.x, this.player.z, audio, this.time);
        if (e.shoutTimer > 0) {
          e.shoutTimer--;
          if (e.shoutTimer % 20 === 0) this.vfx.word(e.x, e.z, 70, e.lastShout, 'crit');
        }
        if (e.castKind) {
          this.castBoss(e, e.castKind);
          e.castKind = null;
        }
      }
    }

    // enemies stay inside the locked arena (classic belt-scroller rule)
    const camX = this.camera.x;
    for (const e of this.enemies) {
      if (e.dying) continue;
      const lo = camX + 6;
      const hi = camX + VIEW_WIDTH - 6;
      if (e.x < lo) {
        e.x = lo;
        if (e.vx < 0) e.vx = 0;
      } else if (e.x > hi) {
        e.x = hi;
        if (e.vx > 0) e.vx = 0;
      }
    }

    // simple crowd separation so grunts never stack on one pixel column
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (a.dying) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (b.dying) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) < 12 && Math.abs(dz) < 8) {
          const push = (12 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
          a.x -= push * 0.5;
          b.x += push * 0.5;
          b.z += (dz >= 0 ? 1 : -1) * 1.5;
          a.z -= (dz >= 0 ? 1 : -1) * 1.5;
          a.clampLane();
          b.clampLane();
        }
      }
    }

    // resolve token assignment by distance
    this.assignTokens();

    this.resolveCombat(audio);
    this.updateArrows(dt);
    this.updateBombs(dt);
    this.updateDrops(dt, audio);
    this.updateWaves(audio);
    this.updateFinale(audio);
    this.updateHorses(audio);
    this.updateGrabs(dt, audio);
    this.vfx.update(dt);

    // sync visuals & depth sort
    for (const e of this.enemies) e.syncVisual(dt);
    this.player.syncVisual(dt);
    this.camera.update(this.player.x, dt);
    this.syncLayers();

    // cleanup
    const beforeCount = this.enemies.length;
    this.enemies = this.enemies.filter((e) => {
      if (e.deadFlag) {
        if (this.boss === e) {
          this.boss = null;
          if (this.script.finale && !this.finaleActive) {
            // Lu Bu has fallen; Cao Cao flees down the trail
            this.finaleDelay = 120;
            this.finaleActive = true;
            this.emit({ type: 'boss-down' });
          } else {
            this.emit({ type: 'boss-down' });
          }
        }
        this.actorLayer.removeChild(e.view);
        this.actorLayer.removeChild(e.shadow);
        this.player.score += e.stats.score;
        return false;
      }
      return true;
    });

    if (this.enemies.length !== beforeCount && this.debug) {
      // eslint-disable-next-line no-console
      console.log(`[world] enemies ${beforeCount} -> ${this.enemies.length}`);
    }
    if (this.player.deadFlag && !this.cleared) {
      this.emit({ type: 'player-dead' });
    }
  }

  private castBoss(e: Enemy, kind: 'arrow' | 'bomb' | 'fire' | 'meteor' | 'knife'): void {
    const facing = this.player.x >= e.x ? 1 : -1;
    switch (kind) {
      case 'arrow':
        this.fireArrow(false, e.x + facing * 16, 40, e.z, facing, 10);
        break;
      case 'knife':
        this.fireArrow(false, e.x + facing * 14, 30, e.z, facing, 12);
        this.fireArrow(false, e.x + facing * 14, 18, e.z + 8, facing, 12);
        break;
      case 'bomb':
        this.dropBomb(e.x + facing * 60, e.z, 26);
        break;
      case 'meteor':
        this.dropBomb(this.player.x + (Math.random() * 60 - 30), this.player.z, 40);
        break;
      case 'fire':
        this.flameBreath(e, facing);
        break;
      default:
        break;
    }
  }

  private dropBomb(x: number, z: number, damage: number): void {
    const p = new Painter(12, 12);
    p.ellipse(6, 7, 5, 5, 0x2a2a32);
    p.ellipse(5, 6, 2, 2, 0x5a5a66);
    p.rect(5, 0, 2, 3, 0xa0763f);
    p.px(7, 0, 0xff9f1c);
    const spr = new PixiSprite(painterTexture(p));
    spr.anchor.set(0.5, 1);
    this.actorLayer.addChild(spr);
    this.bombs.push({ sprite: spr, x, z, y: 80, vy: 30, timer: 70, damage });
    this.vfx.word(x, z, 90, 'BOMB!', 'crit');
  }

  private flameBreath(e: Enemy, facing: 1 | -1): void {
    this.vfx.word(e.x, e.z, 70, 'FIRE!', 'crit');
    for (let i = 1; i <= 5; i++) {
      const fx = e.x + facing * (18 + i * 16);
      const box: Box3D = { x: fx - 9, y: 0, z: e.z - 8, width: 18, height: 46, depth: 16 };
      this.vfx.hitSpark(fx, e.z, 24, true);
      if (!this.player.invulnerable() && overlaps(box, this.player.hurtbox())) {
        this.player.hurt(12, 90, 0, 16, false, e.x);
        this.camera.shake(2, 6);
      }
    }
  }

  private assignNearestFoe(): void {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.dying) continue;
      const d = Math.abs(e.x - this.player.x) + Math.abs(e.z - this.player.z) * 1.5;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    this.player.nearestFoe = best ? { x: best.x, z: best.z } : null;
  }

  private assignTokens(): void {
    let granted = 0;
    const sorted = [...this.enemies]
      .filter((e) => !e.dying && e.state !== 'DOWN' && e.state !== 'GETUP')
      .sort((a, b) => Math.abs(a.x - this.player.x) - Math.abs(b.x - this.player.x));
    for (const e of this.enemies) e.hasToken = false;
    for (const e of sorted) {
      if (e.isBoss) {
        e.hasToken = true;
        continue;
      }
      if (granted < 2) {
        e.hasToken = true;
        granted++;
      }
    }
  }

  private resolveCombat(audio: Audio): void {
    // player attack -> enemies
    const pBox = this.player.attackHitbox();
    const pAtk = this.player.activeAttack;
    if (pBox && pAtk) {
      for (const e of this.enemies) {
        if (e.dying || pAtk.hit.has(e.id)) continue;
        if (overlaps(pBox, e.hurtbox())) {
          pAtk.hit.add(e.id);
          const d = pAtk.data;
          const killed = e.hurt(d.damage, d.knockbackX, d.knockbackY, d.hitstun, d.knockdown, this.player.x);
          this.emit({
            type: 'vfx-hit',
            x: e.x,
            z: e.z,
            y: e.y + 26,
            heavy: Boolean(d.heavy),
          });
          this.vfx.hitSpark(this.player.x + this.player.facing * 26, e.z, e.y + 30, Boolean(d.heavy));
          if (d.heavy) {
            this.vfx.slashArc(this.player.x, e.z, e.y + 24, this.player.facing, 34, 0xffe9a0);
            this.camera.shake(2.6, 8);
          } else {
            this.camera.shake(1.2, 4);
          }
          this.player.onHitLanded(d.damage);
          if (d.headshot) void 0;
          if (killed) {
            this.vfx.word(e.x, e.z, 44, e.isBoss ? 'DOWN!' : 'K.O.', 'crit');
            audio.play('crash');
          } else {
            audio.play(d.heavy ? 'hitHeavy' : 'hit');
            this.vfx.word(e.x, e.z, 40, `${d.damage}`, 'hit');
          }
          this.hitstop = Math.max(this.hitstop, d.hitstop);
        }
      }
      // break props with the player's weapon
      for (const p of this.stage.props) {
        if (p.broken) continue;
        const box: Box3D = { x: p.x - p.w * 0.5, y: 0, z: p.z - 10, width: p.w, height: p.h, depth: 20 };
        if (overlaps(pBox, box)) {
          this.breakProp(p, audio);
        }
      }
    }

    // enemies -> player
    for (const e of this.enemies) {
      const box = e.attackHitbox();
      const atk = e.activeAttack;
      if (!box || !atk) continue;
      if (atk.hit.has(this.player.id)) continue;
      if (overlaps(box, this.player.hurtbox())) {
        atk.hit.add(this.player.id);
        const d = atk.data;
        const hit = this.player.hurt(d.damage, d.knockbackX, d.knockbackY, d.hitstun, d.knockdown, e.x);
        if (hit) {
          this.hitstop = Math.max(this.hitstop, d.hitstop);
          this.vfx.hitSpark(this.player.x, this.player.z, this.player.y + 30, Boolean(d.heavy));
          this.vfx.word(this.player.x, this.player.z, 46, `-${d.damage}`, 'hit');
          this.camera.shake(d.heavy ? 3.4 : 1.8, 8);
          if (this.player.hp <= 0) audio.play('death');
          else audio.play('hit');
        }
      }
    }

    // thrown enemies bowl over their friends
    for (const body of this.enemies) {
      if (!body.isThrownBody || body.y <= 1) continue;
      for (const other of this.enemies) {
        if (other === body || other.dying) continue;
        if (overlaps(body.hurtbox(), other.hurtbox())) {
          other.hurt(12, 140, 130, 16, true, body.x);
          this.vfx.hitSpark(other.x, other.z, other.y + 26, true);
          this.vfx.word(other.x, other.z, 42, '12', 'hit');
          audio.play('hit');
          this.camera.shake(2, 6);
        }
      }
    }
  }

  private breakProp(p: PropSprite, audio: Audio): void {
    p.hp--;
    this.camera.shake(1.6, 5);
    audio.play('crate');
    this.vfx.hitSpark(p.x, p.z, p.h * 0.6, false);
    if (p.hp > 0) return;
    p.broken = true;
    p.sprite.visible = false;
    this.vfx.dust(p.x, p.z);
    if (p.drop) {
      const art = drawPickup(p.drop, 0);
      const spr = new PixiSprite(painterTexture(art));
      spr.anchor.set(0.5, 1);
      spr.x = p.x;
      spr.y = p.z;
      spr.zIndex = p.z;
      this.actorLayer.addChild(spr);
      this.drops.push({ kind: p.drop, sprite: spr, x: p.x, z: p.z, y: 20, vy: 90, life: 60 * 20, taken: false });
    }
    this.player.score += 50;
  }

  private updateDrops(dt: number, audio: Audio): void {
    for (const d of this.drops) {
      if (d.taken) continue;
      d.life--;
      if (d.y > 0) {
        d.y += d.vy * dt;
        d.vy -= 420 * dt;
        if (d.y <= 0) {
          d.y = 0;
          d.vy = 0;
        }
      }
      d.sprite.x = d.x;
      d.sprite.y = d.z - d.y;
      const bob = d.y === 0 ? Math.sin(this.time * 5) * 1.5 : 0;
      d.sprite.y += bob;
      const dx = Math.abs(d.x - this.player.x);
      const dz = Math.abs(d.z - this.player.z);
      if (dx < 16 && dz < 14) {
        d.taken = true;
        this.actorLayer.removeChild(d.sprite);
        audio.play('pickup');
        if (d.kind === 'meat') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 34);
          this.vfx.word(this.player.x, this.player.z, 52, 'RECOVER', 'hit');
        } else if (d.kind === 'chicken') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 64);
          this.vfx.word(this.player.x, this.player.z, 52, 'FULL POWER', 'hit');
        } else if (d.kind === 'jar') {
          this.player.addMusou(40);
          this.vfx.word(this.player.x, this.player.z, 52, 'MUSOU+', 'hit');
        } else if (d.kind === 'sword') {
          this.player.weaponPickup = 'sword';
          this.player.attackBonus = 6;
          this.player.reachBonus = 10;
          this.vfx.word(this.player.x, this.player.z, 52, 'QINGGANG!', 'crit');
        } else if (d.kind === 'axe') {
          this.player.weaponPickup = 'axe';
          this.player.attackBonus = 4;
          this.player.reachBonus = 4;
          this.vfx.word(this.player.x, this.player.z, 52, 'AXE!', 'crit');
        }
        this.player.score += 100;
      }
      if (d.life <= 0) d.taken = true;
    }
    this.drops = this.drops.filter((d) => !d.taken);
  }

  private updateHorses(audio: Audio): void {
    if (this.player.isMounted || this.player.dying) return;
    if (this.player.state !== 'IDLE' && this.player.state !== 'WALK') return;
    for (const h of this.stage.horses) {
      if (h.used) continue;
      if (Math.abs(h.x - this.player.x) < 16 && Math.abs(h.z - this.player.z) < 12) {
        h.used = true;
        h.sprite.visible = false;
        this.player.mountHorse();
        audio.play('pickup');
        this.vfx.word(this.player.x, this.player.z, 60, 'ON HORSE!', 'crit');
      }
    }
  }

  private updateGrabs(dt: number, audio: Audio): void {
    const p = this.player;
    const holding = Boolean(p.grabbedTarget);
    if (!holding && (p.isMounted || p.dying)) return;
    if (!holding && p.state !== 'IDLE' && p.state !== 'WALK') return;
    for (const e of this.enemies) {
      if (e.dying || e.state === 'DOWN' || e.isBoss) continue;
      const dx = (e.x - p.x) * p.facing;
      const dz = Math.abs(e.z - p.z);
      if (dx > 2 && dx < 20 && dz < 10) {
        p.grabbedTarget = e.id;
        e.grabbedBy = p.id;
        e.activeAttack = null;
        e.setState('HURT');
        p.registerGrab();
        audio.play('hit');
        break;
      }
    }

    // hold the grabbed body in front of the player
    const target = p.grabbedTarget ? this.enemies.find((e) => e.id === p.grabbedTarget) : null;
    if (target) {
      target.x = p.x + p.facing * 16;
      target.z = p.z;
      target.facing = p.facing === 1 ? -1 : 1;
      target.y = 12;
      if (p.state === 'THROW' && p.stateTimer > 6) {
        audio.play('throw');
        const dir = p.facing;
        target.grabbedBy = null;
        p.grabbedTarget = null;
        target.launchAsBody(dir, 260, 190);
        target.hurt(this.player.hero.damage * 1.6, 260, 190, 20, true, p.x);
        p.score += 200;
        this.vfx.hitSpark(target.x, target.z, 30, true);
        this.camera.shake(2.4, 8);
        this.vfx.word(target.x, target.z, 50, 'THROW!', 'crit');
      }
    } else if (p.state === 'GRAB' || p.state === 'GRAB_HIT') {
      p.grabbedTarget = null;
      p.setState('IDLE');
    }
    void dt;
  }

  private updateBombs(dt: number): void {
    for (const b of this.bombs) {
      b.timer--;
      if (b.y > 0) {
        b.y += b.vy * dt;
        b.vy -= 260 * dt;
        if (b.y < 0) b.y = 0;
      }
      b.sprite.x = b.x;
      b.sprite.y = b.z - b.y;
      b.sprite.zIndex = b.z + 2;
      if (b.timer <= 0) {
        b.timer = 9999;
        this.vfx.hitSpark(b.x, b.z, 8, true);
        this.vfx.dust(b.x, b.z);
        this.camera.shake(3, 10);
        for (let i = 0; i < 3; i++) {
          this.vfx.hitSpark(b.x + (Math.random() * 40 - 20), b.z + (Math.random() * 16 - 8), 20, true);
        }
        const box: Box3D = { x: b.x - 26, y: 0, z: b.z - 14, width: 52, height: 40, depth: 28 };
        if (!this.player.invulnerable() && overlaps(box, this.player.hurtbox())) {
          this.player.hurt(b.damage, 150, 0, 18, true, b.x);
          this.camera.shake(3, 12);
        }
        this.actorLayer.removeChild(b.sprite);
      }
    }
    this.bombs = this.bombs.filter((b) => b.timer < 9999);
  }

  private updateArrows(dt: number): void {
    for (const a of this.arrows) {
      a.life--;
      a.x += a.vx * dt;
      a.sprite.x = a.x;
      a.sprite.y = a.z - a.y;
      const box: Box3D = { x: a.x - 5, y: a.y - 3, z: a.z - 5, width: 10, height: 8, depth: 10 };
      if (a.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dying) continue;
          if (overlaps(box, e.hurtbox())) {
            e.hurt(a.damage, 60, 0, 12, false, a.x);
            this.vfx.hitSpark(e.x, e.z, e.y + 26, false);
            this.vfx.word(e.x, e.z, 40, `${a.damage}`, 'hit');
            a.life = 0;
            break;
          }
        }
      } else if (!this.player.invulnerable() && overlaps(box, this.player.hurtbox())) {
        this.player.hurt(a.damage, 50, 0, 12, false, a.x);
        this.vfx.hitSpark(this.player.x, this.player.z, this.player.y + 28, false);
        a.life = 0;
      }
      if (a.life <= 0) {
        this.actorLayer.removeChild(a.sprite);
      }
    }
    this.arrows = this.arrows.filter((a) => a.life > 0);
  }

  public fireArrow(fromPlayer: boolean, x: number, y: number, z: number, facing: 1 | -1, damage: number): void {
    const art = arrowPainter(facing);
    const spr = new PixiSprite(painterTexture(art));
    spr.anchor.set(0.5, 0.5);
    spr.x = x;
    spr.y = z - y;
    spr.zIndex = z + 1;
    this.actorLayer.addChild(spr);
    this.arrows.push({ sprite: spr, x, y, z, vx: facing * (fromPlayer ? 250 : 190), fromPlayer, life: 130, damage });
  }

  private updateFinale(audio: Audio): void {
    if (!this.finaleActive) return;
    if (this.finaleDelay > 0) {
      this.finaleDelay--;
      if (this.finaleDelay === 0) {
        const f = this.script.finale!;
        const boss = this.addEnemy(f.kind, this.camera.x + VIEW_WIDTH + 30, 176);
        boss.name = f.name;
        boss.cnName = f.cn;
        boss.hp = f.hp;
        boss.maxHp = f.hp;
        this.boss = boss;
        this.finaleTimer = f.timeLimit;
        this.emit({ type: 'finale-appear', enemy: boss });
        audio.play('roar');
        audio.startMusic('boss');
        for (let i = 0; i < f.guards; i++) {
          this.addEnemy('soldier', this.camera.x + VIEW_WIDTH + 10 + i * 26, Z_MIN + 12 + i * 16);
        }
      }
      return;
    }
    if (this.finaleTimer > 0 && this.boss) {
      this.finaleTimer--;
      if (this.finaleTimer === 0) {
        this.escaped = true;
        this.boss.dying = true;
        this.boss.hp = 1;
        this.emit({ type: 'boss-escape' });
        audio.stopMusic();
      }
    }
  }

  private updateWaves(audio: Audio): void {
    const p = this.player;
    if (p.dying) return;
    const aliveEnemies = this.enemies.some((e) => !e.dying);
    const camX = this.camera.x;

    if (!this.waveLock) {
      // check for next wave trigger
      const wave = this.script.waves[this.waveIndex];
      if (wave && camX >= wave.lockAt) {
        this.spawnWave(wave.enemies);
        this.camera.lock(wave.lockAt + 20, Math.min(this.script.width, wave.lockAt + VIEW_WIDTH + 40));
        this.waveLock = true;
        this.lockTimer = 0;
        this.emit({ type: 'wave-start', index: this.waveIndex });
        audio.play('go');
        return;
      }
      // boss
      if (this.waveIndex >= this.script.waves.length && !this.bossSpawned && camX >= this.script.width - VIEW_WIDTH - 40) {
        this.spawnBoss();
      }
      return;
    }

    this.lockTimer++;
    // anti soft-lock: after a while, whoever is left is pulled back into the fray
    if (this.lockTimer > 420) {
      for (const e of this.enemies) {
        if (e.dying) continue;
        if (Math.abs(e.x - p.x) > 120) {
          e.x = p.x + (Math.random() > 0.5 ? 90 : -90);
          e.z = p.z;
        }
      }
    }

    if (!aliveEnemies) {
      this.lockTimer = 0;
      this.waveLock = false;
      this.waveIndex++;
      this.goTimer = 150;
      if (!this.bossSpawned && this.waveIndex >= this.script.waves.length) {
        this.goTimer = 90;
      }
      this.camera.unlock();
      this.emit({ type: 'go' });
      audio.play('go');
    }
  }

  private spawnWave(list: { kind: EnemyKind; count: number }[]): void {
    let offset = 0;
    const cam = this.camera;
    const left = Math.max(0, cam.x + 20);
    const right = Math.min(this.script.width - 20, cam.x + VIEW_WIDTH - 20);
    for (const group of list) {
      for (let i = 0; i < group.count; i++) {
        const fromRight = Math.random() > 0.4;
        const x = Math.max(left, Math.min(right, (fromRight ? right - offset : left + offset)));
        const z = Z_MIN + 10 + Math.random() * (Z_MAX - Z_MIN - 20);
        offset += 26;
        this.addEnemy(group.kind, x, z);
      }
    }
  }

  public addEnemy(kind: EnemyKind, x: number, z: number): Enemy {
    const e = new Enemy(kind, x, z, `enemy:${kind}`);
    e.attachSprite();
    e.onShoot = () => {
      this.fireArrow(false, e.x + e.facing * 14, 26, e.z, e.facing, 9);
    };
    this.actorLayer.addChild(e.view);
    this.actorLayer.addChild(e.shadow);
    this.enemies.push(e);
    return e;
  }

  private spawnBoss(): void {
    const def = this.script.boss;
    const boss = this.addEnemy(def.kind, this.camera.x + VIEW_WIDTH + 30, 176);
    boss.name = def.name;
    boss.cnName = def.cn;
    boss.hp = def.hp;
    boss.maxHp = def.hp;
    this.boss = boss;
    this.bossSpawned = true;
    this.camera.lock(this.script.width - VIEW_WIDTH - 30, this.script.width);
    this.emit({ type: 'boss-appear', enemy: boss });
    // guards
    for (let i = 0; i < this.script.boss.guards; i++) {
      const z = Z_MIN + 10 + Math.random() * (Z_MAX - Z_MIN - 20);
      this.addEnemy(i % 2 === 0 ? 'soldier' : 'spearman', this.camera.x + VIEW_WIDTH + 20 + i * 24, z);
    }
  }

  /** Dev hook: teleport to the end of the stage and trigger the boss. */
  public skipToBoss(): void {
    if (!this.script) return;
    this.waveIndex = this.script.waves.length;
    this.waveLock = false;
    this.camera.x = Math.max(0, this.script.width - VIEW_WIDTH);
    if (this.player) {
      this.player.x = this.camera.x + 60;
      this.player.z = 176;
    }
    if (!this.bossSpawned) this.spawnBoss();
  }

  private syncLayers(): void {
    scrollStage(this.stage, this.camera.x);
    this.root.y = this.camera.renderY;
    this.root.x = this.camera.renderX;
    this.root.pivot.set(0, 0);
  }

  private emit(ev: WorldEvent): void {
    this.events.push(ev);
  }

  public takeEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  public bossRatio(): number {
    if (!this.boss) return 0;
    return this.boss.hp / this.boss.maxHp;
  }


}


function arrowPainter(facing: 1 | -1): Painter {
  const p = new Painter(22, 8);
  p.rect(3, 3, 13, 2, 0xa0763f);
  p.rect(3, 2, 13, 1, 0xd0a878);
  p.poly([[16, 0], [22, 4], [16, 8]], 0xd8e2ee);
  p.rect(0, 1, 4, 6, 0xc8382f);
  p.rect(0, 1, 1, 6, 0x8a1f1b);
  return facing === -1 ? p.mirrorX() : p;
}
