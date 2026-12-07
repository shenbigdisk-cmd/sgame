import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { Chars } from '../art/Chars';
import { drawPixelText } from '../art/PixelFont';
import { Painter, P, dark, mix } from '../art/Painter';
import { drawPortrait } from '../art/Portraits';
import { buildFighterSheet } from '../art/FighterArt';
import { painterTexture } from '../art/SpriteBank';
import { HEROES, HeroId, VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';
import { STAGES } from '../world/Stages';

const CN_FONT = '"Noto Serif CJK SC", "Songti SC", "SimSun", "MS Mincho", serif';

function text(str: string, size: number, color = '#ffffff', align: 'left' | 'center' = 'left'): Text {
  const t = new Text({
    text: str,
    style: new TextStyle({
      fontFamily: 'monospace',
      fontWeight: 'bold',
      fontSize: size,
      fill: color,
      align,
      stroke: { color: '#0a0a10', width: Math.max(2, size * 0.28) },
      lineHeight: size * 1.35,
    }),
  });
  if (align === 'center') t.anchor.set(0.5, 0);
  return t;
}

function cnText(str: string, size: number, color = '#ffe066'): Text {
  return new Text({
    text: str,
    style: new TextStyle({
      fontFamily: CN_FONT,
      fontWeight: 'bold',
      fontSize: size,
      fill: color,
      stroke: { color: '#12080a', width: Math.max(2, size * 0.16) },
    }),
  });
}

/* ------------------------------------------------------------------ */
/*  TITLE                                                              */
/* ------------------------------------------------------------------ */
export class TitleScreen {
  public container = new Container();
  private phase = 0;

  constructor() {
    const bg = new Sprite(painterTexture(buildTitleBackdrop()));
    bg.width = VIEW_WIDTH;
    bg.height = VIEW_HEIGHT;
    this.container.addChild(bg);

    const banner = new Sprite(painterTexture(buildTitleBanner()));
    banner.x = VIEW_WIDTH / 2 - banner.width / 2;
    banner.y = 34;
    this.container.addChild(banner);

    const press = text('PRESS  ENTER  /  J  /  COIN', 10, '#ffe066', 'center');
    press.x = VIEW_WIDTH / 2;
    press.y = 146;
    press.name = 'press';
    this.container.addChild(press);

    const stageHint = text('TAB / F1 : STAGE SELECT', 6, '#8f9fb3', 'center');
    stageHint.x = VIEW_WIDTH / 2;
    stageHint.y = 162;
    this.container.addChild(stageHint);

    const insert = text('WASD / ARROWS MOVE   J ATTACK   K JUMP   L MUSOU-SPECIAL   J+K DESPERATION', 6, '#cfd8e3', 'center');
    insert.x = VIEW_WIDTH / 2;
    insert.y = 176;
    this.container.addChild(insert);

    const credit = text('CREDIT 99    A CAPCOM-STYLE TRIBUTE TO WARRIORS OF FATE', 6, '#8f9fb3', 'center');
    credit.x = VIEW_WIDTH / 2;
    credit.y = 196;
    this.container.addChild(credit);

    const cn = cnText('三國吞食天地 II ・ 赤壁之戰', 20, '#ffffff');
    cn.anchor.set(0.5, 0);
    cn.x = VIEW_WIDTH / 2;
    cn.y = 98;
    this.container.addChild(cn);

    const cnSub = cnText('武 士 的 命 運', 9, '#ffd75e');
    cnSub.anchor.set(0.5, 0);
    cnSub.x = VIEW_WIDTH / 2;
    cnSub.y = 126;
    this.container.addChild(cnSub);
  }

  public update(dt: number): void {
    this.phase += dt;
    const press = this.container.getChildByName('press');
    if (press) press.alpha = 0.35 + 0.65 * Math.abs(Math.sin(this.phase * 2.2));
  }
}

/* ------------------------------------------------------------------ */
/*  CHARACTER SELECT                                                   */
/* ------------------------------------------------------------------ */
export class SelectScreen {
  public container = new Container();
  private cursor = 0;
  private portraits: Sprite[] = [];
  private frames: Graphics[] = [];
  private nameLabel: Text;
  private cnLabel: Text;
  private statBars: Graphics;
  private desc: Text;
  private animTime = 0;
  private heroSprites: Sprite[] = [];
  private heroTextures: Map<string, ReturnType<typeof painterTexture>> = new Map();

  constructor() {
    const bg = new Sprite(painterTexture(buildSelectBackdrop()));
    bg.width = VIEW_WIDTH;
    bg.height = VIEW_HEIGHT;
    this.container.addChild(bg);

    const title = text('SELECT YOUR WARRIOR', 12, '#ffe066', 'center');
    title.x = VIEW_WIDTH / 2;
    title.y = 6;
    this.container.addChild(title);
    const sub = cnText('選擇武將', 9, '#ffd75e');
    sub.anchor.set(0.5, 0);
    sub.x = VIEW_WIDTH / 2;
    sub.y = 22;
    this.container.addChild(sub);

    HEROES.forEach((h, i) => {
      const x = 26 + i * 68;
      const frame = new Graphics();
      frame.rect(x - 2, 38, 58, 62);
      frame.fill(0x14161f);
      frame.rect(x - 2, 38, 58, 62);
      frame.stroke({ width: 2, color: 0x5b6577 });
      this.frames.push(frame);
      this.container.addChild(frame);

      const por = new Sprite(painterTexture(drawPortrait(h.id, 52)));
      por.x = x + 1;
      por.y = 40;
      this.portraits.push(por);
      this.container.addChild(por);

      const sheet = buildFighterSheet(Chars.hero(h.id));
      const idle = sheet.anims.idle[0];
      const tex = painterTexture(idle);
      this.heroTextures.set(h.id, tex);
      const stand = new Sprite(tex);
      stand.anchor.set(0.5, 1);
      stand.scale.set(0.9);
      stand.x = x + 27;
      stand.y = 146;
      stand.visible = false;
      this.heroSprites.push(stand);
      this.container.addChild(stand);

      const name = text(h.name, 6, '#cfd8e3', 'center');
      name.x = x + 27;
      name.y = 102;
      this.container.addChild(name);
    });

    this.frames[0].children.length = 0;
    this.nameLabel = text('', 16, '#ffe066', 'center');
    this.nameLabel.x = VIEW_WIDTH / 2;
    this.nameLabel.y = 150;
    this.container.addChild(this.nameLabel);

    this.cnLabel = cnText('', 16, '#ffffff');
    this.cnLabel.anchor.set(0.5, 0);
    this.cnLabel.x = VIEW_WIDTH / 2;
    this.cnLabel.y = 168;
    this.container.addChild(this.cnLabel);

    this.statBars = new Graphics();
    this.container.addChild(this.statBars);

    this.desc = text('', 7, '#cfd8e3', 'center');
    this.desc.x = VIEW_WIDTH / 2;
    this.desc.y = 196;
    this.container.addChild(this.desc);

    this.refresh();
  }

  public move(dir: number): void {
    this.cursor = (this.cursor + dir + HEROES.length) % HEROES.length;
    this.refresh();
  }

  public get hero(): HeroId {
    return HEROES[this.cursor].id;
  }

  public update(dt: number): void {
    this.animTime += dt;
    this.portraits.forEach((p, i) => {
      p.alpha = i === this.cursor ? 1 : 0.55;
      const f = this.frames[i];
      f.clear();
      f.rect(24 + i * 68, 36, 58, 64);
      f.fill(0x14161f);
      const active = i === this.cursor;
      f.rect(24 + i * 68, 36, 58, 64);
      f.stroke({ width: active ? 2.5 : 1.5, color: active ? (Math.floor(this.animTime * 6) % 2 === 0 ? 0xffe066 : 0xff9f1c) : 0x5b6577 });
      if (active) {
        f.rect(24 + i * 68, 36, 58, 64);
        f.fill({ color: 0xffe066, alpha: 0.12 + 0.08 * Math.sin(this.animTime * 6) });
      }
    });
  }

  private refresh(): void {
    const h = HEROES[this.cursor];
    this.nameLabel.text = h.name;
    this.cnLabel.text = `${h.cn}  ·  ${h.title}`;
    this.desc.text = h.specialName;
    const bars = this.statBars;
    bars.clear();
    const stats: [string, number][] = [
      ['POWER', Math.min(1, h.damage / 1.3)],
      ['SPEED', Math.min(1, h.walkSpeed / 120)],
      ['LIFE', Math.min(1, h.hp / 260)],
      ['REACH', Math.min(1, h.reach / 1.2)],
    ];
    stats.forEach(([label, v], i) => {
      const y = 160 + i * 9;
      void label;
      bars.rect(VIDEO_W_MARGIN, y, 44 * v, 5);
      bars.fill(i % 2 === 0 ? 0x39d353 : 0x3f8ede);
      bars.rect(VIDEO_W_MARGIN, y, 44, 5);
      bars.stroke({ width: 1, color: 0x3a4252 });
    });
  }

  public setVisible(v: boolean): void {
    this.container.visible = v;
  }
}

const VIDEO_W_MARGIN = 12;

/* ------------------------------------------------------------------ */
/*  STAGE CARD                                                         */
/* ------------------------------------------------------------------ */
export class StageCard {
  public container = new Container();
  private label: Text;
  private sub: Text;
  private life = 0;

  constructor() {
    const g = new Graphics();
    g.rect(0, 0, VIEW_WIDTH, 64);
    g.fill({ color: 0x0a0c14, alpha: 0.86 });
    g.rect(0, 0, VIEW_WIDTH, 2);
    g.fill(0xf2c544);
    g.rect(0, 62, VIEW_WIDTH, 2);
    g.fill(0xf2c544);
    this.container.addChild(g);
    this.container.y = VIEW_HEIGHT * 0.36;
    this.container.visible = false;

    this.label = text('', 12, '#ffffff', 'center');
    this.label.x = VIEW_WIDTH / 2;
    this.label.y = 14;
    this.container.addChild(this.label);
    this.sub = cnText('', 12, '#ffd75e');
    this.sub.anchor.set(0.5, 0);
    this.sub.x = VIEW_WIDTH / 2;
    this.sub.y = 34;
    this.container.addChild(this.sub);
  }

  public show(stageIdx: number): void {
    const s = STAGES[stageIdx];
    this.label.text = `ROUND ${s.id}  ${s.name}`;
    this.sub.text = s.cn;
    this.life = 180;
    this.container.visible = true;
    this.container.alpha = 1;
  }

  public update(): void {
    if (this.life > 0) {
      this.life--;
      this.container.alpha = this.life < 30 ? this.life / 30 : 1;
      if (this.life === 0) this.container.visible = false;
    }
  }
}

/* ------------------------------------------------------------------ */
/*  OVERLAYS                                                           */
/* ------------------------------------------------------------------ */
export class Overlay {
  public container = new Container();
  private title: Text;
  private body: Text;
  private hint: Text;
  private panel = new Graphics();

  constructor() {
    this.container.visible = false;
    this.panel.rect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.panel.fill({ color: 0x05070c, alpha: 0.78 });
    this.container.addChild(this.panel);
    this.title = text('', 22, '#ffe066', 'center');
    this.title.x = VIEW_WIDTH / 2;
    this.title.y = 60;
    this.container.addChild(this.title);
    this.body = text('', 9, '#e6edf7', 'center');
    this.body.x = VIEW_WIDTH / 2;
    this.body.y = 100;
    this.container.addChild(this.body);
    this.hint = text('', 8, '#ffb347', 'center');
    this.hint.x = VIEW_WIDTH / 2;
    this.hint.y = 170;
    this.container.addChild(this.hint);
  }

  public show(kind: 'clear' | 'gameover' | 'pause' | 'ending' | 'escaped' | 'continue', score: number, extra = ''): void {
    this.container.visible = true;
    if (kind === 'clear') {
      this.title.text = 'STAGE CLEAR!';
      this.body.text = `SCORE ${String(score).padStart(6, '0')}\n${extra}`;
      this.hint.text = 'PRESS J / ENTER TO CONTINUE';
    } else if (kind === 'gameover') {
      this.title.text = 'GAME OVER';
      this.body.text = `FINAL SCORE ${String(score).padStart(6, '0')}`;
      this.hint.text = 'PRESS J / ENTER TO CONTINUE';
    } else if (kind === 'continue') {
      this.title.text = 'CONTINUE?';
      this.body.text = `CREDIT ${extra}`;
      this.hint.text = 'PRESS J / ENTER TO FIGHT ON';
    } else if (kind === 'ending') {
      this.title.text = 'VICTORY!';
      this.body.text = `THE THREE KINGDOMS ARE AT PEACE\nFINAL SCORE ${String(score).padStart(6, '0')}`;
      this.hint.text = 'PRESS J / ENTER FOR THE TITLE';
    } else if (kind === 'escaped') {
      this.title.text = 'CAO CAO ESCAPED';
      this.body.text = `ON THE HUARONG TRAIL, GUAN YU LETS HIS OLD FRIEND GO.\nFINAL SCORE ${String(score).padStart(6, '0')}`;
      this.hint.text = 'PRESS J / ENTER FOR THE TITLE';
    } else {
      this.title.text = 'PAUSE';
      this.body.text = '';
      this.hint.text = 'PRESS ESC TO RESUME';
    }
  }

  public hide(): void {
    this.container.visible = false;
  }
}

/* ------------------------------------------------------------------ */
/*  procedural backdrops for the menus                                 */
/* ------------------------------------------------------------------ */
function buildTitleBackdrop(): Painter {
  const p = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    const t = y / VIEW_HEIGHT;
    p.rect(0, y, VIEW_WIDTH, 1, mix(0x1a0f14, 0x4a1a12, Math.pow(t, 1.4)));
  }
  // moon
  p.ellipse(300, 52, 26, 26, 0xf4e5c4);
  p.ellipse(290, 46, 26, 26, mix(0x1a0f14, 0x3a1410, 0.6));
  // mountains
  for (let i = 0; i < 3; i++) {
    const base = 120 + i * 22;
    const col = [0x2a1720, 0x22121a, 0x180c12][i];
    for (let x = -30; x < VIEW_WIDTH + 30; x += 74) {
      p.poly([
        [x, base],
        [x + 40 + (i * 7), base - 40 - i * 6],
        [x + 84, base],
      ], col);
    }
  }
  // torii / gate silhouette
  p.rect(120, 96, 8, 90, 0x140a0e);
  p.rect(230, 96, 8, 90, 0x140a0e);
  p.rect(104, 92, 150, 7, 0x1c0f13);
  p.rect(108, 104, 142, 5, 0x1c0f13);
  // ground
  p.rect(0, 150, VIEW_WIDTH, VIEW_HEIGHT - 150, 0x120a0c);
  for (let i = 0; i < 220; i++) {
    const x = (i * 97) % VIEW_WIDTH;
    const y = 152 + ((i * 53) % (VIEW_HEIGHT - 152));
    p.px(x, y, i % 3 === 0 ? 0x2a1a18 : 0x1a1012);
  }
  // embers
  for (let i = 0; i < 40; i++) {
    p.px((i * 61) % VIEW_WIDTH, (i * 37) % 140, 0xff9f1c, 140);
  }
  return p;
}

function buildTitleBanner(): Painter {
  const p = new Painter(300, 62);
  p.rect(0, 0, 300, 62, 0x8a1f1b);
  p.rect(0, 0, 300, 3, 0xf2c544);
  p.rect(0, 59, 300, 3, 0xf2c544);
  p.rect(3, 3, 294, 56, 0x6b1512);
  drawPixelText(p, 'WARRIORS', 22, 6, 0xffe066, 3, { outline: 0x2a0808, spacing: 1 });
  drawPixelText(p, 'OF FATE', 62, 30, 0xf4f7ff, 3, { outline: 0x2a0808, spacing: 1 });
  return p;
}

function buildSelectBackdrop(): Painter {
  const p = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    const t = y / VIEW_HEIGHT;
    p.rect(0, y, VIEW_WIDTH, 1, mix(0x101722, 0x1f2b3a, t));
  }
  for (let i = 0; i < 6; i++) {
    p.rect(0, 30 + i * 30, VIEW_WIDTH, 1, 0x24303f, 90);
  }
  for (let x = 0; x < VIEW_WIDTH; x += 48) {
    p.rect(x, 0, 1, VIEW_HEIGHT, 0x1b2531, 120);
  }
  // scroll band
  p.rect(6, 8, VIEW_WIDTH - 12, 118, 0x0c1119, 200);
  p.rect(6, 8, VIEW_WIDTH - 12, 1, 0x50402a);
  p.rect(6, 125, VIEW_WIDTH - 12, 1, 0x50402a);
  p.rect(6, 8, 1, 118, 0x50402a);
  p.rect(VIEW_WIDTH - 7, 8, 1, 118, 0x50402a);
  return p;
}

export { P, dark };
