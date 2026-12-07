import { Container, Sprite, Text, TextStyle } from 'pixi.js';
import { ENEMY_IDS, HERO_IDS, SpriteBank } from '../art/SpriteBank';
import { Painter, mix } from '../art/Painter';
import { drawPixelText } from '../art/PixelFont';
import { painterTexture } from '../art/SpriteBank';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';

/**
 * Boot screen: rasterises the pixel-art character sheets while the player
 * watches the usual arcade "loading" panel.
 */
export class BootScreen {
  public container = new Container();
  private label: Text;
  private barPainter!: Painter;
  private barSprite!: Sprite;
  private fillPixels = -1;
  private progress = 0;
  private total = 0;
  private done = false;

  constructor() {
    const p = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
    for (let y = 0; y < VIEW_HEIGHT; y++) p.rect(0, y, VIEW_WIDTH, 1, mix(0x0a0c12, 0x141b26, y / VIEW_HEIGHT));
    for (let x = -VIEW_HEIGHT; x < VIEW_WIDTH; x += 24) {
      for (let y = 0; y < VIEW_HEIGHT; y += 2) p.px(x + y, y, 0x1b2531);
    }
    p.rect(0, 96, VIEW_WIDTH, 34, 0x080a10, 220);
    p.rect(0, 96, VIEW_WIDTH, 1, 0x5a4a2a);
    p.rect(0, 129, VIEW_WIDTH, 1, 0x5a4a2a);
    drawPixelText(p, 'NOW LOADING', Math.round((VIEW_WIDTH - 100) / 2), 104, 0xffe066, 2, { outline: 0x000000 });
    const bg = new Sprite(painterTexture(p));
    this.container.addChild(bg);

    this.label = new Text({
      text: 'RASTERISING WARRIORS',
      style: new TextStyle({ fontFamily: 'monospace', fontSize: 7, fill: '#cfd8e3' }),
    });
    this.label.x = Math.round((VIEW_WIDTH - 92) / 2);
    this.label.y = 138;
    this.container.addChild(this.label);

    // The bar is repainted in-place and re-uploaded, so no sprite nesting tricks.
    this.barPainter = new Painter(140, 6);
    this.barPainter.rect(0, 0, 140, 6, 0x241a18);
    this.barPainter.rect(0, 0, 140, 1, 0x0c0a0a);
    this.barSprite = new Sprite(painterTexture(this.barPainter));
    this.barSprite.x = Math.round((VIEW_WIDTH - 140) / 2);
    this.barSprite.y = 148;
    this.container.addChild(this.barSprite);

    const keys = [
      ...HERO_IDS.map((h) => `hero:${h}`),
      ...ENEMY_IDS.map((e) => `enemy:${e}`),
    ];
    SpriteBank.queueKeys(keys);
    this.total = keys.length;
  }

  private drawBar(px: number): void {
    if (px === this.fillPixels) return;
    this.fillPixels = px;
    for (let x = 0; x < px; x++) {
      this.barPainter.rect(1 + x, 1, 1, 4, 0x39d353);
      this.barPainter.rect(1 + x, 1, 1, 1, 0x8ef0a2);
      this.barPainter.rect(1 + x, 4, 1, 1, 0x1f7a2e);
    }
    for (let x = px; x < 138; x++) {
      this.barPainter.rect(1 + x, 1, 1, 4, 0x241a18);
    }
    this.barSprite.texture = painterTexture(this.barPainter);
  }

  public get finished(): boolean {
    return this.done;
  }

  /** Pump the sheet builder and refresh the bar. Returns true when finished. */
  public update(): boolean {
    if (this.done) return true;
    const done = SpriteBank.pump(10);
    const remaining = SpriteBank.pending().length;
    this.progress = this.total === 0 ? 1 : 1 - remaining / this.total;
    this.drawBar(Math.round(138 * this.progress));
    this.label.text = `RASTERISING WARRIORS  ${Math.round(this.progress * 100)}%`;
    if (done) {
      this.done = true;
      this.progress = 1;
      this.drawBar(138);
    }
    return this.done;
  }
}
