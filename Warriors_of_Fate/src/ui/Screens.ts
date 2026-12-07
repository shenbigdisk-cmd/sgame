import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { Chars } from '../art/Chars';
import { drawPixelText, pixelTextWidth } from '../art/PixelFont';
import { Painter, P, dark, mix } from '../art/Painter';
import { drawPortrait } from '../art/Portraits';
import { buildFighterSheet } from '../art/FighterArt';
import { painterTexture } from '../art/SpriteBank';
import { HEROES, HeroId, VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';
import { STAGES } from '../world/Stages';
import { Label } from './Label';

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

function cnText(str: string, size: number, color = '#ffe066'): Label {
  return new Label(str, { size, color, outlineWidth: Math.max(1, Math.min(2, size * 0.1)) });
}

/* ------------------------------------------------------------------ */
/*  TITLE                                                              */
/* ------------------------------------------------------------------ */
export class TitleScreen {
  public container = new Container();
  private phase = 0;
  private press!: Text;
  private cnTitle!: Label;
  private cnSub!: Label;
  private fontsFixed = false;

  constructor() {
    const bg = new Sprite(painterTexture(buildTitleBackdrop()));
    bg.width = VIEW_WIDTH;
    bg.height = VIEW_HEIGHT;
    this.container.addChild(bg);

    // pixel-art logo, kept crisp at the native 640x360 render resolution
    const banner = new Sprite(painterTexture(buildTitleBanner()));
    banner.x = Math.round((VIEW_WIDTH - 200) / 2);
    banner.y = 28;
    this.container.addChild(banner);

    const press = text('PRESS  ENTER  /  J  /  COIN', 10, '#ffe066', 'center');
    press.x = VIEW_WIDTH / 2;
    press.y = 122;
    this.press = press;
    this.container.addChild(press);

    const stageHint = text('TAB / F1 : STAGE SELECT', 6, '#8f9fb3', 'center');
    stageHint.x = VIEW_WIDTH / 2;
    stageHint.y = 137;
    this.container.addChild(stageHint);

    // sit the control legend just under the horizon, above the battlefield
    const insert = text('WASD MOVE   J ATTACK   K JUMP   L MUSOU   J+K DESPERATION', 6, '#e2e8f2', 'center');
    insert.x = VIEW_WIDTH / 2;
    insert.y = 152;
    this.container.addChild(insert);

    const credit = text('CREDIT 99   ·   A CAPCOM-STYLE TRIBUTE', 6, '#9aa6b8', 'center');
    credit.x = VIEW_WIDTH / 2;
    credit.y = 164;
    this.container.addChild(credit);

    this.cnTitle = cnText('三国吞食天地 II · 赤壁之战', 15, '#ffffff');
    this.cnTitle.anchor.set(0.5, 0);
    this.cnTitle.x = VIEW_WIDTH / 2;
    this.cnTitle.y = 88;
    this.container.addChild(this.cnTitle);

    this.cnSub = cnText('武 士 的 命 运', 10, '#ffd75e');
    this.cnSub.anchor.set(0.5, 0);
    this.cnSub.x = VIEW_WIDTH / 2;
    this.cnSub.y = 106;
    this.container.addChild(this.cnSub);
  }

  public update(dt: number): void {
    this.phase += dt;
    // The web fonts may still be loading when the screen is built; Pixi caches
    // glyph metrics, so re-typeset once they are ready or CJK shows as boxes.
    if (!this.fontsFixed && typeof document !== 'undefined' && document.fonts) {
      if (document.fonts.status === 'loaded' || this.phase > 2) {
        this.fontsFixed = true;
        this.cnTitle.setText('三国吞食天地 II · 赤壁之战');
        this.cnSub.setText('武 士 的 命 运');
      }
    }
    if (this.press) this.press.alpha = 0.35 + 0.65 * Math.abs(Math.sin(this.phase * 2.2));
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
  private cnLabel: Label;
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
    const sub = cnText('选择武将', 10, '#ffd75e');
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

    this.cnLabel = cnText(this.candidateCn(0), 11, '#ffffff');
    this.cnLabel.anchor.set(0.5, 0);
    this.cnLabel.x = VIEW_WIDTH / 2;
    this.cnLabel.y = 172;
    this.container.addChild(this.cnLabel);

    this.statBars = new Graphics();
    this.container.addChild(this.statBars);

    this.desc = text('', 7, '#cfd8e3', 'center');
    this.desc.x = VIEW_WIDTH / 2;
    this.desc.y = 200;
    this.container.addChild(this.desc);

    this.refresh();
    // warm the CJK ranges for the whole roster (see Label.refresh)
    HEROES.forEach((_, i) => {
      const warm = cnText(this.candidateCn(i), 11, '#ffffff');
      warm.visible = false;
      this.container.addChild(warm);
    });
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

  /** Pre-seed every roster name so their glyph ranges start downloading early. */
  private candidateCn(i: number): string {
    const h = HEROES[i] ?? HEROES[0];
    return `${h.cn}　${h.title}`;
  }

  private refresh(): void {
    const h = HEROES[this.cursor];
    this.nameLabel.text = h.name;
    this.cnLabel.setText(`${h.cn}　${h.title}`);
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
  private sub: Label;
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
    this.sub = cnText('', 13, '#ffd75e');
    this.sub.anchor.set(0.5, 0);
    this.sub.x = VIEW_WIDTH / 2;
    this.sub.y = 34;
    this.container.addChild(this.sub);
  }

  public show(stageIdx: number): void {
    const s = STAGES[stageIdx];
    this.label.text = `ROUND ${s.id}  ${s.name}`;
    this.sub.setText(s.cn);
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
  // night sky, warm at the horizon
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    const t = y / VIEW_HEIGHT;
    p.rect(0, y, VIEW_WIDTH, 1, mix(0x140a12, 0x5a2014, Math.pow(t, 2.1)));
  }
  // stars
  for (let i = 0; i < 90; i++) {
    const x = (i * 149) % VIEW_WIDTH;
    const y = (i * 71) % 120;
    if (i % 3 === 0) p.px(x, y, 0xf4e5c4, 140);
    else p.px(x, y, 0x9a8878, 90);
  }
  // crescent moon
  p.ellipse(312, 40, 22, 22, 0xf6e8c8);
  p.ellipse(303, 34, 20, 20, mix(0x2a1020, 0x1c0a14, 0.5));
  // layered mountain ridges with irregular peaks
  const ridges: [number, number, number][] = [
    [124, 0x3a1c2a, 0],
    [142, 0x2c1420, 1],
    [162, 0x1e0d16, 2],
  ];
  for (const [base, col, k] of ridges) {
    let x = -40;
    let seed = 17 + k * 53;
    while (x < VIEW_WIDTH + 40) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const w = 46 + (seed % 54);
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const h = 30 + (seed % (34 - k * 6)) + 12;
      p.poly(
        [
          [x, base],
          [x + w * 0.18, base - h * 0.62],
          [x + w * 0.42, base - h],
          [x + w * 0.62, base - h * 0.7],
          [x + w * 0.84, base - h * 0.34],
          [x + w, base],
        ],
        col
      );
      x += w * 0.82;
    }
  }
  // torii gate
  const gateY = 96;
  const gx = 132;
  p.rect(gx - 34, gateY, 7, 108, 0x1a0b10);
  p.rect(gx + 27, gateY, 7, 108, 0x1a0b10);
  p.poly([[gx - 56, gateY - 2], [gx + 56, gateY - 2], [gx + 50, gateY + 7], [gx - 50, gateY + 7]], 0x240e14);
  p.rect(gx - 48, gateY + 12, 96, 5, 0x240e14);
  p.rect(gx - 2, gateY + 7, 4, 5, 0x240e14);
  p.rect(gx - 46, gateY + 17, 92, 3, 0x1c0a10);
  p.poly([[gx - 58, gateY - 3], [gx + 58, gateY - 3], [gx + 52, gateY - 8], [gx - 52, gateY - 8]], 0x2e1218);
  // war banners flanking the gate
  for (const bx of [48, 336]) {
    p.rect(bx, 78, 3, 126, 0x2a1418);
    p.poly([[bx + 3, 82], [bx + 30, 82], [bx + 30, 132], [bx + 3, 132]], 0x7a1c18);
    p.poly([[bx + 3, 82], [bx + 30, 82], [bx + 30, 88], [bx + 3, 88]], 0xc2a04a);
    p.rect(bx + 10, 96, 12, 12, 0xc23a2e);
    p.rect(bx + 13, 99, 6, 6, 0x2a0808);
  }
  // burning braziers
  for (const bx of [70, 314]) {
    p.poly([[bx - 9, 180], [bx + 9, 180], [bx + 6, 194], [bx - 6, 194]], 0x2a1610);
    p.rect(bx - 8, 176, 16, 5, 0x3c2018);
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      p.poly(
        [
          [bx - 7 + t * 3, 176],
          [bx + (i % 5) - 2, 176 - 10 - (i % 7) * 2],
          [bx + 7 - t * 3, 176],
        ],
        i % 2 === 0 ? 0xe0642a : 0xf6b03a,
        170
      );
    }
    p.ellipse(bx, 172, 18, 20, 0xff8a3a, 40);
  }
  // dark ground with a road
  p.rect(0, 190, VIEW_WIDTH, VIEW_HEIGHT - 190, 0x140a0c);
  for (let x = 0; x < VIEW_WIDTH; x++) {
    const y = 196 + Math.round(Math.sin(x * 0.02) * 3 + Math.sin(x * 0.007) * 4);
    p.rect(x, y, 1, 1, 0x2a1a18);
  }
  for (let i = 0; i < 260; i++) {
    const x = (i * 97) % VIEW_WIDTH;
    const y = 192 + ((i * 53) % (VIEW_HEIGHT - 192));
    p.px(x, y, i % 3 === 0 ? 0x2a1a18 : 0x1a1012);
  }
  // A battlefield, not a row of stick men: solid soldier silhouettes with
  // banner ranks behind them, so the lower frame has depth instead of noise.
  {
    const bands: [number, number, number, number][] = [
      [198, 0x22111a, 8, 0],    // far rank
      [206, 0x170a10, 11, 1],   // mid rank
      [216, 0x0b0608, 15, 2],   // near rank
    ];
    for (const [base, col, hgt, k] of bands) {
      const stride = 46 + k * 14;
      for (let x = 10 + k * 22; x < VIEW_WIDTH + stride; x += stride) {
        const bodyH = hgt * (0.75 + k * 0.1);
        // torso + head as one filled mass, wide enough to read as a figure
        p.poly(
          [
            [x - 4.5, base],
            [x - 4, base - bodyH * 0.7],
            [x - 2.5, base - bodyH],
            [x + 2.5, base - bodyH],
            [x + 4, base - bodyH * 0.7],
            [x + 4.5, base],
          ],
          col
        );
        p.ellipse(x, base - bodyH - 2.6, 3.2, 3.0, col);
        // arms holding a raised polearm
        p.rect(x - 5, base - bodyH * 0.62, 3, 2, col);
        p.stroke(x + 3, base - bodyH * 0.55, x + 7, base - bodyH - 14 - k * 3, 1.6, col);
        // polearm blade
        p.poly([[x + 6, base - bodyH - 16 - k * 3], [x + 8.5, base - bodyH - 22 - k * 3], [x + 9, base - bodyH - 14 - k * 3]], col);
      }
      // tall banner poles between the ranks
      for (let x = 34 + k * 30; x < VIEW_WIDTH; x += 120 - k * 16) {
        const top = base - hgt - 34;
        p.rect(x, top, 2, hgt + 34, col);
        p.poly([[x + 2, top + 1], [x + 17, top + 5], [x + 15, top + 24], [x + 2, top + 20]], col);
        p.poly([[x + 2, top + 1], [x + 17, top + 5], [x + 16, top + 9], [x + 2, top + 5]], 0x8f4a2a);
      }
    }
    // torch line breaks up the mass and adds warm accents
    for (let x = 40; x < VIEW_WIDTH; x += 118) {
      p.ellipse(x, 203, 2.2, 3.2, 0x8a3418, 170);
      p.ellipse(x, 202, 1.4, 2.2, 0xe0642a, 190);
      p.ellipse(x, 201, 0.8, 1.2, 0xffd07a, 220);
    }
  }
  // embers
  for (let i = 0; i < 44; i++) {
    p.px((i * 61) % VIEW_WIDTH, (i * 37) % 190, i % 3 === 0 ? 0xffb347 : 0xff7a2a, 150);
  }
  return p;
}

/**
 * Title lockup, painted at the arcade resolution and blitted 1:1.
 * "WARRIORS" at scale 2 is 8*5*2 + 7*2 = 94px, "OF FATE" is 7*5*3 + 6*3 = 123px,
 * so a 200px plaque holds both with room for the studs.
 */
function buildTitleBanner(): Painter {
  const W = 200;
  const H = 50;
  const p = new Painter(W, H);
  p.rect(0, 0, W, H, 0x101018);
  for (let i = 0; i < W; i += 3) p.rect(i, 0, 2, H, 0x161a24, 120);
  p.rect(0, 0, W, 2, 0xf2c544);
  p.rect(0, H - 2, W, 2, 0xf2c544);
  p.rect(2, 2, W - 4, H - 4, 0x8a1f1b);
  p.rect(5, 5, W - 10, H - 10, 0x6b1512);
  // lacquer highlight + vertical grain
  p.rect(5, 5, W - 10, 2, 0xa8362a);
  for (let x = 10; x < W - 10; x += 12) p.rect(x, 9, 1, H - 18, 0x5a1010, 110);
  // gold corner studs
  for (const [cx, cy] of [[9, 9], [W - 10, 9], [9, H - 10], [W - 10, H - 10]]) {
    p.rect(cx - 1, cy - 1, 3, 3, 0xf2c544);
  }
  const w1 = pixelTextWidth('WARRIORS', 2);
  const w2 = pixelTextWidth('OF FATE', 3);
  drawPixelText(p, 'WARRIORS', Math.round((W - w1) / 2), 9, 0xffe066, 2, {
    outline: 0x2a0808,
    shadow: 0x2a0808,
  });
  drawPixelText(p, 'OF FATE', Math.round((W - w2) / 2), 26, 0xf4f7ff, 3, {
    outline: 0x2a0808,
    shadow: 0x2a0808,
  });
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
