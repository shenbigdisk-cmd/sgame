import { Application } from 'pixi.js';
import { AudioManager } from './AudioManager';
import { Camera } from './Camera';
import { InputManager } from './InputManager';
import { FIXED_DT, GameScreenState, HeroId, VIEW_HEIGHT, VIEW_WIDTH } from './types';
import { SpriteRegistry } from '../graphics/SpriteRegistry';
import { HUD } from '../ui/HUD';
import { World } from '../world/World';

export class Game {
  private app: Application;
  private input = new InputManager();
  private camera = new Camera();
  private audio = new AudioManager();
  private world = new World();
  private hud = new HUD();

  private screen: GameScreenState = 'TITLE';
  private selectedHeroIdx = 0;
  private readonly heroes: HeroId[] = ['guanyu', 'zhangfei', 'zhaoyun', 'huangzhong', 'weiyan'];
  private selectInputCooldown = 0;

  private accumulator = 0;
  private hitstopFrames = 0;
  private tickCount = 0;
  private bonusFramesLeft = 0;
  private bonusBunsEaten = 0;

  constructor(app: Application) {
    this.app = app;
    this.app.stage.addChild(this.world.root);
    this.app.stage.addChild(this.hud.container);

    this.world.onHitstop = (frames) => {
      this.hitstopFrames = Math.max(this.hitstopFrames, frames);
    };

    this.bindTouchControls();
    this.hud.setScreen('TITLE');
    this.app.ticker.add((ticker) => this.onFrame(ticker.deltaMS / 1000));
  }

  private bindTouchControls(): void {
    const touchRoot = document.getElementById('touch-controls');
    const pad = document.getElementById('touch-pad');
    const stick = document.getElementById('touch-stick');
    if (!touchRoot || !pad || !stick) return;

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || location.search.includes('touch=1');
    if (isTouch) touchRoot.classList.add('active');

    pad.addEventListener('pointerdown', (e) => {
      pad.setPointerCapture(e.pointerId);
      updateStick(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.buttons > 0) updateStick(e);
    });
    const resetStick = () => {
      stick.style.left = '44px';
      stick.style.top = '44px';
      this.input.setTouchMove(0, 0);
    };
    pad.addEventListener('pointerup', resetStick);
    pad.addEventListener('pointercancel', resetStick);

    const updateStick = (e: PointerEvent) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-40, Math.min(40, e.clientX - cx));
      const dy = Math.max(-40, Math.min(40, e.clientY - cy));
      stick.style.left = `${44 + dx}px`;
      stick.style.top = `${44 + dy}px`;
      this.input.setTouchMove(dx / 40, dy / 40);
    };

    const buttons = touchRoot.querySelectorAll<HTMLButtonElement>('.touch-btn');
    buttons.forEach((btn) => {
      const act = btn.dataset.action as 'attack' | 'jump' | 'special' | 'musou' | undefined;
      if (!act) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.input.setTouchButton(act, true);
      });
      btn.addEventListener('pointerup', () => this.input.setTouchButton(act, false));
      btn.addEventListener('pointercancel', () => this.input.setTouchButton(act, false));
    });
  }

  private onFrame(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05); // clamp spiral of death
    this.accumulator += dt;

    while (this.accumulator >= FIXED_DT) {
      this.fixedUpdate();
      this.accumulator -= FIXED_DT;
    }
  }

  private fixedUpdate(): void {
    this.tickCount++;
    this.input.update();

    if (this.input.justPressed('mute')) {
      this.audio.toggleMute();
    }
    if (this.input.justPressed('crt')) {
      this.hud.toggleCrt();
    }

    if (this.screen === 'TITLE') {
      if (this.input.anyConfirmPressed()) {
        this.audio.unlock();
        this.audio.playUiSelect();
        this.screen = 'SELECT';
        this.hud.setScreen('SELECT', this.heroes[this.selectedHeroIdx]);
      }
      return;
    }

    if (this.screen === 'SELECT') {
      if (this.selectInputCooldown > 0) this.selectInputCooldown--;
      if (this.selectInputCooldown <= 0) {
        if (this.input.moveX > 0.5) {
          this.selectedHeroIdx = (this.selectedHeroIdx + 1) % this.heroes.length;
          this.selectInputCooldown = 14;
          this.audio.playUiSelect();
        } else if (this.input.moveX < -0.5) {
          this.selectedHeroIdx = (this.selectedHeroIdx - 1 + this.heroes.length) % this.heroes.length;
          this.selectInputCooldown = 14;
          this.audio.playUiSelect();
        }
      }
      this.hud.setScreen('SELECT', this.heroes[this.selectedHeroIdx]);

      if (this.input.anyConfirmPressed()) {
        this.audio.playUiSelect();
        this.startNewRun();
      }
      return;
    }

    if (this.screen === 'PAUSED') {
      if (this.input.justPressed('pause')) {
        this.screen = 'PLAYING';
        this.hud.setScreen('PLAYING');
      }
      return;
    }

    if (this.screen === 'BONUS') {
      this.bonusFramesLeft--;
      if (this.input.justPressed('attack') || this.input.justPressed('jump') || this.input.justPressed('dodge')) {
        this.bonusBunsEaten++;
        this.world.player.score += 150;
        this.audio.playPickup();
      }
      this.hud.updateBonus(this.bonusBunsEaten, Math.max(0, this.bonusFramesLeft));
      if (this.bonusFramesLeft <= 0) {
        this.audio.playGoChime();
        this.screen = 'VICTORY';
        this.hud.setScreen('VICTORY', this.heroes[this.selectedHeroIdx], this.world.player.score);
      }
      return;
    }

    if (this.screen === 'GAME_OVER' || this.screen === 'VICTORY') {
      if (this.input.justPressed('attack') || this.input.justPressed('pause')) {
        this.audio.playUiSelect();
        this.screen = 'SELECT';
        this.hud.setScreen('SELECT', this.heroes[this.selectedHeroIdx]);
      }
      return;
    }

    // PLAYING
    if (this.input.justPressed('pause')) {
      this.screen = 'PAUSED';
      this.hud.setScreen('PAUSED');
      return;
    }

    if (this.hitstopFrames > 0) {
      this.hitstopFrames--;
      // Camera still updates shake during hitstop
      this.camera.update(this.world.player.x);
      return;
    }

    this.world.update(FIXED_DT, this.input, this.camera, this.audio);

    this.hud.updateGameplay(
      this.world.player,
      this.world.getActiveBoss(),
      this.world.waveManager.showGoPromptTimer,
      this.tickCount
    );

    if (this.world.player.dead) {
      this.screen = 'GAME_OVER';
      this.hud.setScreen('GAME_OVER', this.heroes[this.selectedHeroIdx], this.world.player.score);
    } else if (this.world.waveManager.stageCleared) {
      this.bonusFramesLeft = 600;
      this.bonusBunsEaten = 0;
      this.screen = 'BONUS';
      this.hud.setScreen('BONUS', this.heroes[this.selectedHeroIdx], this.world.player.score);
    }
  }

  private startNewRun(): void {
    const heroId = this.heroes[this.selectedHeroIdx];
    this.hitstopFrames = 0;
    this.world.initStage(heroId, this.camera);
    this.screen = 'PLAYING';
    this.hud.setScreen('PLAYING');
  }

  public static async create(mountEl: HTMLElement): Promise<Game> {
    await SpriteRegistry.preload();
    const app = new Application();
    await app.init({
      width: VIEW_WIDTH,
      height: VIEW_HEIGHT,
      backgroundColor: 0x0b0b10,
      roundPixels: true,
      resolution: 2,
      antialias: false,
    });
    mountEl.appendChild(app.canvas);
    return new Game(app);
  }
}
