import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { painterTexture } from '../art/SpriteBank';
import { Painter, mix } from '../art/Painter';

export interface FloatingWord {
  sprite: Text;
  vy: number;
  life: number;
  maxLife: number;
  worldX: number;
  worldY: number;
}

function makeSparkTexture(color: number, radius: number, rays: number): Texture {
  const p = new Painter(radius * 2 + 4, radius * 2 + 4);
  const c = radius + 2;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (i % 2) * 0.2;
    const len = i % 2 === 0 ? radius : radius * 0.6;
    p.stroke(c, c, c + Math.cos(a) * len, c + Math.sin(a) * len, 2, color);
  }
  p.ellipse(c, c, radius * 0.45, radius * 0.45, 0xffffff);
  p.ellipse(c, c, radius * 0.75, radius * 0.75, mix(color, 0xffffff, 0.3), 160);
  return painterTexture(p);
}

/** Screen-space punch: sparks, dust, slash arcs and floating comic words. */
export class VFX {
  public container = new Container();
  private sparks: { s: Sprite; vx: number; vy: number; life: number; max: number; grav: number }[] = [];
  private words: FloatingWord[] = [];
  private arcs: { g: Graphics; life: number; max: number }[] = [];
  private sparkWhite: Texture;
  private sparkGold: Texture;
  private sparkRed: Texture;

  private wordStyle = new TextStyle({
    fontFamily: '"Arial Black", Impact, sans-serif',
    fontSize: 16,
    fontWeight: '900',
    fill: '#ffe066',
    stroke: { color: '#3a0d0d', width: 4 },
    letterSpacing: 1,
  });

  private hitStyle = new TextStyle({
    fontFamily: '"Arial Black", Impact, sans-serif',
    fontSize: 13,
    fontWeight: '900',
    fill: '#ffffff',
    stroke: { color: '#5a1010', width: 3 },
  });

  constructor() {
    this.sparkWhite = makeSparkTexture(0xfff6c8, 13, 8);
    this.sparkGold = makeSparkTexture(0xffb347, 17, 10);
    this.sparkRed = makeSparkTexture(0xff5a5a, 11, 6);
  }

  /** worldY is the hit height above the floor; z is the lane depth. */
  public hitSpark(worldX: number, z: number, y: number, heavy = false): void {
    const tex = heavy ? this.sparkGold : this.sparkWhite;
    for (let i = 0; i < (heavy ? 5 : 3); i++) {
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.x = worldX + (Math.random() * 10 - 5);
      s.y = z - y + (Math.random() * 8 - 4);
      s.scale.set((heavy ? 0.55 : 0.4) + Math.random() * 0.3);
      s.rotation = Math.random() * Math.PI;
      this.container.addChild(s);
      this.sparks.push({
        s,
        vx: (Math.random() * 2 - 1) * 40,
        vy: -20 - Math.random() * 40,
        life: 12,
        max: 12,
        grav: 120,
      });
    }
    if (heavy) {
      const ring = new Sprite(tex);
      ring.anchor.set(0.5);
      ring.x = worldX;
      ring.y = z - y;
      ring.scale.set(0.2);
      this.container.addChild(ring);
      this.sparks.push({ s: ring, vx: 0, vy: 0, life: 10, max: 10, grav: 0 });
      ring.tint = 0xffe9a0;
    }
  }

  public dust(worldX: number, z: number): void {
    for (let i = 0; i < 4; i++) {
      const s = new Sprite(this.sparkRed);
      s.anchor.set(0.5);
      s.tint = 0xb9a98a;
      s.alpha = 0.7;
      s.scale.set(0.4 + Math.random() * 0.3);
      s.x = worldX + (Math.random() * 16 - 8);
      s.y = z + (Math.random() * 4 - 2);
      this.container.addChild(s);
      this.sparks.push({
        s,
        vx: (Math.random() * 2 - 1) * 50,
        vy: -30 - Math.random() * 20,
        life: 16,
        max: 16,
        grav: 90,
      });
    }
  }

  public slashArc(worldX: number, z: number, y: number, facing: 1 | -1, radius = 40, color = 0xffffff): void {
    const g = new Graphics();
    g.x = worldX;
    g.y = z - y;
    const start = facing === 1 ? -1.1 : Math.PI + 1.1;
    const end = facing === 1 ? 1.1 : Math.PI - 1.1;
    g.arc(0, 0, radius, start, end, facing !== 1);
    g.stroke({ width: 5, color, alpha: 0.9 });
    g.arc(0, 0, radius * 0.72, start, end, facing !== 1);
    g.stroke({ width: 2, color: 0xffffff, alpha: 0.7 });
    this.container.addChild(g);
    this.arcs.push({ g, life: 8, max: 8 });
  }

  public word(worldX: number, z: number, y: number, text: string, kind: 'crit' | 'hit' | 'combo' = 'hit'): void {
    const t = new Text({ text, style: kind === 'crit' ? this.wordStyle : this.hitStyle });
    t.anchor.set(0.5);
    t.x = worldX;
    t.y = z - y;
    this.container.addChild(t);
    this.words.push({ sprite: t, vy: -0.9, life: 34, maxLife: 34, worldX, worldY: z - y });
    void kind;
  }

  public update(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life--;
      p.vy += p.grav * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      const k = p.life / p.max;
      p.s.alpha = Math.max(0, k);
      p.s.scale.x = p.s.scale.y = Math.max(0.05, (0.5 + (1 - k) * 0.9) * (p.max === 10 ? 1.5 : 1));
      if (p.life <= 0) {
        this.container.removeChild(p.s);
        p.s.destroy();
        this.sparks.splice(i, 1);
      }
    }
    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i];
      w.life--;
      w.sprite.y += w.vy;
      w.sprite.alpha = Math.min(1, w.life / 10);
      if (w.life <= 0) {
        this.container.removeChild(w.sprite);
        w.sprite.destroy();
        this.words.splice(i, 1);
      }
    }
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life--;
      a.g.alpha = a.life / a.max;
      a.g.scale.set(1 + (1 - a.life / a.max) * 0.35);
      if (a.life <= 0) {
        this.container.removeChild(a.g);
        a.g.destroy();
        this.arcs.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const p of this.sparks) p.s.destroy();
    for (const w of this.words) w.sprite.destroy();
    for (const a of this.arcs) a.g.destroy();
    this.sparks = [];
    this.words = [];
    this.arcs = [];
    this.container.removeChildren();
  }
}
