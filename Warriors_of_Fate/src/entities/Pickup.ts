import { Graphics } from 'pixi.js';
import { drawPickupSprite } from '../graphics/ProceduralSprites';
import { Entity } from './Entity';

export type PickupKind = 'bun' | 'chicken' | 'sword';

export class Pickup extends Entity {
  private gfx = new Graphics();
  public readonly kind: PickupKind;
  private animTime = 0;

  constructor(x: number, z: number, kind: PickupKind) {
    super('pickup');
    this.x = x;
    this.z = z;
    this.y = 14;
    this.vy = 140;
    this.kind = kind;
    this.hurtboxWidth = 22;
    this.hurtboxHeight = 24;
    this.hurtboxDepth = 24;
    this.buildShadow(10, 4);
    this.container.addChild(this.gfx);
  }

  public update(dt: number): void {
    this.animTime += dt;
    this.applyPhysics(dt);
    drawPickupSprite(this.gfx, this.kind, this.animTime);
    this.syncTransform();
  }
}
