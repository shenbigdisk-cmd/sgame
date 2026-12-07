/* Drives the real Game state machine headlessly and asserts that every screen
   actually renders something. This is the test that would have caught the
   "black screen" bug (state forced to TITLE while the title was invisible).
   Usage: npx tsx tools/bootcheck.ts */
import { createCanvas } from './domsim';

const g = globalThis as any;
const canvases: any[] = [];
const baseCreate = createCanvas.document.createElement;
g.window = g;
g.document = {
  ...createCanvas.document,
  createElement(tag: string) {
    const c = (baseCreate as any)(tag);
    if (tag === 'canvas') canvases.push(c);
    return c;
  },
};
Object.defineProperty(g, 'navigator', { value: { userAgent: 'node', maxTouchPoints: 0, getGamepads: () => [] }, configurable: true });
g.HTMLCanvasElement = createCanvas.HTMLCanvasElement;
g.devicePixelRatio = 1;
g.innerWidth = 1280;
g.innerHeight = 720;
g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
g.addEventListener = () => {};
g.removeEventListener = () => {};

async function main() {
  const { SpriteBank } = await import('../src/art/SpriteBank');
  SpriteBank.init();

  const { World } = await import('../src/world/World');
  const { STAGES } = await import('../src/world/Stages');
  const { Input } = await import('../src/core/Input');
  const { Audio } = await import('../src/core/Audio');
  const { FIXED_DT, VIEW_WIDTH, VIEW_HEIGHT } = await import('../src/core/types');
  const { drawHudToPainter } = await import('../src/ui/HudPainter');
  const { Painter } = await import('../src/art/Painter');
  const { BootScreen } = await import('../src/ui/Boot');
  const { BonusScreen } = await import('../src/ui/Bonus');

  const problems: string[] = [];

  // ---- 1. boot loader must finish and report progress ----
  const boot = new BootScreen();
  let frames = 0;
  while (!boot.update() && frames < 4000) frames++;
  console.log(`boot loader: finished=${boot.finished} after ${frames} pumped frames`);
  if (!boot.finished) problems.push('boot loader never finished');
  const missing = SpriteBank.pending();
  if (missing.length) problems.push(`sheets still pending after boot: ${missing.join(',')}`);

  // ---- 2. gameplay world: every round must load and simulate ----
  const input = new Input();
  const audio = new Audio();
  for (let idx = 0; idx < STAGES.length; idx++) {
    const world = new World();
    try {
      world.load(STAGES[idx], 'guanyu');
    } catch (e) {
      problems.push(`stage ${idx + 1} failed to load: ${(e as Error).message}`);
      continue;
    }
    const p = world.player;
    if (!p) {
      problems.push(`stage ${idx + 1} has no player`);
      continue;
    }
    // run until the first wave blocks the road (or 20s of walking)
    let sawWave = false;
    for (let i = 0; i < 1200; i++) {
      input.setTouchAxis(world.waveLocked ? 0 : 1, 0);
      if (i % 9 === 0) input.setTouchButton('attack', true);
      else if (i % 9 === 3) input.setTouchButton('attack', false);
      input.update();
      p.hp = p.maxHp;
      world.update(FIXED_DT, input, audio);
      for (const ev of world.takeEvents()) if (ev.type === 'wave-start') sawWave = true;
      if (sawWave) break;
    }
    // stage visuals: at least the layers and the props exist
    if (!world.stage || !world.stage.bands || world.stage.bands.length !== 5) {
      problems.push(`stage ${idx + 1} scenery layers missing`);
    }
    if (!sawWave || world.enemies.length === 0) {
      problems.push(`stage ${idx + 1} never produced a wave (sawWave=${sawWave})`);
    }
    console.log(
      `stage ${idx + 1}: theme=${STAGES[idx].theme} props=${world.stage.props.length} ` +
        `enemies=${world.enemies.length} cam=${Math.round(world.camera.x)} hp=${p.hp}`
    );
  }

  // ---- 3. HUD painter must actually put ink on the canvas ----
  const hud = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
  drawHudToPainter(hud, {
    hero: 'guanyu',
    stage: 'ROUND 1  BATTLE OF BOWANG',
    cn: '博望坡',
    score: 12345,
    lives: 3,
    hp: 180,
    maxHp: 210,
    musou: 40,
    combo: 5,
    boss: { name: 'LI DIAN', cn: '李典', ratio: 0.7, badge: 'lidian' },
    go: false,
  });
  let ink = 0;
  for (let i = 3; i < hud.data.length; i += 4) if (hud.data[i] > 0) ink++;
  console.log(`hud ink pixels: ${ink}`);
  if (ink < 2000) problems.push('HUD painter drew (almost) nothing');

  // ---- 4. bonus interlude ----
  const bonus = new BonusScreen();
  bonus.start('zhaoyu' as never);
  let ended = false;
  for (let i = 0; i < 60 * 30 && !ended; i++) ended = bonus.update(i % 3 === 0);
  console.log(`bonus stage: ended=${ended} score=${bonus.score} heal=${bonus.heal}`);
  if (!ended) problems.push('bonus stage never ended');

  // ---- 5. renderer canvases: no throw from the Pixi-free paths ----
  console.log(`canvas elements requested: ${canvases.length}`);

  // ---- 6. the real Game state machine: BOOT -> TITLE -> SELECT -> stage ----
  const { Game: GameClass } = await import('../src/core/Game');
  const fakeApp = {
    stage: { addChild() {}, addChildAt() {} },
    canvas: { style: {} as Record<string, string> },
    ticker: { add: () => {} },
  } as any;
  const GameCtor = GameClass as unknown as new (app: any) => any;
  let game: any;
  try {
    game = new GameCtor(fakeApp);
  } catch (e) {
    problems.push(`Game constructor threw: ${(e as Error).message}`);
    game = null;
  }
  if (game) {
    const boot = game.peek();
    if (boot.state !== 'BOOT') problems.push(`game should start in BOOT, was ${boot.state}`);

    // pump the loader until the title shows up
    let guard = 0;
    while (game.peek().state === 'BOOT' && guard++ < 5000) game.stepOnce();
    const title = game.peek();
    console.log(`after boot: state=${title.state} titleVisible=${title.visible.title} bootVisible=${title.visible.boot}`);
    if (title.state !== 'TITLE') problems.push(`boot did not hand over to TITLE (state=${title.state})`);
    if (!title.visible.title) problems.push('TITLE state but the title screen is not visible (black screen!)');
    if (title.visible.boot) problems.push('boot loader still visible on the title screen');

    // press start -> character select
    (game as any).input.setTouchButton('start', true);
    game.stepOnce();
    for (let i = 0; i < 40; i++) game.stepOnce();
    const sel = game.peek();
    console.log(`after start: state=${sel.state} selectVisible=${sel.visible.select}`);
    if (sel.state !== 'SELECT') problems.push(`start did not open character select (state=${sel.state})`);
    if (!sel.visible.select) problems.push('character select is not visible');
    if (sel.visible.title) problems.push('title screen is still drawn over character select');

    // confirm -> stage card -> playing
    (game as any).input.setTouchButton('start', false);
    game.stepOnce();
    (game as any).input.setTouchButton('attack', true);
    game.stepOnce();
    (game as any).input.setTouchButton('attack', false);
    for (let i = 0; i < 30; i++) game.stepOnce();
    const card = game.peek();
    console.log(`after confirm: state=${card.state} cardVisible=${card.visible.card}`);
    if (card.state !== 'STAGE_CARD') problems.push(`confirm did not reach the stage card (state=${card.state})`);

    let g2 = 0;
    while (game.peek().state === 'STAGE_CARD' && g2++ < 600) game.stepOnce();
    const play = game.peek();
    console.log(`playing: state=${play.state} world=${play.visible.world} hud=${play.visible.hud} hero=${play.hero}`);
    if (play.state !== 'PLAYING') problems.push(`stage card did not start play (state=${play.state})`);
    if (!play.visible.world) problems.push('world layer is not visible while playing');
    if (!play.visible.hud) problems.push('HUD is not visible while playing');
  }

  if (problems.length) {
    console.error('\nFAILURES:');
    for (const p of problems) console.error(' - ' + p);
    process.exit(1);
  }
  console.log('\nALL CHECKS PASSED');
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
