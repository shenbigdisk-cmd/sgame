import { VIEW_WIDTH } from '../core/types';

export class Camera {
  public x = 0;
  public stageWidth = 2000;
  /** arena lock: the player may not walk past these world bounds */
  public lockMin = 0;
  public lockMax = 2000;
  public locked = false;

  private shakeT = 0;
  private shakeMag = 0;
  private zoom = 1;
  private targetZoom = 1;
  private offsetX = 0;
  private offsetY = 0;

  public reset(stageWidth: number): void {
    this.x = 0;
    this.stageWidth = stageWidth;
    this.lockMin = 0;
    this.lockMax = stageWidth;
    this.locked = false;
    this.shakeT = 0;
    this.shakeMag = 0;
    this.zoom = 1;
    this.targetZoom = 1;
  }

  public lock(min: number, max: number): void {
    this.locked = true;
    this.lockMin = min;
    this.lockMax = Math.min(this.stageWidth, max);
  }

  public unlock(): void {
    this.locked = false;
    this.lockMin = 0;
    this.lockMax = this.stageWidth;
  }

  public shake(mag: number, frames = 8): void {
    if (mag >= this.shakeMag || this.shakeT <= 0) {
      this.shakeMag = mag;
      this.shakeT = frames;
    }
  }

  public punchZoom(amount = 1.04, frames = 14): void {
    this.targetZoom = amount;
    window.setTimeout(() => {
      this.targetZoom = 1;
    }, frames * 16);
  }

  public update(targetX: number, dt: number): void {
    const maxCam = Math.max(0, this.stageWidth - VIEW_WIDTH);
    const minCam = this.locked ? Math.max(0, Math.min(maxCam, this.lockMin)) : 0;
    const maxCamLocked = this.locked ? Math.max(minCam, Math.min(maxCam, this.lockMax - VIEW_WIDTH)) : maxCam;
    const desired = Math.max(minCam, Math.min(maxCamLocked, targetX - VIEW_WIDTH * 0.42));
    this.x += (desired - this.x) * Math.min(1, dt * 9);
    if (Math.abs(desired - this.x) < 0.4) this.x = desired;

    if (this.shakeT > 0) {
      this.shakeT--;
      const k = this.shakeT / 10;
      this.offsetX = (Math.random() * 2 - 1) * this.shakeMag * k;
      this.offsetY = (Math.random() * 2 - 1) * this.shakeMag * k;
      if (this.shakeT === 0) {
        this.shakeMag = 0;
        this.offsetX = 0;
        this.offsetY = 0;
      }
    }
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 7);
  }

  public get renderX(): number {
    return -Math.round(this.x + this.offsetX);
  }

  public get renderY(): number {
    return Math.round(this.offsetY);
  }

  public get scale(): number {
    return this.zoom;
  }

  /** Screen-space x for a world x (ignores shake for UI-aligned elements). */
  public toScreenX(worldX: number): number {
    return worldX - this.x;
  }
}
