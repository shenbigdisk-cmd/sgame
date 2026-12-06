import { Graphics } from 'pixi.js';
import { drawCrateSprite } from '../graphics/ProceduralSprites';
import { Entity } from './Entity';
import { PickupKind } from './Pickup';

export class Crate extends Entity {
  private gfx = new Graphics();
  public hp = 2;
  public readonly drop: PickupKind;
  public hitFlash = 0;

  constructor(x: number, z: number, drop: PickupKind) {
    super('crate');
    this.x = x;
    this.z = z;
    this.drop = drop;
    this.hurtboxWidth = 28;
    this.hurtboxHeight = 28;
    this.hurtboxDepth = 24;
    this.buildShadow(15, 5);
    this.container.addChild(this.gfx);
    drawCrateSprite(this.gfx, false);
  }

  public takeDamage(): boolean {
    this.hp--;
    this.hitFlash = 6;
    drawCrateSprite(this.gfx, this.hp <= 1);
    if (this.hp <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  public update(): void {
    if (this.hitFlash > 0) {
      this.hitFlash--;
      this.gfx.alpha = this.hitFlash % 2 === 0 ? 0.5 : 1;
    } else {
      this.gfx.alpha = 1;
    }
    this.syncTransform();
  }
}
