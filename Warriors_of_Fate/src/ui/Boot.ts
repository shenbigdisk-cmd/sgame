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
  private bar: Sprite;
  private fill!: Sprite;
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

    const barP = new Painter(140, 6);
    barP.rect(0, 0, 140, 6, 0x241a18);
    this.bar = new Sprite(painterTexture(barP));
    this.bar.x = Math.round((VIEW_WIDTH - 140) / 2);
    this.bar.y = 148;
    this.container.addChild(this.bar);

    const fillP = new Painter(138, 4);
    fillP.rect(0, 0, 138, 4, 0x39d353);
    fillP.rect(0, 0, 138, 1, 0x8ef0a2);
    this.fill = new Sprite(painterTexture(fillP));
    this.fill.x = 1;
    this.fill.y = 1;
    this.fill.width = 0.001;
    this.bar.addChild(this.fill);

    const keys = [
      ...HERO_IDS.map((h) => `hero:${h}`),
      ...ENEMY_IDS.map((e) => `enemy:${e}`),
    ];
    SpriteBank.queueKeys(keys);
    this.total = keys.length;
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
    this.fill.width = Math.max(0.001, 138 * this.progress);
    this.label.text = `RASTERISING WARRIORS  ${Math.round(this.progress * 100)}%`;
    if (done) {
      this.done = true;
      this.progress = 1;
      this.fill.width = 138;
    }
    return this.done;
  }
}
