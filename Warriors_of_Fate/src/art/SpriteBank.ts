import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { AnimName, FighterSprites, buildFighterSheet, RiderSprites, buildRiderSheet } from './FighterArt';
import { Chars } from './Chars';
import { Painter } from './Painter';

const ATLAS_COLS = 12;

export interface RuntimeSheet {
  frames: Record<string, Texture[]>;
  frameW: number;
  frameH: number;
  anchorX: number;
  anchorY: number;
}

function painterToTexture(p: Painter): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = p.w;
  canvas.height = p.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const img = ctx.createImageData(p.w, p.h);
  img.data.set(p.data);
  ctx.putImageData(img, 0, 0);
  const source = new CanvasSource({ resource: canvas, scaleMode: 'nearest', autoDensity: false });
  return new Texture({ source });
}

/** Packs every animation of a sheet into a single texture atlas. */
function sheetToRuntime(sheet: FighterSprites, prefix?: string): RuntimeSheet {
  const all: { name: string; painter: Painter }[] = [];
  for (const [name, arr] of Object.entries(sheet.anims)) {
    for (const f of arr) all.push({ name, painter: f });
  }
  // Scaled frames can be a pixel wider/taller than the nominal frame size, so
  // the cell size must be the real maximum or blits spill into the next cell.
  const cellW = Math.max(sheet.frameW, ...all.map((e) => e.painter.w));
  const cellH = Math.max(sheet.frameH, ...all.map((e) => e.painter.h));
  const cols = ATLAS_COLS;
  const rows = Math.ceil(all.length / cols);
  const atlas = new Painter(cols * cellW, rows * cellH);
  const frames: Record<string, Texture[]> = {};
  let tex: Texture | null = null;
  const pending: { name: string; rect: Rectangle }[] = [];
  all.forEach((entry, i) => {
    const cx = (i % cols) * cellW;
    const cy = Math.floor(i / cols) * cellH;
    atlas.blit(entry.painter, cx, cy);
    pending.push({ name: entry.name, rect: new Rectangle(cx, cy, cellW, cellH) });
  });
  tex = painterToTexture(atlas);
  for (const p of pending) {
    frames[p.name] = frames[p.name] ?? [];
    frames[p.name].push(new Texture({ source: tex.source, frame: p.rect }));
  }
  void prefix;
  return {
    frames,
    frameW: cellW,
    frameH: cellH,
    anchorX: sheet.centerX / cellW,
    anchorY: sheet.groundY / cellH,
  };
}

export interface RiderRuntime {
  frames: Record<string, Texture[]>;
  anchorX: number;
  anchorY: number;
  frameW: number;
  frameH: number;
}

function riderToRuntime(sheet: RiderSprites): RiderRuntime {
  const all: { name: string; painter: Painter }[] = [];
  for (const [name, arr] of Object.entries(sheet.anims)) {
    for (const f of arr) all.push({ name, painter: f });
  }
  const cellW = Math.max(sheet.frameW, ...all.map((e) => e.painter.w));
  const cellH = Math.max(sheet.frameH, ...all.map((e) => e.painter.h));
  const cols = 4;
  const rows = Math.ceil(all.length / cols);
  const atlas = new Painter(cols * cellW, rows * cellH);
  const frames: Record<string, Texture[]> = {};
  const pending: { name: string; rect: Rectangle }[] = [];
  all.forEach((entry, i) => {
    const cx = (i % cols) * cellW;
    const cy = Math.floor(i / cols) * cellH;
    atlas.blit(entry.painter, cx, cy);
    pending.push({ name: entry.name, rect: new Rectangle(cx, cy, cellW, cellH) });
  });
  const tex = painterToTexture(atlas);
  for (const p of pending) {
    frames[p.name] = frames[p.name] ?? [];
    frames[p.name].push(new Texture({ source: tex.source, frame: p.rect }));
  }
  return {
    frames,
    anchorX: sheet.centerX / cellW,
    anchorY: sheet.groundY / cellH,
    frameW: cellW,
    frameH: cellH,
  };
}

export const HERO_IDS = ['guanyu', 'zhangfei', 'zhaoyun', 'huangzhong', 'weiyan'];
export const ENEMY_IDS = [
  'soldier', 'spearman', 'archer', 'brute', 'assassin',
  'lidian', 'xiahoudun', 'xuchu', 'caoren', 'chunyu',
  'yanming', 'xiahoujie', 'zhangliao', 'xuhuang', 'lubu', 'caocao',
];

// Integer-ish upscale: frames land on a predictable grid and the atlas stays tidy.
const FIGHTER_SCALE = 1.2;

/**
 * Character sheets are expensive to rasterise (~0.7 s each), so they are built
 * lazily and pumped a little at a time while a stage card is on screen. That
 * keeps the page responsive and never blocks the first playable frame.
 */
export class SpriteBank {
  private static sheets = new Map<string, RuntimeSheet>();
  private static riders = new Map<string, RiderRuntime>();
  private static queue: string[] = [];
  private static ready = false;

  static isReady(): boolean {
    return this.ready;
  }

  static init(): void {
    this.ready = true;
  }

  static has(key: string): boolean {
    return this.sheets.has(key);
  }

  /** Build one sheet right now (blocking, ~0.7 s). */
  static ensure(key: string): void {
    if (this.sheets.has(key)) return;
    try {
      this.build(key);
    } catch (err) {
      console.error(`SpriteBank: failed to build ${key}`, err);
      // fall back to a known-good sheet so the round can still be played
      if (!this.sheets.has('enemy:soldier')) this.build('enemy:soldier');
      const fallback = key.startsWith('enemy:') ? 'enemy:soldier' : 'hero:guanyu';
      if (fallback !== key) this.sheets.set(key, this.sheets.get(fallback)!);
    }
  }

  private static build(key: string): void {
    if (key.startsWith('hero:')) {
      const id = key.slice(5);
      this.sheets.set(key, sheetToRuntime(buildFighterSheet(Chars.hero(id as never), { scale: FIGHTER_SCALE })));
      this.riders.set(key, riderToRuntime(buildRiderSheet(Chars.hero(id as never))));
    } else if (key.startsWith('enemy:')) {
      const id = key.slice(6);
      this.sheets.set(key, sheetToRuntime(buildFighterSheet(Chars.enemy(mapEnemyVisual(id)), { scale: FIGHTER_SCALE })));
    }
  }

  /** Queue sheets for incremental building. */
  static queueKeys(keys: string[]): void {
    for (const k of keys) {
      if (!this.sheets.has(k) && !this.queue.includes(k)) this.queue.push(k);
    }
  }

  static pending(): string[] {
    return [...this.queue];
  }

  /** Build queued sheets for up to `budgetMs`; returns true when the queue is empty. */
  static pump(budgetMs = 12): boolean {
    const start = Date.now();
    while (this.queue.length > 0) {
      this.ensure(this.queue[0]);
      this.queue.shift();
      if (Date.now() - start > budgetMs) break;
    }
    return this.queue.length === 0;
  }

  static sheet(key: string): RuntimeSheet | undefined {
    return this.sheets.get(key);
  }

  static rider(key: string): RiderRuntime | undefined {
    return this.riders.get(key);
  }

  static anims(key: string): Record<string, Texture[]> | undefined {
    return this.sheets.get(key)?.frames;
  }
}

const ENEMY_VISUAL: Record<string, string> = {
  lidian: 'lidian',
  xiahoudun: 'xiahoudun',
  xuchu: 'xuchu',
  caoren: 'caoren',
  chunyu: 'chunyu',
  yanming: 'chunyu',
  xiahoujie: 'lidian',
  zhangliao: 'caoren',
  xuhuang: 'chunyu',
  lubu: 'caoren',
  caocao: 'xuchu',
};

export function mapEnemyVisual(id: string): string {
  return ENEMY_VISUAL[id] ?? id;
}

export const ANIM_FPS: Record<AnimName | string, number> = {
  idle: 5,
  walk: 9,
  run: 13,
  jump: 9,
  attack1: 14,
  attack2: 14,
  attack3: 14,
  finisher: 13,
  jumpattack: 12,
  dash: 13,
  dashattack: 14,
  hurt: 10,
  down: 6,
  getup: 10,
  guard: 6,
  special: 14,
  musou: 16,
  grab: 6,
  throw: 12,
  victory: 5,
  mount: 10,
};

/** A character sprite: base image plus an additive flash copy for hit feedback. */
export class FighterSprite {
  public container = new Container();
  public base = new Sprite();
  public flash = new Sprite();
  private sheet: RuntimeSheet;
  private anim = 'idle';
  private frame = 0;
  private timer = 0;

  constructor(sheetKey: string) {
    // Never throw from a render path: build the sheet on demand instead.
    SpriteBank.ensure(sheetKey);
    const sheet = SpriteBank.sheet(sheetKey);
    if (!sheet) throw new Error(`missing sheet ${sheetKey}`);
    this.sheet = sheet;
    this.base.anchor.set(sheet.anchorX, sheet.anchorY);
    this.flash.anchor.set(sheet.anchorX, sheet.anchorY);
    this.flash.tint = 0xffffff;
    this.flash.blendMode = 'add';
    this.flash.alpha = 0.85;
    this.flash.visible = false;
    this.container.addChild(this.base, this.flash);
  }

  public setAnim(name: string, restart = false): void {
    if (this.anim !== name || restart) {
      this.anim = name;
      this.frame = 0;
      this.timer = 0;
    }
  }

  public update(dt: number, facing: 1 | -1): void {
    const list = this.sheet.frames[this.anim] ?? this.sheet.frames.idle;
    if (!list || list.length === 0) return;
    const fps = ANIM_FPS[this.anim] ?? 10;
    this.timer += dt * fps;
    while (this.timer >= 1) {
      this.timer -= 1;
      this.frame = (this.frame + 1) % list.length;
    }
    const tex = list[Math.min(this.frame, list.length - 1)];
    this.base.texture = tex;
    this.flash.texture = tex;
    const sx = facing;
    this.base.scale.x = sx;
    this.flash.scale.x = sx;
  }

  public frameIndex(): number {
    return this.frame;
  }

  public setFlash(on: boolean): void {
    this.flash.visible = on;
  }

  public setAlpha(a: number): void {
    this.container.alpha = a;
  }
}

/** Mounted sprite: a horse + rider sheet with the same flash treatment. */
export class RiderSprite {
  public container = new Container();
  public base = new Sprite();
  public flash = new Sprite();
  private sheet: RiderRuntime;
  private anim = 'idle';
  private frame = 0;
  private timer = 0;

  constructor(sheetKey: string) {
    SpriteBank.ensure(sheetKey);
    const sheet = SpriteBank.rider(sheetKey);
    if (!sheet) throw new Error(`missing rider sheet ${sheetKey}`);
    this.sheet = sheet;
    this.base.anchor.set(sheet.anchorX, sheet.anchorY);
    this.flash.anchor.set(sheet.anchorX, sheet.anchorY);
    this.flash.blendMode = 'add';
    this.flash.alpha = 0.85;
    this.flash.visible = false;
    this.container.addChild(this.base, this.flash);
  }

  public update(dt: number, facing: 1 | -1, state: string): void {
    const anim = state.startsWith('MOUNTED_CHARGE') ? 'run' : state.startsWith('MOUNTED_') ? 'walk' : 'idle';
    if (anim !== this.anim) {
      this.anim = anim;
      this.frame = 0;
      this.timer = 0;
    }
    const list = this.sheet.frames[anim] ?? this.sheet.frames.idle;
    if (!list || list.length === 0) return;
    this.timer += dt * (ANIM_FPS[anim] ?? 8) * 3;
    while (this.timer >= 1) {
      this.timer -= 1;
      this.frame = (this.frame + 1) % list.length;
    }
    const tex = list[Math.min(this.frame, list.length - 1)];
    this.base.texture = tex;
    this.flash.texture = tex;
    this.base.scale.x = facing;
    this.flash.scale.x = facing;
  }

  public setFlash(on: boolean): void {
    this.flash.visible = on;
  }
}

/** Static image helper: turns a painter into a sprite anchored at its bottom centre. */
export function painterSprite(p: Painter, anchorX = 0.5, anchorY = 1): Sprite {
  const tex = painterToTexture(p);
  const s = new Sprite(tex);
  s.anchor.set(anchorX, anchorY);
  return s;
}

export function painterTexture(p: Painter): Texture {
  return painterToTexture(p);
}
