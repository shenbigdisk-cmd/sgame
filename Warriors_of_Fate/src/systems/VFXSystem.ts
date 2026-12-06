import { Container, Graphics, Text, TextStyle } from 'pixi.js';

interface SparkParticle {
  gfx: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  text: Text;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
}

export class VFXSystem {
  public container = new Container();
  private particles: SparkParticle[] = [];
  private texts: FloatingText[] = [];

  private dmgStyle = new TextStyle({
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: 'bold',
    fill: '#ffe066',
    stroke: { color: '#000000', width: 3 },
  });

  private critStyle = new TextStyle({
    fontFamily: 'monospace',
    fontSize: 14,
    fontWeight: 'bold',
    fill: '#ff595e',
    stroke: { color: '#000000', width: 3 },
  });

  private healStyle = new TextStyle({
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: 'bold',
    fill: '#52b788',
    stroke: { color: '#000000', width: 3 },
  });

  public spawnHitSpark(worldX: number, worldY: number, worldZ: number, heavy = false): void {
    const screenX = worldX;
    const screenY = worldZ - worldY - 22;
    const count = heavy ? 10 : 6;
    const color = heavy ? 0xff9f1c : 0xfff3b0;

    // Central flash ring
    const ring = new Graphics();
    ring.circle(0, 0, heavy ? 14 : 9);
    ring.stroke({ width: 2.5, color: 0xffffff });
    ring.x = screenX;
    ring.y = screenY;
    this.container.addChild(ring);
    this.particles.push({
      gfx: ring,
      x: screenX,
      y: screenY,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 7,
    });

    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      g.rect(-2, -2, heavy ? 5 : 3, heavy ? 5 : 3);
      g.fill(i % 2 === 0 ? color : 0xffffff);
      g.x = screenX;
      g.y = screenY;
      this.container.addChild(g);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = (heavy ? 180 : 120) + Math.random() * 90;
      this.particles.push({
        gfx: g,
        x: screenX,
        y: screenY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: heavy ? 16 : 11,
      });
    }
  }

  public spawnSlashArc(worldX: number, worldY: number, worldZ: number, facing: 1 | -1, color = 0xfff3b0): void {
    const g = new Graphics();
    g.arc(0, 0, 24, -Math.PI * 0.45, Math.PI * 0.35);
    g.stroke({ width: 4, color });
    g.x = worldX + facing * 14;
    g.y = worldZ - worldY - 22;
    g.scale.x = facing;
    this.container.addChild(g);
    this.particles.push({
      gfx: g,
      x: g.x,
      y: g.y,
      vx: facing * 30,
      vy: 0,
      life: 0,
      maxLife: 8,
    });
  }

  public spawnDust(worldX: number, worldZ: number): void {
    for (let i = 0; i < 4; i++) {
      const g = new Graphics();
      g.circle(0, 0, 4);
      g.fill({ color: 0xd7ccc8, alpha: 0.7 });
      g.x = worldX + (Math.random() - 0.5) * 12;
      g.y = worldZ - 2;
      this.container.addChild(g);
      this.particles.push({
        gfx: g,
        x: g.x,
        y: g.y,
        vx: (Math.random() - 0.5) * 40,
        vy: -15 - Math.random() * 20,
        life: 0,
        maxLife: 16,
      });
    }
  }

  public spawnFloatingNumber(
    worldX: number,
    worldY: number,
    worldZ: number,
    label: string,
    kind: 'normal' | 'crit' | 'heal' = 'normal'
  ): void {
    const style = kind === 'crit' ? this.critStyle : kind === 'heal' ? this.healStyle : this.dmgStyle;
    const text = new Text({ text: label, style });
    text.anchor.set(0.5);
    text.x = Math.round(worldX + (Math.random() - 0.5) * 10);
    text.y = Math.round(worldZ - worldY - 40);
    this.container.addChild(text);
    this.texts.push({
      text,
      y: text.y,
      vy: -42,
      life: 0,
      maxLife: 34,
    });
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life++;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.gfx.x = Math.round(p.x);
      p.gfx.y = Math.round(p.y);
      p.gfx.alpha = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.container.removeChild(p.gfx);
        p.gfx.destroy();
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life++;
      t.y += t.vy * dt;
      t.vy *= 0.92;
      t.text.y = Math.round(t.y);
      t.text.alpha = t.life > t.maxLife * 0.6 ? Math.max(0, 1 - (t.life - t.maxLife * 0.6) / (t.maxLife * 0.4)) : 1;
      if (t.life >= t.maxLife) {
        this.container.removeChild(t.text);
        t.text.destroy();
        this.texts.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const p of this.particles) {
      this.container.removeChild(p.gfx);
      p.gfx.destroy();
    }
    for (const t of this.texts) {
      this.container.removeChild(t.text);
      t.text.destroy();
    }
    this.particles = [];
    this.texts = [];
  }
}
