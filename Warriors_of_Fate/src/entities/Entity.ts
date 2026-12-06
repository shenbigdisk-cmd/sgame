import { Container, Graphics } from 'pixi.js';
import { Box3D, Facing, GRAVITY, Z_MAX, Z_MIN } from '../core/types';

let nextEntityId = 1;

export class Entity {
  public readonly id: string;
  public x = 0;
  public y = 0; // height above ground (>= 0)
  public z = 260; // depth lane
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public facing: Facing = 1;
  public dead = false;

  public hurtboxWidth = 24;
  public hurtboxHeight = 42;
  public hurtboxDepth = 22;

  public container = new Container();
  public shadow = new Graphics();

  constructor(prefix = 'ent') {
    this.id = `${prefix}_${nextEntityId++}`;
    this.buildShadow(14, 5);
  }

  protected buildShadow(rx: number, ry: number): void {
    this.shadow.clear();
    this.shadow.ellipse(0, 0, rx, ry);
    this.shadow.fill({ color: 0x000000, alpha: 0.42 });
  }

  public getHurtbox(): Box3D {
    return {
      x: this.x - this.hurtboxWidth * 0.5,
      y: this.y,
      z: this.z - this.hurtboxDepth * 0.5,
      width: this.hurtboxWidth,
      height: this.hurtboxHeight,
      depth: this.hurtboxDepth,
    };
  }

  public applyPhysics(dt: number): void {
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.y += this.vy * dt;

    if (this.y > 0 || this.vy > 0) {
      this.vy -= GRAVITY * dt;
    }

    if (this.y <= 0) {
      this.y = 0;
      if (this.vy < 0) {
        this.vy = 0;
      }
    }

    // Clamp Z lane
    if (this.z < Z_MIN) this.z = Z_MIN;
    if (this.z > Z_MAX) this.z = Z_MAX;
  }

  public syncTransform(): void {
    this.container.x = Math.round(this.x);
    this.container.y = Math.round(this.z - this.y);
    this.container.zIndex = Math.round(this.z);
    this.container.scale.x = this.facing;

    this.shadow.x = Math.round(this.x);
    this.shadow.y = Math.round(this.z);
    this.shadow.zIndex = Math.round(this.z) - 1;
    const s = Math.max(0.4, 1 - this.y / 160);
    this.shadow.scale.set(s);
  }
}
