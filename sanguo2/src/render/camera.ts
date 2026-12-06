import { Container, FederatedPointerEvent, Point } from 'pixi.js';

export class Camera {
  zoom = 1;
  readonly min = 0.6;
  readonly max = 2.5;
  private dragging = false;
  private pointerDownPos = new Point();
  private last = new Point();
  private movedDist = 0;
  private pointers = new Map<number, Point>();

  constructor(
    private world: Container,
    private stage: Container,
    private bounds: { w: number; h: number },
    private view: () => { w: number; h: number },
  ) {
    stage.eventMode = 'static';
    stage.hitArea = { contains: () => true };
    stage.on('pointerdown', (e) => this.down(e));
    stage.on('pointermove', (e) => this.move(e));
    stage.on('pointerup', (e) => this.up(e));
    stage.on('pointerupoutside', (e) => this.up(e));
    stage.on('wheel', (e) => {
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      this.setZoom(this.zoom * factor, e.global);
    });
    this.centerOn(bounds.w / 2, bounds.h / 2);
  }

  get wasDrag(): boolean {
    return this.movedDist > 6;
  }

  centerOn(wx: number, wy: number): void {
    const v = this.view();
    this.world.scale.set(this.zoom);
    this.world.position.set(
      Math.round(v.w / 2 - wx * this.zoom),
      Math.round(v.h / 2 - wy * this.zoom),
    );
    this.clamp();
  }

  setZoom(z: number, anchor: Point): void {
    const nz = Math.max(this.min, Math.min(this.max, z));
    const wx = (anchor.x - this.world.x) / this.zoom;
    const wy = (anchor.y - this.world.y) / this.zoom;
    this.zoom = nz;
    this.world.scale.set(nz);
    this.world.position.set(Math.round(anchor.x - wx * nz), Math.round(anchor.y - wy * nz));
    this.clamp();
  }

  private down(e: FederatedPointerEvent): void {
    this.pointers.set(e.pointerId, e.global.clone());
    this.dragging = this.pointers.size === 1;
    this.pointerDownPos.copyFrom(e.global);
    this.last.copyFrom(e.global);
    this.movedDist = 0;
  }

  private move(e: FederatedPointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, e.global.clone());
    if (this.dragging) {
      const dx = e.global.x - this.last.x;
      const dy = e.global.y - this.last.y;
      this.movedDist += Math.hypot(dx, dy);
      this.world.x = Math.round(this.world.x + dx);
      this.world.y = Math.round(this.world.y + dy);
      this.last.copyFrom(e.global);
      this.clamp();
    }
  }

  private up(e: FederatedPointerEvent): void {
    this.pointers.delete(e.pointerId);
    this.dragging = false;
  }

  private clamp(): void {
    const v = this.view();
    const mw = this.bounds.w * this.zoom;
    const mh = this.bounds.h * this.zoom;
    if (mw <= v.w) {
      this.world.x = Math.round((v.w - mw) / 2);
    } else {
      this.world.x = Math.min(0, Math.max(v.w - mw, this.world.x));
    }
    if (mh <= v.h) {
      this.world.y = Math.round((v.h - mh) / 2);
    } else {
      this.world.y = Math.min(0, Math.max(v.h - mh, this.world.y));
    }
  }
}
