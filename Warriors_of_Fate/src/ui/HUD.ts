import { ColorMatrixFilter, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { getHeroVisualConfig } from '../graphics/ProceduralSprites';
import { FighterRig, SpriteRegistry } from '../graphics/SpriteRegistry';
import { GameScreenState, HERO_CONFIGS, HeroId, VIEW_HEIGHT, VIEW_WIDTH } from '../core/types';

export class HUD {
  public container = new Container();

  private gameplayHud = new Container();
  private overlayLayer = new Container();

  // Gameplay HUD elements
  private portraitGfx = new Graphics();
  private heroNameText: Text;
  private hpBarFill = new Graphics();
  private hpTrailFill = new Graphics();
  private trailHpRatio = 1;
  private musouBarFill = new Graphics();
  private scoreText: Text;
  private statusText: Text;

  private comboContainer = new Container();
  private comboCountText: Text;
  private rankText: Text;

  private bossContainer = new Container();
  private bossNameText: Text;
  private bossHpFill = new Graphics();

  private goArrowText: Text;
  private controlsHintText: Text;
  private crtOverlay = new Graphics();
  public crtEnabled = false;

  // Bonus stage state
  private bonusCountText: Text | null = null;
  private bonusTimerText: Text | null = null;
  private bonusBarFill: Graphics | null = null;
  private selectCards: { id: HeroId; bg: Graphics; rig: FighterRig }[] = [];
  private currentScreen: GameScreenState | null = null;
  private lastSelectedHero: HeroId = 'guanyu';

  constructor() {
    this.container.addChild(this.gameplayHud);
    this.container.addChild(this.overlayLayer);

    // Hero Name
    this.heroNameText = new Text({
      text: 'GUAN YU',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 11,
        fontWeight: 'bold',
        fill: '#ffffff',
        stroke: { color: '#000000', width: 3 },
      }),
    });
    this.heroNameText.x = 50;
    this.heroNameText.y = 8;

    // HP Bar Frame
    const hpFrame = new Graphics();
    hpFrame.rect(48, 22, 164, 12);
    hpFrame.fill(0x1a1a22);
    hpFrame.stroke({ width: 1.5, color: 0xf1c40f });

    // Musou Bar Frame
    const musouFrame = new Graphics();
    musouFrame.rect(48, 37, 134, 7);
    musouFrame.fill(0x1a1a22);
    musouFrame.stroke({ width: 1, color: 0x5dade2 });

    // Portrait frame
    const portFrame = new Graphics();
    portFrame.rect(10, 8, 34, 36);
    portFrame.fill(0x1f2833);
    portFrame.stroke({ width: 2, color: 0xd4af37 });

    this.scoreText = new Text({
      text: 'SCORE 000000',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 12,
        fontWeight: 'bold',
        fill: '#ffe066',
        stroke: { color: '#000000', width: 3 },
      }),
    });
    this.scoreText.anchor.set(1, 0);
    this.scoreText.x = VIEW_WIDTH - 12;
    this.scoreText.y = 10;

    this.statusText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 9,
        fontWeight: 'bold',
        fill: '#85c1e9',
        stroke: { color: '#000000', width: 2.5 },
      }),
    });
    this.statusText.x = 48;
    this.statusText.y = 47;

    this.gameplayHud.addChild(
      portFrame,
      this.portraitGfx,
      this.heroNameText,
      hpFrame,
      this.hpTrailFill,
      this.hpBarFill,
      musouFrame,
      this.musouBarFill,
      this.scoreText,
      this.statusText
    );

    // Combo Counter
    this.comboCountText = new Text({
      text: '0 HIT',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 16,
        fontWeight: 'bold',
        fill: '#ff9f1c',
        stroke: { color: '#000000', width: 3.5 },
      }),
    });
    this.comboCountText.anchor.set(1, 0);
    this.rankText = new Text({
      text: 'D',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 22,
        fontWeight: 'bold',
        fill: '#ff595e',
        stroke: { color: '#000000', width: 4 },
      }),
    });
    this.rankText.anchor.set(1, 0);
    this.rankText.y = 18;
    this.comboContainer.addChild(this.comboCountText, this.rankText);
    this.comboContainer.x = VIEW_WIDTH - 14;
    this.comboContainer.y = 32;
    this.comboContainer.visible = false;
    this.gameplayHud.addChild(this.comboContainer);

    // Boss HP Bar
    const bossFrame = new Graphics();
    bossFrame.rect(VIEW_WIDTH / 2 - 140, VIEW_HEIGHT - 28, 280, 12);
    bossFrame.fill(0x1a1a22);
    bossFrame.stroke({ width: 1.5, color: 0xe74c3c });
    this.bossNameText = new Text({
      text: 'GENERAL LI DIAN (李典)',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 10,
        fontWeight: 'bold',
        fill: '#ffffff',
        stroke: { color: '#000000', width: 3 },
      }),
    });
    this.bossNameText.anchor.set(0.5, 1);
    this.bossNameText.x = VIEW_WIDTH / 2;
    this.bossNameText.y = VIEW_HEIGHT - 30;
    this.bossContainer.addChild(bossFrame, this.bossHpFill, this.bossNameText);
    this.bossContainer.visible = false;
    this.gameplayHud.addChild(this.bossContainer);

    // GO -> Prompt
    this.goArrowText = new Text({
      text: 'GO ->',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 22,
        fontWeight: 'bold',
        fill: '#ffe066',
        stroke: { color: '#922b21', width: 4 },
      }),
    });
    this.goArrowText.anchor.set(1, 0.5);
    this.goArrowText.x = VIEW_WIDTH - 20;
    this.goArrowText.y = 120;
    this.goArrowText.visible = false;
    this.gameplayHud.addChild(this.goArrowText);

    // Subtle bottom-left controls hint
    this.controlsHintText = new Text({
      text: 'WASD:Move  J:Atk  K:Jump  Shift:Dodge  L:Spc  U:Musou  M:Mute  F2:CRT',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 8.5,
        fill: '#d5d8dc',
        stroke: { color: '#000000', width: 2 },
      }),
    });
    this.controlsHintText.x = 8;
    this.controlsHintText.y = VIEW_HEIGHT - 12;
    this.gameplayHud.addChild(this.controlsHintText);

    // CRT Scanline overlay
    for (let y = 0; y < VIEW_HEIGHT; y += 2) {
      this.crtOverlay.rect(0, y, VIEW_WIDTH, 1);
    }
    this.crtOverlay.fill({ color: 0x000000, alpha: 0.22 });
    this.crtOverlay.visible = false;
    this.container.addChild(this.crtOverlay);
  }

  public toggleCrt(): boolean {
    this.crtEnabled = !this.crtEnabled;
    this.crtOverlay.visible = this.crtEnabled;
    return this.crtEnabled;
  }

  public updateGameplay(
    player: Player,
    boss: Enemy | null,
    showGoTimer: number,
    tick: number
  ): void {
    const cfg = player.heroConfig;
    this.heroNameText.text = `${cfg.name.toUpperCase()} (${cfg.cnName})`;

    // Portrait icon
    this.portraitGfx.clear();
    this.portraitGfx.rect(14, 12, 26, 28);
    this.portraitGfx.fill(cfg.colorPrimary);
    this.portraitGfx.circle(27, 23, 7);
    this.portraitGfx.fill(cfg.id === 'guanyu' ? 0xd96b52 : 0xf2c9a5);
    this.portraitGfx.rect(20, 14, 14, 4);
    this.portraitGfx.fill(cfg.colorAccent);

    // HP & Trail
    const hpRatio = Math.max(0, player.hp / player.maxHp);
    if (this.trailHpRatio > hpRatio) {
      this.trailHpRatio = Math.max(hpRatio, this.trailHpRatio - 0.008);
    } else {
      this.trailHpRatio = hpRatio;
    }

    this.hpTrailFill.clear();
    this.hpTrailFill.rect(50, 24, Math.round(160 * this.trailHpRatio), 8);
    this.hpTrailFill.fill(0xf39c12);

    this.hpBarFill.clear();
    this.hpBarFill.rect(50, 24, Math.round(160 * hpRatio), 8);
    this.hpBarFill.fill(hpRatio > 0.3 ? 0x2ecc71 : 0xe74c3c);

    // Musou
    const mRatio = Math.max(0, player.musou / player.maxMusou);
    this.musouBarFill.clear();
    this.musouBarFill.rect(50, 38.5, Math.round(130 * mRatio), 4);
    this.musouBarFill.fill(mRatio >= 1 ? (Math.floor(tick / 6) % 2 === 0 ? 0xf1c40f : 0xffffff) : 0x3498db);

    this.scoreText.text = `SCORE ${String(player.score).padStart(6, '0')}`;

    const statuses: string[] = [];
    if (player.isMounted) statuses.push('MOUNTED');
    if (player.hasWeapon) statuses.push(`QINGGANG (${player.weaponDurability})`);
    if (mRatio >= 1) statuses.push('[U] MUSOU READY!');
    this.statusText.text = statuses.join(' | ');

    // Combo
    if (player.comboCount >= 2) {
      this.comboContainer.visible = true;
      this.comboCountText.text = `${player.comboCount} HIT`;
      this.rankText.text = player.getStyleRank();
    } else {
      this.comboContainer.visible = false;
    }

    // Boss HP
    if (boss) {
      this.bossContainer.visible = true;
      this.bossNameText.text = boss.displayName;
      const bRatio = Math.max(0, boss.hp / boss.maxHp);
      this.bossHpFill.clear();
      this.bossHpFill.rect(VIEW_WIDTH / 2 - 138, VIEW_HEIGHT - 26, Math.round(276 * bRatio), 8);
      this.bossHpFill.fill(0xc0392b);
    } else {
      this.bossContainer.visible = false;
    }

    // GO -> blinking
    this.goArrowText.visible = showGoTimer > 0 && Math.floor(tick / 12) % 2 === 0;
  }

  public setScreen(screen: GameScreenState, selectedHero: HeroId = 'guanyu', score = 0): void {
    this.gameplayHud.visible = screen === 'PLAYING' || screen === 'PAUSED';

    if (this.currentScreen === screen && (screen !== 'SELECT' || this.lastSelectedHero === selectedHero)) {
      if (screen === 'SELECT') {
        this.selectCards.forEach((c) => c.rig.renderPose('IDLE', performance.now() / 1000, false, false, false));
      }
      return;
    }

    this.currentScreen = screen;
    this.lastSelectedHero = selectedHero;
    this.overlayLayer.removeChildren();
    this.selectCards = [];

    if (screen === 'PLAYING') return;

    const bg = new Graphics();
    bg.rect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    bg.fill({ color: screen === 'SELECT' ? 0x000000 : 0x0b0c12, alpha: screen === 'PAUSED' ? 0.65 : screen === 'SELECT' ? 1 : 0.88 });
    this.overlayLayer.addChild(bg);

    if (screen === 'TITLE') {
      this.buildTitleScreen();
    } else if (screen === 'SELECT') {
      this.buildSelectScreen(selectedHero);
    } else if (screen === 'BONUS') {
      this.buildBonusScreen(selectedHero);
    } else if (screen === 'PAUSED') {
      this.buildCenteredMessage('PAUSED', 'Press ESC or ENTER to Resume', '#f1c40f');
    } else if (screen === 'GAME_OVER') {
      this.buildCenteredMessage('DEFEATED', `Final Score: ${score}  |  Press J or ENTER to Retry`, '#e74c3c');
    } else if (screen === 'VICTORY') {
      this.buildCenteredMessage(
        'STAGE 1 CLEARED!',
        `Battle of Bowang Won! Score: ${score}  |  Press J or ENTER to Play Again`,
        '#2ecc71'
      );
    }
  }

  private buildTitleScreen(): void {
    const title = new Text({
      text: 'DYNASTY STRIKER',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 34,
        fontWeight: 'bold',
        fill: '#f1c40f',
        stroke: { color: '#922b21', width: 6 },
      }),
    });
    title.anchor.set(0.5);
    title.x = VIEW_WIDTH / 2;
    title.y = 95;

    const sub = new Text({
      text: '三国吞食天地 Web  —  Battle of Bowang',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 13,
        fill: '#ecf0f1',
      }),
    });
    sub.anchor.set(0.5);
    sub.x = VIEW_WIDTH / 2;
    sub.y = 135;

    const controls = new Text({
      text: 'WASD / Arrows: Move (Double-tap: Dash)\nJ: Attack / Grab-Throw   K: Jump   Shift: Dodge\nL (or J+K): Special   U: Musou Ultimate   F1: Debug',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 11,
        fill: '#aeb6bf',
        align: 'center',
        lineHeight: 18,
      }),
    });
    controls.anchor.set(0.5);
    controls.x = VIEW_WIDTH / 2;
    controls.y = 215;

    const prompt = new Text({
      text: 'PRESS J OR ENTER TO START',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 15,
        fontWeight: 'bold',
        fill: '#ffe066',
      }),
    });
    prompt.anchor.set(0.5);
    prompt.x = VIEW_WIDTH / 2;
    prompt.y = 300;

    this.overlayLayer.addChild(title, sub, controls, prompt);
  }

  private buildSelectScreen(selectedHero: HeroId): void {
    const heroes: HeroId[] = ['guanyu', 'zhangfei', 'zhaoyun', 'huangzhong', 'weiyan'];
    const cnLabels: Record<HeroId, string> = {
      guanyu: '關羽',
      zhangfei: '張飛',
      zhaoyun: '趙雲',
      huangzhong: '黄忠',
      weiyan: '魏延',
    };

    const desatFilter = new ColorMatrixFilter();
    desatFilter.desaturate();
    desatFilter.brightness(0.75, false);

    heroes.forEach((id, idx) => {
      const cx = 76 + idx * 122;
      const isSelected = id === selectedHero;

      // Traditional Chinese name above portrait
      const cnText = new Text({
        text: cnLabels[id],
        style: new TextStyle({
          fontFamily: '"Noto Serif TC", "PMingLiU", "SimSun", serif',
          fontSize: 22,
          fontWeight: 'bold',
          fill: isSelected ? '#ffe066' : '#ffffff',
        }),
      });
      cnText.anchor.set(0.5);
      cnText.x = cx;
      cnText.y = 20;
      this.overlayLayer.addChild(cnText);

      // Portrait frame (112x176)
      const boxW = 110;
      const boxH = 176;
      const boxX = cx - boxW / 2;
      const boxY = 38;

      const frameBg = new Graphics();
      frameBg.rect(boxX, boxY, boxW, boxH);
      frameBg.fill(isSelected ? 0x9e9d24 : 0x6b6b6b);
      this.overlayLayer.addChild(frameBg);

      const portraitTex = SpriteRegistry.getPortrait(id);
      if (portraitTex) {
        const pSprite = new Sprite(portraitTex);
        pSprite.x = boxX + 2;
        pSprite.y = boxY + 2;
        pSprite.width = boxW - 4;
        pSprite.height = boxH - 4;
        if (!isSelected) {
          pSprite.filters = [desatFilter];
        }
        this.overlayLayer.addChild(pSprite);
      }

      const border = new Graphics();
      border.rect(boxX, boxY, boxW, boxH);
      border.stroke({ width: isSelected ? 2.5 : 1.5, color: isSelected ? 0xffe066 : 0xffffff });
      this.overlayLayer.addChild(border);

      // Standing fighter rig below portrait
      const rig = SpriteRegistry.createFighterRig(id, getHeroVisualConfig(id));
      rig.x = cx;
      rig.y = 304;
      rig.scale.set(1.55);
      rig.renderPose('IDLE', 0, false, false, false);
      this.overlayLayer.addChild(rig);
      this.selectCards.push({ id, bg: border, rig });

      // 1P green arrow indicator under selected character
      if (isSelected) {
        const arrow = new Graphics();
        arrow.poly([cx, 272, cx - 10, 284, cx - 4, 284, cx - 4, 292, cx + 4, 292, cx + 4, 284, cx + 10, 284]);
        arrow.fill(0x2ecc71);
        arrow.stroke({ width: 1.5, color: 0x0b3d1e });
        this.overlayLayer.addChild(arrow);

        const p1 = new Text({
          text: '1P',
          style: new TextStyle({
            fontFamily: 'monospace',
            fontSize: 18,
            fontWeight: 'bold',
            fill: '#2ecc71',
            stroke: { color: '#000000', width: 4 },
          }),
        });
        p1.anchor.set(0.5);
        p1.x = cx;
        p1.y = 304;
        this.overlayLayer.addChild(p1);
      }
    });

    const activeCfg = HERO_CONFIGS[selectedHero];
    const footer = new Text({
      text: `${activeCfg.name} — ${activeCfg.specialName}   |   A/D: Choose   J/ENTER: Start`,
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 11,
        fontWeight: 'bold',
        fill: '#ffe066',
      }),
    });
    footer.anchor.set(0.5);
    footer.x = VIEW_WIDTH / 2;
    footer.y = VIEW_HEIGHT - 16;
    this.overlayLayer.addChild(footer);
  }

  public updateBonus(bunsEaten: number, framesLeft: number): void {
    if (this.bonusCountText) {
      this.bonusCountText.text = `BUNS EATEN: ${bunsEaten}`;
    }
    if (this.bonusTimerText) {
      this.bonusTimerText.text = `TIME: ${(framesLeft / 60).toFixed(1)}s`;
    }
    if (this.bonusBarFill) {
      const ratio = Math.min(1, bunsEaten / 40);
      this.bonusBarFill.clear();
      this.bonusBarFill.rect(VIEW_WIDTH / 2 - 120, 220, Math.round(240 * ratio), 14);
      this.bonusBarFill.fill(0xf1c40f);
    }
  }

  private buildBonusScreen(heroId: HeroId): void {
    const title = new Text({
      text: 'BONUS STAGE: MEAT BUN CONTEST!',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 20,
        fontWeight: 'bold',
        fill: '#ffe066',
        stroke: { color: '#922b21', width: 4 },
      }),
    });
    title.anchor.set(0.5);
    title.x = VIEW_WIDTH / 2;
    title.y = 44;

    const sub = new Text({
      text: '吃包子大赛 — Mash J / K / SPACE as fast as you can!',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 11,
        fill: '#ecf0f1',
      }),
    });
    sub.anchor.set(0.5);
    sub.x = VIEW_WIDTH / 2;
    sub.y = 74;

    const rig = SpriteRegistry.createFighterRig(heroId, getHeroVisualConfig(heroId));
    rig.x = VIEW_WIDTH / 2;
    rig.y = 170;
    rig.scale.set(2.0);
    rig.renderPose('ATTACK_1', 0, false, false, false);

    this.bonusCountText = new Text({
      text: 'BUNS EATEN: 0',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 18,
        fontWeight: 'bold',
        fill: '#2ecc71',
      }),
    });
    this.bonusCountText.anchor.set(0.5);
    this.bonusCountText.x = VIEW_WIDTH / 2;
    this.bonusCountText.y = 195;

    const barFrame = new Graphics();
    barFrame.rect(VIEW_WIDTH / 2 - 122, 218, 244, 18);
    barFrame.fill(0x1a1a22);
    barFrame.stroke({ width: 2, color: 0xf1c40f });

    this.bonusBarFill = new Graphics();

    this.bonusTimerText = new Text({
      text: 'TIME: 10.0s',
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 16,
        fontWeight: 'bold',
        fill: '#ff595e',
      }),
    });
    this.bonusTimerText.anchor.set(0.5);
    this.bonusTimerText.x = VIEW_WIDTH / 2;
    this.bonusTimerText.y = 264;

    this.overlayLayer.addChild(
      title,
      sub,
      rig,
      this.bonusCountText,
      barFrame,
      this.bonusBarFill,
      this.bonusTimerText
    );
  }

  private buildCenteredMessage(titleStr: string, subStr: string, color: string): void {
    const t = new Text({
      text: titleStr,
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 30,
        fontWeight: 'bold',
        fill: color,
        stroke: { color: '#000000', width: 5 },
      }),
    });
    t.anchor.set(0.5);
    t.x = VIEW_WIDTH / 2;
    t.y = VIEW_HEIGHT / 2 - 24;

    const s = new Text({
      text: subStr,
      style: new TextStyle({
        fontFamily: 'monospace',
        fontSize: 12,
        fill: '#ecf0f1',
      }),
    });
    s.anchor.set(0.5);
    s.x = VIEW_WIDTH / 2;
    s.y = VIEW_HEIGHT / 2 + 24;

    this.overlayLayer.addChild(t, s);
  }
}
