import { Container, Graphics } from 'pixi.js';
import { AudioManager } from '../core/AudioManager';
import { Camera } from '../core/Camera';
import { InputManager } from '../core/InputManager';
import { Box3D, HeroId, VIEW_WIDTH } from '../core/types';
import { Crate } from '../entities/Crate';
import { Enemy } from '../entities/Enemy';
import { Horse } from '../entities/Horse';
import { Pickup } from '../entities/Pickup';
import { Player, ThrowEvent } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { AIDirector } from '../systems/AIDirector';
import { boxesOverlap3D } from '../systems/CombatSystem';
import { VFXSystem } from '../systems/VFXSystem';
import {
  buildStage1Background,
  STAGE_1_CRATES,
  STAGE_1_HORSE_SPAWN,
  STAGE_1_WIDTH,
} from './StageData';
import { WaveManager } from './WaveManager';

export class World {
  public root = new Container();
  private skyLayer: Container;
  private farLayer: Container;
  private midLayer: Container;
  private groundLayer: Container;
  private entityLayer = new Container();
  private debugLayer = new Graphics();

  public player!: Player;
  public enemies: Enemy[] = [];
  public horses: Horse[] = [];
  public crates: Crate[] = [];
  public pickups: Pickup[] = [];
  public projectiles: Projectile[] = [];

  public vfx = new VFXSystem();
  public aiDirector = new AIDirector();
  public waveManager = new WaveManager();

  public debugMode = false;
  public onHitstop: ((frames: number) => void) | null = null;

  constructor() {
    const bg = buildStage1Background();
    this.skyLayer = bg.skyLayer;
    this.farLayer = bg.farLayer;
    this.midLayer = bg.midLayer;
    this.groundLayer = bg.groundLayer;

    this.entityLayer.sortableChildren = true;

    this.root.addChild(this.skyLayer);
    this.root.addChild(this.farLayer);
    this.root.addChild(this.midLayer);
    this.root.addChild(this.groundLayer);
    this.root.addChild(this.entityLayer);
    this.root.addChild(this.vfx.container);
    this.root.addChild(this.debugLayer);
  }

  public initStage(heroId: HeroId, camera: Camera): void {
    this.clearEntities();
    camera.reset(STAGE_1_WIDTH);
    this.waveManager.reset();

    this.player = new Player(heroId);
    this.player.x = 120;
    this.player.z = 265;
    this.player.onThrowEnemy = (ev) => this.handleThrowEnemy(ev);
    this.player.onDismount = (x, z, facing) => {
      const horse = new Horse(x - facing * 12, z);
      horse.facing = facing;
      horse.mountCooldown = 45;
      this.addHorse(horse);
    };
    this.player.onFireArrow = (x, y, z, facing, damage, vz = 0) => {
      const arrow = new Projectile(x, y, z, facing, damage, true, vz);
      this.projectiles.push(arrow);
      this.addEntityVisuals(arrow);
    };
    this.addEntityVisuals(this.player);

    // Spawn Crates
    for (const c of STAGE_1_CRATES) {
      const crate = new Crate(c.x, c.z, c.drop);
      this.crates.push(crate);
      this.addEntityVisuals(crate);
    }

    // Spawn Warhorse
    const horse = new Horse(STAGE_1_HORSE_SPAWN.x, STAGE_1_HORSE_SPAWN.z);
    this.addHorse(horse);
  }

  private addHorse(horse: Horse): void {
    this.horses.push(horse);
    this.addEntityVisuals(horse);
  }

  private addEnemy = (enemy: Enemy): void => {
    enemy.onFireArrow = (x, y, z, facing) => {
      const arrow = new Projectile(x, y, z, facing, 11, false);
      this.projectiles.push(arrow);
      this.addEntityVisuals(arrow);
    };
    this.enemies.push(enemy);
    this.addEntityVisuals(enemy);
  };

  private addEntityVisuals(ent: { container: Container; shadow: Graphics }): void {
    this.entityLayer.addChild(ent.shadow);
    this.entityLayer.addChild(ent.container);
  }

  private removeEntityVisuals(ent: { container: Container; shadow: Graphics }): void {
    this.entityLayer.removeChild(ent.shadow);
    this.entityLayer.removeChild(ent.container);
  }

  private clearEntities(): void {
    this.entityLayer.removeChildren();
    this.vfx.clear();
    this.enemies = [];
    this.horses = [];
    this.crates = [];
    this.pickups = [];
    this.projectiles = [];
  }

  public update(dt: number, input: InputManager, camera: Camera, audio: AudioManager): void {
    if (input.justPressed('debug')) {
      this.debugMode = !this.debugMode;
      if (!this.debugMode) this.debugLayer.clear();
    }

    // 1. Wave Manager
    this.waveManager.update(camera, this.enemies, audio, this.addEnemy);

    // 2. Player Update
    this.player.updatePlayer(dt, input, audio, this.vfx, camera.minBoundX, camera.maxBoundX);

    // 3. AI Director & Enemies
    this.aiDirector.update(this.enemies, this.player.x, this.player.z);
    for (const enemy of this.enemies) {
      enemy.updateEnemy(
        dt,
        this.player.x,
        this.player.z,
        camera.x,
        camera.x + VIEW_WIDTH,
        audio
      );
      if (enemy.isGrabbed && this.player.grabbedEnemyId === enemy.id) {
        enemy.x = this.player.x + this.player.facing * 20;
        enemy.z = this.player.z;
        enemy.facing = this.player.facing === 1 ? -1 : 1;
        enemy.syncTransform();
      }
    }

    // 4. Proximity Grab Check
    this.checkProximityGrab();

    // 5. Horse Mounting Check
    if (!this.player.isMounted && (this.player.state === 'IDLE' || this.player.state === 'WALK')) {
      for (const horse of this.horses) {
        if (horse.dead || horse.mountCooldown > 0) continue;
        if (Math.abs(this.player.x - horse.x) < 26 && Math.abs(this.player.z - horse.z) < 18) {
          horse.dead = true;
          this.player.isMounted = true;
          this.player.setState('MOUNTED_IDLE');
          audio.playHorseMount();
          this.vfx.spawnDust(this.player.x, this.player.z);
          this.vfx.spawnFloatingNumber(this.player.x, 30, this.player.z, 'MOUNTED!', 'heal');
          break;
        }
      }
    }

    // 6. Combat Resolution
    this.resolveCombat(camera, audio);

    // 7. Update Horses, Crates, Pickups, Projectiles
    for (const h of this.horses) h.update(dt);
    for (const c of this.crates) c.update();
    for (const p of this.pickups) {
      p.update(dt);
      if (boxesOverlap3D(this.player.getHurtbox(), p.getHurtbox())) {
        this.collectPickup(p, audio);
      }
    }
    for (const proj of this.projectiles) {
      proj.update(dt);
      if (!proj.fromPlayer && !proj.dead && boxesOverlap3D(proj.getHitbox(), this.player.getHurtbox())) {
        if (!this.player.isInvulnerable()) {
          this.player.takeHit(proj.damage, 60, 0, 12, false, proj.x - proj.facing * 20);
          audio.playHit(false);
          this.vfx.spawnHitSpark(this.player.x, this.player.y + 18, this.player.z, false);
          proj.dead = true;
        }
      } else if (proj.fromPlayer && !proj.dead) {
        for (const e of this.enemies) {
          if (e.dead || e.state === 'DEAD') continue;
          if (boxesOverlap3D(proj.getHitbox(), e.getHurtbox())) {
            e.takeHit(proj.damage, 45, 0, 14, false, proj.x - proj.facing * 20);
            this.player.registerHitLanded(false);
            this.player.score += 25;
            audio.playHit(false);
            this.vfx.spawnHitSpark(e.x, e.y + 18, e.z, false);
            this.vfx.spawnFloatingNumber(e.x, e.y + 24, e.z, `${proj.damage}`, 'normal');
            proj.dead = true;
            break;
          }
        }
        if (!proj.dead) {
          for (const crate of this.crates) {
            if (!crate.dead && boxesOverlap3D(proj.getHitbox(), crate.getHurtbox())) {
              const broken = crate.takeDamage();
              audio.playCrateBreak();
              this.vfx.spawnHitSpark(crate.x, 12, crate.z, false);
              if (broken) {
                const pickup = new Pickup(crate.x, crate.z, crate.drop);
                this.pickups.push(pickup);
                this.addEntityVisuals(pickup);
              }
              proj.dead = true;
              break;
            }
          }
        }
      }
    }

    // 8. VFX & Cleanup
    this.vfx.update(dt);
    this.cleanupDead();

    // 9. Camera & Parallax Sync
    camera.update(this.player.x);
    this.applyCameraAndParallax(camera);

    // 10. Debug Overlay
    if (this.debugMode) {
      this.drawDebugBoxes();
    }
  }

  private checkProximityGrab(): void {
    if (
      this.player.isMounted ||
      this.player.grabbedEnemyId ||
      (this.player.state !== 'WALK' && this.player.state !== 'IDLE')
    ) {
      return;
    }

    for (const e of this.enemies) {
      if (
        e.dead ||
        e.archetype === 'boss' ||
        e.state === 'KNOCKDOWN' ||
        e.state === 'GETUP' ||
        e.state === 'DEAD' ||
        e.state === 'ATTACK_1'
      ) {
        continue;
      }
      const dx = (e.x - this.player.x) * this.player.facing;
      const dz = Math.abs(e.z - this.player.z);
      if (dx > 4 && dx < 24 && dz < 14 && this.player.y === 0 && e.y === 0) {
        this.player.grabbedEnemyId = e.id;
        this.player.setState('GRAB_HOLD');
        e.isGrabbed = true;
        e.clearAttack();
        break;
      }
    }
  }

  private handleThrowEnemy(ev: ThrowEvent): void {
    const target = this.enemies.find((e) => e.id === ev.targetId);
    if (!target) return;
    target.isGrabbed = false;
    target.isThrownProjectile = true;
    const dmg = ev.isPiledriver ? 38 : 26;
    target.takeHit(dmg, ev.dir * 250, ev.isPiledriver ? 250 : 200, 22, true, this.player.x);
    target.x = this.player.x + ev.dir * 22;
    this.player.registerHitLanded(true);
    this.player.score += 150;
    this.vfx.spawnHitSpark(target.x, target.y + 12, target.z, true);
    this.vfx.spawnFloatingNumber(target.x, target.y + 18, target.z, `${dmg}`, 'crit');
    this.onHitstop?.(4);
  }

  private resolveCombat(camera: Camera, audio: AudioManager): void {
    // Player Hitbox vs Enemies & Crates
    const pHitbox = this.player.getActiveHitbox();
    const pAtk = this.player.activeAttack;
    if (pHitbox && pAtk) {
      for (const e of this.enemies) {
        if (e.dead || e.state === 'DEAD' || pAtk.hitEntities.has(e.id)) continue;
        if (boxesOverlap3D(pHitbox, e.getHurtbox())) {
          pAtk.hitEntities.add(e.id);
          e.isGrabbed = false;
          const d = pAtk.data;
          e.takeHit(
            d.damage,
            d.knockbackX,
            d.knockbackY,
            d.hitstunFrames,
            d.knockdown,
            this.player.x
          );
          if (e.hp <= 0) {
            this.player.score += e.archetype === 'boss' ? 1500 : e.archetype === 'heavy' ? 250 : 100;
            if (e.archetype === 'boss') {
              camera.pulseZoom(1.08);
            }
          } else {
            this.player.score += 25;
          }
          this.player.registerHitLanded(Boolean(d.isHeavy));
          audio.playHit(Boolean(d.isHeavy));
          this.vfx.spawnHitSpark(e.x, e.y + 16, e.z, Boolean(d.isHeavy));
          this.vfx.spawnFloatingNumber(
            e.x,
            e.y + 22,
            e.z,
            `${d.damage}`,
            d.isHeavy ? 'crit' : 'normal'
          );
          if (d.hitstopFrames > 0) {
            this.onHitstop?.(d.hitstopFrames);
          }
          camera.shake(d.isHeavy ? 5 : 2.5, d.isHeavy ? 9 : 5);
        }
      }

      // Check Crates
      for (const crate of this.crates) {
        if (crate.dead || pAtk.hitEntities.has(crate.id)) continue;
        if (boxesOverlap3D(pHitbox, crate.getHurtbox())) {
          pAtk.hitEntities.add(crate.id);
          const broken = crate.takeDamage();
          audio.playCrateBreak();
          this.vfx.spawnHitSpark(crate.x, 12, crate.z, false);
          if (broken) {
            this.vfx.spawnDust(crate.x, crate.z);
            const pickup = new Pickup(crate.x, crate.z, crate.drop);
            this.pickups.push(pickup);
            this.addEntityVisuals(pickup);
          }
        }
      }
    }

    // Thrown Enemy bowling into other enemies!
    for (const thrown of this.enemies) {
      if (!thrown.isThrownProjectile || thrown.dead) continue;
      for (const other of this.enemies) {
        if (other.id === thrown.id || other.dead || other.isInvulnerable()) continue;
        if (boxesOverlap3D(thrown.getHurtbox(), other.getHurtbox())) {
          other.takeHit(20, 150, 150, 16, true, thrown.x);
          audio.playHit(true);
          this.vfx.spawnHitSpark(other.x, 16, other.z, true);
          this.vfx.spawnFloatingNumber(other.x, 22, other.z, '20', 'crit');
          this.player.registerHitLanded(true);
        }
      }
    }

    // Enemy Hitboxes vs Player
    for (const e of this.enemies) {
      if (e.dead) continue;
      const eHitbox = e.getActiveHitbox();
      const eAtk = e.activeAttack;
      if (eHitbox && eAtk && !eAtk.hitEntities.has(this.player.id)) {
        if (boxesOverlap3D(eHitbox, this.player.getHurtbox())) {
          eAtk.hitEntities.add(this.player.id);
          if (this.player.state === 'DODGE') {
            this.player.addMusou(15);
            this.player.score += 100;
            audio.playGoChime();
            this.vfx.spawnFloatingNumber(this.player.x, this.player.y + 32, this.player.z, 'PERFECT DODGE!', 'heal');
            this.onHitstop?.(3);
          } else if (!this.player.isInvulnerable()) {
            const d = eAtk.data;
            this.player.takeHit(
              d.damage,
              d.knockbackX,
              d.knockbackY,
              d.hitstunFrames,
              d.knockdown,
              e.x
            );
            audio.playHit(Boolean(d.isHeavy));
            this.vfx.spawnHitSpark(this.player.x, this.player.y + 18, this.player.z, Boolean(d.isHeavy));
            this.vfx.spawnFloatingNumber(this.player.x, this.player.y + 24, this.player.z, `-${d.damage}`, 'crit');
            camera.shake(4, 7);
          }
        }
      }
    }
  }

  private collectPickup(p: Pickup, audio: AudioManager): void {
    p.dead = true;
    audio.playPickup();
    this.player.score += 200;
    if (p.kind === 'bun') {
      const heal = 35;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.vfx.spawnFloatingNumber(this.player.x, 30, this.player.z, `+${heal} HP`, 'heal');
    } else if (p.kind === 'chicken') {
      const heal = 70;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.vfx.spawnFloatingNumber(this.player.x, 30, this.player.z, `+${heal} HP`, 'heal');
    } else if (p.kind === 'sword') {
      this.player.hasWeapon = true;
      this.player.weaponDurability = 28;
      this.vfx.spawnFloatingNumber(this.player.x, 32, this.player.z, 'QINGGANG SWORD!', 'heal');
    }
  }

  private cleanupDead(): void {
    this.enemies = this.enemies.filter((e) => {
      if (e.dead) {
        if (this.player.grabbedEnemyId === e.id) this.player.grabbedEnemyId = null;
        this.removeEntityVisuals(e);
        return false;
      }
      return true;
    });
    this.horses = this.horses.filter((h) => {
      if (h.dead) {
        this.removeEntityVisuals(h);
        return false;
      }
      return true;
    });
    this.crates = this.crates.filter((c) => {
      if (c.dead) {
        this.removeEntityVisuals(c);
        return false;
      }
      return true;
    });
    this.pickups = this.pickups.filter((p) => {
      if (p.dead) {
        this.removeEntityVisuals(p);
        return false;
      }
      return true;
    });
    this.projectiles = this.projectiles.filter((pr) => {
      if (pr.dead) {
        this.removeEntityVisuals(pr);
        return false;
      }
      return true;
    });
  }

  private applyCameraAndParallax(camera: Camera): void {
    const rx = camera.getRenderX();
    const ry = camera.getRenderY();

    this.skyLayer.x = Math.round(rx * 0.15);
    this.farLayer.x = Math.round(rx * 0.35);
    this.midLayer.x = Math.round(rx * 0.65);
    this.groundLayer.x = rx;
    this.entityLayer.x = rx;
    this.vfx.container.x = rx;
    this.debugLayer.x = rx;

    this.root.y = ry;

    const zoom = camera.getZoom();
    if (Math.abs(zoom - 1) > 0.002) {
      const c = camera.getCenterOffset();
      this.root.pivot.set(c.x, c.y);
      this.root.position.set(c.x, c.y + ry);
      this.root.scale.set(zoom);
    } else {
      this.root.pivot.set(0, 0);
      this.root.position.set(0, ry);
      this.root.scale.set(1);
    }
  }

  private drawDebugBoxes(): void {
    const g = this.debugLayer;
    g.clear();

    const drawBox = (box: Box3D, color: number) => {
      g.rect(box.x, box.z - box.y - box.height, box.width, box.height);
      g.stroke({ width: 1, color });
      // Ground Z-footprint
      g.rect(box.x, box.z, box.width, box.depth);
      g.stroke({ width: 1, color, alpha: 0.4 });
    };

    drawBox(this.player.getHurtbox(), 0x00ff00);
    const pHit = this.player.getActiveHitbox();
    if (pHit) drawBox(pHit, 0xff0000);

    for (const e of this.enemies) {
      drawBox(e.getHurtbox(), e.hasAttackToken ? 0xffff00 : 0x3498db);
      const eHit = e.getActiveHitbox();
      if (eHit) drawBox(eHit, 0xff00ff);
    }
  }

  public getActiveBoss(): Enemy | null {
    return this.enemies.find((e) => e.archetype === 'boss' && !e.dead && e.hp > 0) ?? null;
  }
}
