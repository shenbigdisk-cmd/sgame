import { VIEW_HEIGHT, VIEW_WIDTH } from './types';

export class Camera {
  public x = 0;
  public stageWidth = 2800;
  public minBoundX = 0;
  public maxBoundX = 2800;
  public isLocked = false;

  private shakeTimer = 0;
  private shakeIntensity = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  private zoom = 1;
  private targetZoom = 1;

  public reset(stageWidth: number): void {
    this.x = 0;
    this.stageWidth = stageWidth;
    this.minBoundX = 0;
    this.maxBoundX = stageWidth;
    this.isLocked = false;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
    this.zoom = 1;
    this.targetZoom = 1;
  }

  public lockArena(arenaMinX: number, arenaMaxX: number): void {
    this.isLocked = true;
    this.minBoundX = Math.max(0, arenaMinX);
    this.maxBoundX = Math.min(this.stageWidth, arenaMaxX);
  }

  public unlockArena(): void {
    this.isLocked = false;
    this.minBoundX = 0;
    this.maxBoundX = this.stageWidth;
  }

  public shake(intensity: number, frames = 8): void {
    if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
      this.shakeIntensity = intensity;
      this.shakeTimer = frames;
    }
  }

  public pulseZoom(zoomAmount: number): void {
    this.zoom = zoomAmount;
  }

  public update(targetX: number): void {
    const desiredX = targetX - VIEW_WIDTH * 0.42;
    const minCam = this.minBoundX;
    const maxCam = Math.max(this.minBoundX, this.maxBoundX - VIEW_WIDTH);
    const clampedTarget = Math.max(minCam, Math.min(maxCam, desiredX));

    // Smooth camera follow
    this.x += (clampedTarget - this.x) * 0.14;
    if (Math.abs(clampedTarget - this.x) < 0.25) {
      this.x = clampedTarget;
    }

    // Screen shake update
    if (this.shakeTimer > 0) {
      this.shakeTimer--;
      const decay = this.shakeTimer / 10;
      const mag = this.shakeIntensity * Math.min(1, decay + 0.35);
      this.shakeOffsetX = (Math.random() * 2 - 1) * mag;
      this.shakeOffsetY = (Math.random() * 2 - 1) * mag;
      if (this.shakeTimer === 0) {
        this.shakeIntensity = 0;
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      }
    }

    // Smooth zoom return
    this.zoom += (this.targetZoom - this.zoom) * 0.12;
  }

  public getRenderX(): number {
    return -Math.round(this.x) + Math.round(this.shakeOffsetX);
  }

  public getRenderY(): number {
    return Math.round(this.shakeOffsetY);
  }

  public getZoom(): number {
    return this.zoom;
  }

  public getCenterOffset(): { x: number; y: number } {
    return {
      x: VIEW_WIDTH * 0.5,
      y: VIEW_HEIGHT * 0.5,
    };
  }
}
