import { Container, Sprite, Text, TextStyle } from 'pixi.js';
import { Painter, mix } from '../art/Painter';
import { drawPixelText } from '../art/PixelFont';
import { drawPortrait } from '../art/Portraits';
import { drawPickup } from '../art/StageProps';
import { painterTexture } from '../art/SpriteBank';
import { HeroId, VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';

/**
 * Arcade interlude: mash the attack button to win the eating contest.
 * Clearing it refills part of the hero's life and pays out bonus points,
 * exactly like the food intermissions in the original.
 */
export class BonusScreen {
  public container = new Container();
  private eaten = 0;
  private timer = 0;
  private finished = false;
  private hero: HeroId = 'guanyu';
  private faceSprite: Sprite | null = null;
  private countText: Text;
  private timeText: Text;
  private prompt: Text;
  private stack: Sprite[] = [];
  private table: Container;
  private platter: Sprite;

  constructor() {
    const bg = new Sprite(painterTexture(buildBonusBackdrop()));
    this.container.addChild(bg);

    this.table = new Container();
    this.table.y = 96;
    this.container.addChild(this.table);

    this.platter = new Sprite(painterTexture(drawPickup('meat')));
    this.platter.anchor.set(0.5, 1);
    this.platter.x = VIEW_WIDTH / 2;
    this.platter.y = 44;
    this.platter.scale.set(0.8);
    this.table.addChild(this.platter);

    const title = new Text({
      text: 'BONUS STAGE  -  EAT!',
      style: new TextStyle({ fontFamily: 'monospace', fontWeight: 'bold', fontSize: 11, fill: '#ffe066', stroke: { color: '#2a0808', width: 3 } }),
    });
    title.anchor.set(0.5, 0);
    title.x = VIEW_WIDTH / 2;
    title.y = 8;
    this.container.addChild(title);

    this.countText = new Text({
      text: '0',
      style: new TextStyle({ fontFamily: 'monospace', fontWeight: 'bold', fontSize: 26, fill: '#ffffff', stroke: { color: '#5a1010', width: 5 } }),
    });
    this.countText.anchor.set(0.5, 1);
    this.countText.x = VIEW_WIDTH / 2;
    this.countText.y = 96;
    this.container.addChild(this.countText);

    this.timeText = new Text({
      text: '',
      style: new TextStyle({ fontFamily: 'monospace', fontWeight: 'bold', fontSize: 9, fill: '#9fe0ff', stroke: { color: '#000000', width: 2 } }),
    });
    this.timeText.anchor.set(1, 0);
    this.timeText.x = VIEW_WIDTH - 6;
    this.timeText.y = 8;
    this.container.addChild(this.timeText);

    this.prompt = new Text({
      text: 'MASH  J  !!',
      style: new TextStyle({ fontFamily: 'monospace', fontWeight: 'bold', fontSize: 9, fill: '#ffcf6a', stroke: { color: '#000000', width: 3 } }),
    });
    this.prompt.anchor.set(0.5, 1);
    this.prompt.x = VIEW_WIDTH / 2;
    this.prompt.y = VIEW_HEIGHT - 6;
    this.container.addChild(this.prompt);

    this.container.visible = false;
  }

  public start(hero: HeroId): void {
    this.hero = hero;
    this.eaten = 0;
    this.timer = 60 * 12;
    this.finished = false;
    this.countText.text = '0';
    this.container.visible = true;
    for (const s of this.stack) s.destroy();
    this.stack = [];
    if (!this.faceSprite) {
      this.faceSprite = new Sprite();
      this.faceSprite.x = 10;
      this.faceSprite.y = 60;
      this.container.addChild(this.faceSprite);
    }
    this.faceSprite.texture = painterTexture(drawPortrait(hero, 34));
    this.hero = hero;
    this.platter.texture = painterTexture(drawPickup('meat'));
  }

  public get done(): boolean {
    return this.finished;
  }

  public get score(): number {
    return this.eaten * 300;
  }

  public get heal(): number {
    return Math.min(60, this.eaten * 4);
  }

  /** Returns true on the frame the minigame ends. */
  public update(pressed: boolean): boolean {
    if (this.finished) return false;
    if (pressed) {
      this.eaten++;
      this.countText.text = String(this.eaten);
      this.timer = Math.max(this.timer, 60 * 3);
      const bit = new Sprite(painterTexture(drawPickup('chicken')));
      bit.anchor.set(0.5, 1);
      bit.x = VIEW_WIDTH / 2 + (Math.random() * 40 - 20);
      bit.y = 100 + Math.random() * 20;
      bit.scale.set(0.35);
      this.container.addChild(bit);
      this.stack.push(bit);
    }
    for (const s of this.stack) {
      s.y += 1.2;
      s.alpha = Math.max(0, s.alpha - 0.02);
    }
    void this.hero;
    this.timer--;
    this.timeText.text = `TIME ${Math.ceil(this.timer / 60)}`;
    if (this.timer <= 0) {
      this.finished = true;
      this.prompt.text = `YOU ATE ${this.eaten}  +${this.eaten * 300}`;
      return true;
    }
    return false;
  }

  public hide(): void {
    this.container.visible = false;
    for (const s of this.stack) s.destroy();
    this.stack = [];
  }
}

function buildBonusBackdrop(): Painter {
  const p = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
  for (let y = 0; y < VIEW_HEIGHT; y++) p.rect(0, y, VIEW_WIDTH, 1, mix(0x2a1a10, 0x120a08, y / VIEW_HEIGHT));
  // paper lanterns
  for (let i = 0; i < 5; i++) {
    const x = 30 + i * 84;
    p.rect(x, 0, 1, 26, 0x4a2a18);
    p.ellipse(x, 34, 11, 13, 0xd8502a);
    p.ellipse(x - 2, 30, 6, 7, 0xf08a4a, 180);
    p.rect(x - 3, 22, 7, 3, 0x3a1a10);
    p.rect(x - 3, 44, 7, 3, 0x3a1a10);
  }
  // banquet table
  p.rect(0, 96, VIEW_WIDTH, 5, 0x6b4a2a);
  p.rect(0, 101, VIEW_WIDTH, 2, 0x3a2414);
  for (let x = 0; x < VIEW_WIDTH; x += 46) p.rect(x, 103, 4, 26, 0x4a3018);
  for (let y = 130; y < VIEW_HEIGHT; y++) p.rect(0, y, VIEW_WIDTH, 1, mix(0x1a1210, 0x0a0708, (y - 130) / (VIEW_HEIGHT - 130)));
  // bowls and cups on the table
  for (let i = 0; i < 7; i++) {
    const x = 18 + i * 52;
    p.ellipse(x, 93, 9, 4, 0x8a6238);
    p.ellipse(x, 91, 9, 3, 0xb08a52);
    p.ellipse(x, 90, 6, 2, 0xe0d0a0);
    p.rect(x + 20, 86, 4, 7, 0x9fb6d4);
    p.rect(x + 20, 86, 4, 2, 0xd8e6f4);
  }
  drawPixelText(p, 'BANQUET OF SHU', 4, VIEW_HEIGHT - 30, 0x8a6a44, 1, { outline: null });
  return p;
}
