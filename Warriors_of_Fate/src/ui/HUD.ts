import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import { Painter } from '../art/Painter';
import { drawHudToPainter, HudState } from './HudPainter';
import { HeroId, VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';
import { Label } from './Label';

/**
 * Arcade HUD. The whole overlay is painted with the pixel painter (so the live
 * game looks exactly like the offline PNG dumps) and uploaded to a single
 * texture. It only repaints when something actually changes.
 */
export class HUD {
  public container = new Container();
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private image: ImageData;
  private texture: Texture;
  private surface: Painter;
  private sprite: Sprite;
  private dirty = true;
  private cooldown = 0;
  private cjkLayer = new Container();
  private cjkSprites: Sprite[] = [];

  private state: HudState = {
    hero: 'guanyu',
    stage: '',
    cn: '',
    score: 0,
    lives: 3,
    hp: 1,
    maxHp: 1,
    musou: 0,
    combo: 0,
    boss: null,
    go: false,
    timer: null,
  };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = VIEW_WIDTH;
    this.canvas.height = VIEW_HEIGHT;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for HUD');
    this.ctx = ctx;
    this.image = ctx.createImageData(VIEW_WIDTH, VIEW_HEIGHT);
    const source = new CanvasSource({ resource: this.canvas, scaleMode: 'nearest', autoDensity: false });
    this.texture = new Texture({ source });
    this.surface = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
    this.sprite = new Sprite(this.texture);
    this.container.addChild(this.sprite, this.cjkLayer);
    this.state.overlayCn = (key, text, x, y, size, color, align) => {
      this.placeCjk(key, text, x, y, size, color, align);
    };
  }

  public setHero(id: HeroId): void {
    this.state.hero = id;
    this.dirty = true;
  }

  public setStage(label: string, cn = ''): void {
    this.state.stage = label;
    this.state.stageCn = cn;
    this.dirty = true;
  }

  public update(
    score: number,
    hp: number,
    maxHp: number,
    musou: number,
    maxMusou: number,
    lives: number,
    combo: number,
    comboTime: number
  ): void {
    const s = this.state;
    const before = `${s.score}|${s.hp}|${s.musou}|${s.lives}|${s.combo}|${s.maxHp}`;
    s.score = score;
    s.hp = hp;
    s.maxHp = maxHp;
    s.musou = Math.round((musou / Math.max(1, maxMusou)) * 100);
    s.lives = lives;
    s.combo = comboTime > 0 ? combo : 0;
    if (`${s.score}|${s.hp}|${s.musou}|${s.lives}|${s.combo}|${s.maxHp}` !== before) this.dirty = true;
    if (this.cooldown > 0) this.cooldown--;
    if (this.dirty && this.cooldown <= 0) this.repaint();
  }

  public setBoss(name: string, cn: string, badgeId: string, ratio: number): void {
    const cur = this.state.boss;
    if (!name) {
      if (cur) {
        this.state.boss = null;
        this.dirty = true;
      }
      return;
    }
    if (!cur || cur.name !== name || Math.abs(cur.ratio - ratio) > 0.004) {
      this.state.boss = { name, cn, ratio, badge: badgeId };
      this.dirty = true;
    }
  }

  public setTimer(seconds: number | null): void {
    if (this.state.timer !== seconds) {
      this.state.timer = seconds;
      this.dirty = true;
    }
  }

  public showGo(show: boolean): void {
    if (this.state.go !== show) {
      this.state.go = show;
      this.dirty = true;
    }
  }

  public setFps(fps: number): void {
    void fps; // fps readout lives in the debug overlay, not on the arcade HUD
  }

  /**
   * CJK labels are drawn with the browser's canvas text pipeline (Pixi's own
   * text rasteriser mangles the bundled subset) and positioned in HUD space.
   */
  private placeCjk(key: string, text: string, x: number, y: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'left'): void {
    let label = this.cjkLabels.get(key);
    if (!label) {
      label = new Label(text, { size, color, weight: 700, pad: 1, outline: '#0a0608', outlineWidth: 1, align: 'left' });
      this.cjkLabels.set(key, label);
      this.cjkSprites.push(label);
      this.cjkLayer.addChild(label);
    }
    label.setText(text);
    label.setColor(color);
    label.x = x;
    label.y = y;
    label.anchor.set(align === 'center' ? 0.5 : align === 'right' ? 1 : 0, 0);
  }

  private cjkLabels = new Map<string, Label>();

  private repaint(): void {
    this.dirty = false;
    this.cooldown = 2;
    this.surface.clear(0x000000);
    // wipe to fully transparent
    this.surface.data.fill(0);
    drawHudToPainter(this.surface, this.state);
    this.image.data.set(this.surface.data);
    this.ctx.putImageData(this.image, 0, 0);
    this.texture.source.update();
  }

  public get display(): Container {
    return this.container;
  }
}
