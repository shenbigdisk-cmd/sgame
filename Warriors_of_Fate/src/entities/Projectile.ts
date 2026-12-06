import { Graphics } from 'pixi.js';
import { Box3D } from '../core/types';
import { Entity } from './Entity';

export class Projectile extends Entity {
  private gfx = new Graphics();
  public readonly damage: number;
  public readonly fromPlayer: boolean;
  private life = 0;
  private readonly maxLife = 120;

  constructor(x: number, y: number, z: number, facing: 1 | -1, damage: number, fromPlayer = false, vz = 0) {
    super('proj');
    this.x = x;
    this.y = y;
    this.z = z;
    this.facing = facing;
    this.vx = facing * (fromPlayer ? 320 : 260);
    this.vz = vz;
    this.damage = damage;
    this.fromPlayer = fromPlayer;
    this.hurtboxWidth = 16;
    this.hurtboxHeight = 10;
    this.hurtboxDepth = 16;
    this.buildShadow(6, 2);

    // Draw arrow
    this.gfx.rect(-8, -1, 14, 2);
    this.gfx.fill(0xd4ac0d);
    this.gfx.poly([6, -3, 12, 0, 6, 3]);
    this.gfx.fill(0xecf0f1);
    this.gfx.rect(-10, -3, 3, 6);
    this.gfx.fill(0xe74c3c);
    this.container.addChild(this.gfx);
  }

  public getHitbox(): Box3D {
    return this.getHurtbox();
  }

  public update(dt: number): void {
    this.life++;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.life >= this.maxLife) {
      this.dead = true;
    }
    this.syncTransform();
  }
}
