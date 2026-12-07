import { Application, Container, Sprite, Text, TextStyle } from 'pixi.js';
import { SpriteBank, painterTexture } from '../art/SpriteBank';
import { drawPixelText } from '../art/PixelFont';
import { Painter } from '../art/Painter';
import { Audio } from './Audio';
import { Input } from './Input';
import { FIXED_DT, HEROES, HeroId, VIEW_HEIGHT, VIEW_WIDTH } from './types';
import { STAGES } from '../world/Stages';
import { World } from '../world/World';
import { HUD } from '../ui/HUD';
import { Overlay, SelectScreen, StageCard, TitleScreen } from '../ui/Screens';
import { BootScreen } from '../ui/Boot';
import { BonusScreen } from '../ui/Bonus';

/** Rounds after which the eating interlude plays (0-based stage indices). */
const BONUS_AFTER = [2, 5];

export type GameState =
  | 'BOOT'
  | 'TITLE'
  | 'SELECT'
  | 'STAGE_CARD'
  | 'PLAYING'
  | 'CLEAR'
  | 'GAMEOVER'
  | 'ENDING'
  | 'PAUSE'
  | 'BONUS';

export class Game {
  private app: Application;
  private input = new Input();
  private audio = new Audio();
  private hud = new HUD();
  private world = new World();
  private title = new TitleScreen();
  private select = new SelectScreen();
  private card = new StageCard();
  private overlay = new Overlay();
  private boot = new BootScreen();
  private bonus = new BonusScreen();

  public state: GameState = 'BOOT';
  private hero: HeroId = 'guanyu';
  private stageIndex = 0;
  private lives = 3;
  private totalScore = 0;
  private acc = 0;
  private last = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fade = new Sprite(painterTexture(solid(VIEW_WIDTH, VIEW_HEIGHT, 0x000000)));
  private fadeAlpha = 1;
  private transitionTo: GameState | null = null;
  private cardTimer = 0;
  private clearTimer = 0;
  private comboFlash = 0;
  private bankedScore = 0;
  private finaleEscaped = false;
  private escapedEnding = false;
  private bonusEnding = false;

  constructor(app: Application) {
    this.app = app;
    SpriteBank.init();

    this.app.stage.addChild(this.world.root);
    this.app.stage.addChild(this.boot.container);
    this.app.stage.addChild(this.bonus.container);
    this.app.stage.addChild(this.hud.container);
    this.app.stage.addChild(this.title.container);
    this.app.stage.addChild(this.select.container);
    this.app.stage.addChild(this.card.container);
    this.app.stage.addChild(this.overlay.container);
    this.app.stage.addChild(this.fade);
    this.fade.alpha = 1;

    this.setupTouch();
    this.bindAudioUnlock();
    this.buildHints();
    this.state = 'BOOT';
    this.title.container.visible = false;
    this.select.container.visible = false;
    this.card.container.visible = false;
    this.hud.container.visible = false;
    this.overlay.container.visible = false;
    this.world.root.visible = false;

    this.app.ticker.add(() => this.onFrame());
  }

  private bindAudioUnlock(): void {
    const unlock = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private setupTouch(): void {
    const root = document.getElementById('touch-controls');
    if (!root) return;
    const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (!isTouch) return;
    root.classList.add('active');
    const stick = document.getElementById('touch-stick') as HTMLDivElement | null;
    const pad = document.getElementById('touch-pad') as HTMLDivElement | null;
    if (pad && stick) {
      const move = (e: PointerEvent) => {
        const r = pad.getBoundingClientRect();
        const dx = Math.max(-40, Math.min(40, e.clientX - (r.left + r.width / 2)));
        const dy = Math.max(-40, Math.min(40, e.clientY - (r.top + r.height / 2)));
        stick.style.left = `${44 + dx}px`;
        stick.style.top = `${44 + dy}px`;
        this.input.setTouchAxis(dx / 40, dy / 40);
      };
      pad.addEventListener('pointerdown', (e) => {
        pad.setPointerCapture(e.pointerId);
        move(e);
      });
      pad.addEventListener('pointermove', (e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') move(e);
      });
      const reset = () => {
        stick.style.left = '44px';
        stick.style.top = '44px';
        this.input.setTouchAxis(0, 0);
      };
      pad.addEventListener('pointerup', reset);
      pad.addEventListener('pointercancel', reset);
    }
    root.querySelectorAll<HTMLButtonElement>('.touch-btn').forEach((btn) => {
      const action = btn.dataset.action as 'attack' | 'jump' | 'special' | 'musou' | 'start' | undefined;
      if (!action) return;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        this.audio.unlock();
        this.input.setTouchButton(action === 'musou' ? 'special' : action, true);
      };
      const up = () => this.input.setTouchButton(action === 'musou' ? 'special' : action, false);
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
    });
  }

  private onFrame(): void {
    const now = performance.now();
    if (!this.last) this.last = now;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.hud.setFps(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
    this.acc += dt;
    let steps = 0;
    // Cap catch-up work: on a slow/software renderer a long frame must not
    // snowball into a spiral of simulation steps.
    while (this.acc >= FIXED_DT && steps < 3) {
      this.fixedUpdate();
      this.acc -= FIXED_DT;
      steps++;
    }
    this.renderTick(dt);
  }

  /** Test hook: advance the game exactly one fixed step (headless checks). */
  public stepOnce(): void {
    this.fixedUpdate();
  }

  /** Dev hook (dev builds only): force the stage-clear flow (bonus/ending screens). */
  public devClear(): void {
    const isLast = this.stageIndex === STAGES.length - 1;
    this.finishStage(isLast, false);
  }

  /** Dev hook (dev builds only): jump to a stage, optionally straight to its boss. */
  public devWarp(stageIdx: number, toBoss = false): void {
    this.stageIndex = Math.max(0, Math.min(STAGES.length - 1, stageIdx));
    this.startStage();
    this.state = 'PLAYING';
    this.card.container.visible = false;
    this.controlsPanel(false);
    if (toBoss && this.world.player) {
      const w = this.world as unknown as {
        camera: { x: number };
        jumpToBoss?: () => void;
      };
      void w;
      (this.world as unknown as { skipToBoss: () => void }).skipToBoss();
    }
  }

  /** Test hook: peek at the state machine from the outside. */
  public peek(): {
    state: GameState;
    visible: { boot: boolean; title: boolean; select: boolean; card: boolean; hud: boolean; world: boolean; overlay: boolean };
    stageIndex: number;
    hero: string;
    lives: number;
    score: number;
  } {
    return {
      state: this.state,
      visible: {
        boot: this.boot.container.visible,
        title: this.title.container.visible,
        select: this.select.container.visible,
        card: this.card.container.visible,
        hud: this.hud.container.visible,
        world: this.world.root.visible,
        overlay: this.overlay.container.visible,
      },
      stageIndex: this.stageIndex,
      hero: this.hero,
      lives: this.lives,
      score: this.totalScore + this.bankedScore + (this.world.player ? this.world.player.score : 0),
    };
  }

  private fixedUpdate(): void {
    this.input.update();
    if (this.input.justPressed('mute')) this.audio.setMuted(!this.audio.isMuted());

    switch (this.state) {
      case 'BOOT': {
        if (this.boot.update()) {
          this.boot.container.visible = false;
          this.state = 'TITLE';
          this.title.container.visible = true;
          this.audio.startMusic('field');
          this.fadeAlpha = 1;
        }
        break;
      }
      case 'TITLE': {
        this.title.update(FIXED_DT);
        if (this.selectStage()) break;
        if (this.input.anyStart()) {
          this.audio.unlock();
          this.audio.play('start');
          this.enterSelect();
        }
        break;
      }
      case 'SELECT': {
        this.select.update(FIXED_DT);
        // left/right (or up/down) cycles the roster, attack confirms
        const dir = this.input.consumeDash();
        let step = 0;
        if (dir !== 0) step = dir;
        else if (this.input.justPressedDir('left')) step = -1;
        else if (this.input.justPressedDir('right')) step = 1;
        else if (this.input.justPressedDir('up')) step = -1;
        else if (this.input.justPressedDir('down')) step = 1;
        if (step !== 0) {
          this.select.move(step);
          this.audio.play('select');
        }
        if (this.input.justPressed('attack') || this.input.justPressed('start')) {
          this.audio.play('start');
          this.hero = this.select.hero;
          this.lives = 3;
          this.totalScore = 0;
          this.stageIndex = 0;
          this.startStage();
        }
        break;
      }
      case 'STAGE_CARD': {
        this.card.update();
        this.cardTimer--;
        if (this.cardTimer <= 0 || this.input.justPressed('start')) {
          this.state = 'PLAYING';
          this.card.container.visible = false;
          this.audio.startMusic(STAGES[this.stageIndex].music);
        }
        break;
      }
      case 'PLAYING': {
        if (this.input.justPressed('pause')) {
          this.state = 'PAUSE';
          this.overlay.show('pause', this.totalScore);
          break;
        }
        this.world.update(FIXED_DT, this.input, this.audio);
        for (const ev of this.world.takeEvents()) this.onWorldEvent(ev);
        this.syncHud();
        if (this.world.player.deadFlag) {
          this.lives--;
          if (this.lives <= 0) {
            this.state = 'GAMEOVER';
            this.audio.stopMusic();
            this.overlay.show('gameover', this.totalScore);
            this.fadeAlpha = 1;
          } else {
            this.startStage();
          }
        }
        break;
      }
      case 'BONUS': {
        const pressed = this.input.justPressed('attack');
        if (this.bonus.update(pressed)) {
          if (this.bonus.done && this.bonusEnding) {
            this.bonusEnding = false;
            this.bonus.hide();
            this.totalScore += this.bonus.score;
            this.audio.play('fanfare');
            this.stageIndex++;
            this.startStage();
          }
        }
        break;
      }
      case 'ENDING': {
        if (this.escapedEnding) {
          if (this.input.anyStart()) {
            this.audio.play('start');
            this.enterSelect();
          }
        }
        break;
      }
      case 'CLEAR': {
        this.clearTimer--;
        if (this.clearTimer <= 0 || this.input.anyStart()) {
          if (this.stageIndex >= STAGES.length - 1) {
            this.state = 'ENDING';
            this.overlay.show('ending', this.totalScore);
          } else {
            this.stageIndex++;
            this.startStage();
          }
        }
        break;
      }
      case 'PAUSE': {
        // the fixed step is frozen while paused; nothing else should advance
        if (this.input.justPressed('pause') || this.input.justPressed('start')) {
          this.state = 'PLAYING';
          this.overlay.hide();
        }
        break;
      }
      case 'GAMEOVER': {
        if (this.input.anyStart()) {
          this.audio.play('start');
          this.enterSelect();
        }
        break;
      }
      default:
        break;
    }

    // fades
    if (this.transitionTo) {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + FIXED_DT * 4);
      if (this.fadeAlpha >= 1) {
        const next = this.transitionTo;
        this.transitionTo = null;
        this.state = next;
        this.afterFade(next);
      }
    } else if (this.state !== 'BOOT' && this.activeBootCount() === 0) {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - FIXED_DT * 2.5);
    }

    if (this.comboFlash > 0) this.comboFlash--;
    if (this.hintTimer > 0) {
      this.hintTimer--;
      if (this.hintTimer === 0 && this.hint) this.hint.visible = false;
    }
  }

  /** The boot loader pumps the sheet builder while its screen is up. */
  private activeBootCount(): number {
    return this.boot.container.visible ? 1 : 0;
  }

  private afterFade(next: GameState): void {
    if (next === 'TITLE') {
      this.title.container.visible = true;
      this.boot.container.visible = false;
      this.select.container.visible = false;
      this.overlay.hide();
      this.card.container.visible = false;
      this.world.clear();
      this.world.root.visible = false;
      this.hud.container.visible = false;
      this.audio.startMusic('field');
    } else if (next === 'SELECT') {
      this.select.container.visible = true;
      this.title.container.visible = false;
      this.overlay.hide();
      this.hud.container.visible = false;
    }
  }

  /** Title-screen stage select: S / F1 cycles the campaign start point. */
  private selectStage(): boolean {
    if (this.input.justPressed('stageSelect') && !this.selectVisible) {
      this.stageIndex = (this.stageIndex + 1) % STAGES.length;
      this.card.show(this.stageIndex);
      this.audio.play('select');
      void this.card; // the card is ticked from renderTick while the title is up
      return true;
    }
    return false;
  }

  private get selectVisible(): boolean {
    return this.select.container.visible;
  }

  private enterSelect(): void {
    this.transitionTo = 'SELECT';
    this.title.container.visible = true;
  }

  private startStage(): void {
    const script = STAGES[this.stageIndex];
    this.bankedScore = 0;
    this.world.root.visible = true;
    this.bonus.hide();
    SpriteBank.ensure(`hero:${this.hero}`);
    for (const w of script.waves) for (const g of w.enemies) SpriteBank.ensure(`enemy:${g.kind}`);
    SpriteBank.ensure(`enemy:${script.boss.kind}`);
    this.world.load(script, this.hero);
    this.world.player.lives = this.lives;
    this.world.player.score = 0;
    this.hud.container.visible = true;
    this.hud.setHero(this.hero);
    this.hud.setStage(`ROUND ${script.id}  ${script.name}`, script.cn);
    this.overlay.hide();
    this.card.show(this.stageIndex);
    this.controlsPanel(this.stageIndex === 0);
    this.cardTimer = 190;
    this.state = 'STAGE_CARD';
    this.audio.stopMusic();
    this.select.container.visible = false;
    this.title.container.visible = false;
    this.hud.showGo(false);
    this.hud.setBoss('', '', '', 1);
  }

  /** First-run control hints, auto-hidden after a few seconds. */
  private controlsPanel(show: boolean): void {
    if (this.hint) {
      this.hint.visible = show;
      this.hintTimer = show ? 320 : 0;
    }
  }

  private hint: Container | null = null;
  private hintTimer = 0;

  private buildHints(): void {
    const c = new Container();
    const W = 336;
    const p = new Painter(W, 22);
    p.rect(0, 0, W, 22, 0x080a10, 200);
    p.rect(0, 0, W, 1, 0x6d5730);
    p.rect(0, 21, W, 1, 0x6d5730);
    drawPixelText(p, 'J ATTACK  K JUMP  L MUSOU  J+K DESPERATION', 4, 3, 0xffe066, 1, { outline: 0x000000 });
    drawPixelText(p, 'WALK INTO A FOE TO GRAB - DOUBLE TAP DASH - HORSE RIDE', 4, 12, 0xd9e2ef, 1, { outline: 0x000000 });
    c.addChild(new Sprite(painterTexture(p)));
    c.x = Math.round((VIEW_WIDTH - W) / 2);
    c.y = 144;
    c.visible = false;
    this.hint = c;
    this.app.stage.addChild(c);
  }

  private onWorldEvent(ev: ReturnType<World['takeEvents']>[number]): void {
    switch (ev.type) {
      case 'boss-appear':
        this.hud.setBoss(ev.enemy.name, ev.enemy.cnName, ev.enemy.enemyKind, 1);
        this.hud.showGo(false);
        this.audio.play('roar');
        this.audio.startMusic('boss');
        break;
      case 'boss-down':
        this.hud.setBoss('', '', '', 1);
        this.audio.stopMusic();
        this.audio.play('fanfare');
        break;
      case 'finale-appear':
        this.hud.setBoss(ev.enemy.name, ev.enemy.cnName, ev.enemy.enemyKind, 1);
        this.hud.showGo(false);
        break;
      case 'boss-escape':
        this.hud.setBoss('', '', '', 1);
        this.finaleEscaped = true;
        break;
      case 'stage-clear':
        break;
      case 'go':
        this.hud.showGo(true);
        break;
      case 'wave-start':
        this.hud.showGo(false);
        break;
      case 'player-dead':
        break;
      case 'vfx-hit':
        this.comboFlash = 6;
        break;
      default:
        break;
    }

    // --- round transitions -------------------------------------------------
    const isLastStage = this.stageIndex === STAGES.length - 1;
    const finalePending = Boolean(this.world.script.finale) && !this.world.finaleActive;

    // Lu Bu is down but Cao Cao still has to be caught: keep playing
    if (ev.type === 'boss-down' && finalePending) return;

    // the escape timer ran out: Cao Cao got away, so the ending is the "spared" one
    if (ev.type === 'boss-escape' || this.world.escaped) {
      this.finishStage(isLastStage, this.finaleEscaped);
      return;
    }

    if (ev.type !== 'boss-down') return;

    const ending = isLastStage;
    this.finishStage(false, ending);
    if (!ending) return;
  }

  /** Bank the score, show the clear panel and line up the next round. */
  private finishStage(ending: boolean, escaped: boolean): void {
    if (this.state === 'CLEAR' || this.state === 'ENDING') return;
    this.bankedScore = 0;
    this.totalScore += this.world.player.score;
    this.clearTimer = 190;
    this.overlay.hide();
    this.audio.stopMusic();
    if (ending) {
      this.state = 'ENDING';
      this.escapedEnding = escaped;
      this.overlay.show(escaped ? 'escaped' : 'ending', this.totalScore);
    } else if (BONUS_AFTER.includes(this.stageIndex + 1)) {
      this.state = 'BONUS';
      this.bonusEnding = true;
      this.world.root.visible = false;
      this.hud.container.visible = false;
      this.audio.stopMusic();
      this.audio.startMusic('field');
      this.bonus.start(this.hero);
    } else {
      this.state = 'CLEAR';
      this.overlay.show('clear', this.totalScore, `NEXT  ${STAGES[this.stageIndex + 1].name}`);
      this.audio.play('fanfare');
    }
  }

  private syncHud(): void {
    const p = this.world.player;
    this.hud.update(
      this.totalScore + this.bankedScore + p.score,
      p.hp,
      p.maxHp,
      p.musou,
      p.maxMusou,
      this.lives,
      p.combo,
      p.comboTimer
    );
    if (this.world.boss) {
      this.hud.setBoss(this.world.boss.name, this.world.boss.cnName, this.world.boss.enemyKind, this.world.bossRatio());
    }
    this.hud.setTimer(this.world.finaleActive && this.world.finaleTimer > 0 ? this.world.finaleTimer / 60 : null);
    if (this.world.goTimer > 0) {
      this.world.goTimer--;
      this.hud.showGo(Math.floor(this.world.goTimer / 8) % 2 === 0);
    } else {
      this.hud.showGo(false);
    }
    void this.comboFlash;
  }

  private renderTick(dt: number): void {
    if (this.state === 'TITLE') {
      this.card.update();
      if (this.cardTimer > 0) this.cardTimer--;
    }
    this.fade.alpha = this.fadeAlpha;
    void dt;
  }

  /** Boot the Pixi application and the game into the given container. */
  static async create(mount: HTMLElement): Promise<Game> {
    const app = new Application();
    // Backing store = 384x216 * N so every logical pixel is N device pixels.
    // CSS size is then set to the biggest integer multiple that fits the screen,
    // which keeps the arcade image pixel-perfect at any window size.
    const dpr = window.devicePixelRatio || 1;
    const RENDER_SCALE = dpr >= 2 ? 2 : 1;
    await app.init({
      width: VIEW_WIDTH,
      height: VIEW_HEIGHT,
      background: 0x05070c,
      antialias: false,
      roundPixels: true,
      resolution: RENDER_SCALE,
      autoDensity: false,
    });
    app.canvas.style.imageRendering = 'pixelated';
    const fit = (): void => {
      const vw = window.innerWidth || VIEW_WIDTH;
      const vh = window.innerHeight || VIEW_HEIGHT;
      const k = Math.max(1, Math.min(vw / VIEW_WIDTH, vh / VIEW_HEIGHT));
      // snap to whole device pixels to avoid shimmering
      const scale = Math.max(1, Math.floor(k * RENDER_SCALE) / RENDER_SCALE);
      app.canvas.style.width = `${Math.round(VIEW_WIDTH * scale)}px`;
      app.canvas.style.height = `${Math.round(VIEW_HEIGHT * scale)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    mount.appendChild(app.canvas);
    // Let the bundled CJK subset finish loading before any Pixi Text is measured.
    try {
      if (document.fonts) {
        await document.fonts.load('700 40px "Noto Sans SC"', '三國吞食天地赤壁之戰士命的選擇武將・');
        await document.fonts.ready;
      }
    } catch {
      /* fonts are optional */
    }
    const game = new Game(app);
    void drawPixelText;
    void Painter;
    void Text;
    void TextStyle;
    void HEROES;
    if (import.meta.env.DEV) {
      (window as unknown as { __game: Game }).__game = game;
    }
    return game;
  }
}

function solid(w: number, h: number, color: number) {
  const p = new Painter(w, h);
  p.rect(0, 0, w, h, color);
  return p;
}
