import { Graphics } from 'pixi.js';
import { drawHorseSprite } from '../graphics/ProceduralSprites';
import { Entity } from './Entity';

export class Horse extends Entity {
  private gfx = new Graphics();
  private animTime = 0;
  public mountCooldown = 0;

  constructor(x: number, z: number) {
    super('horse');
    this.x = x;
    this.z = z;
    this.hurtboxWidth = 36;
    this.hurtboxHeight = 36;
    this.hurtboxDepth = 24;
    this.buildShadow(18, 6);
    this.container.addChild(this.gfx);
    drawHorseSprite(this.gfx, 0);
  }

  public update(dt: number): void {
    this.animTime += dt;
    if (this.mountCooldown > 0) this.mountCooldown--;
    drawHorseSprite(this.gfx, this.animTime);
    this.syncTransform();
  }
}
