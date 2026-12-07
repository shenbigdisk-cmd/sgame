/* Headless campaign simulation: a simple bot plays stage <n> to the boss.
   Usage: npx tsx tools/sim.ts <stageIdx> <hero> [maxSeconds] [--verbose] */
import { createCanvas } from './domsim';

const g = globalThis as any;
g.window = g;
g.document = createCanvas.document;
Object.defineProperty(g, 'navigator', { value: { userAgent: 'node', maxTouchPoints: 0 }, configurable: true });
g.HTMLCanvasElement = createCanvas.HTMLCanvasElement;
g.devicePixelRatio = 1;
g.matchMedia = () => ({ matches: false });
g.addEventListener = () => {};
g.removeEventListener = () => {};

async function main() {
  const { SpriteBank } = await import('../src/art/SpriteBank');
  SpriteBank.init();
  SpriteBank.ensure(`hero:${process.argv[3] ?? 'guanyu'}`);
  for (const e of ['soldier','spearman','archer','brute','assassin']) SpriteBank.ensure(`enemy:${e}`);
  for (const k of ['lidian','xiahoudun','xuchu','caoren','chunyu','yanming','xiahoujie','zhangliao','xuhuang','lubu','caocao']) SpriteBank.ensure(`enemy:${k}`);
  const { Input } = await import('../src/core/Input');
  const { Audio } = await import('../src/core/Audio');
  const { World } = await import('../src/world/World');
  const { STAGES } = await import('../src/world/Stages');
  const { FIXED_DT, Z_MIN, Z_MAX } = await import('../src/core/types');

  const stageIdx = Number(process.argv[2] ?? 0);
  const hero = (process.argv[3] ?? 'guanyu') as any;
  const maxSeconds = Number(process.argv[4] ?? 300);
  const verbose = process.argv.includes('--verbose');

  const input = new Input();
  const audio = new Audio();
  const world = new World();
  world.load(STAGES[stageIdx], hero);
  const p = world.player;

  const log: string[] = [];
  let bossSeen = false;
  let bossDown = false;
  let frames = 0;
  let attackTimer = 0;

  const pressOnce = (b: 'attack' | 'jump' | 'special') => {
    input.setTouchButton(b, true);
    attackTimer = 3;
  };

  for (let i = 0; i < 60 * maxSeconds; i++) {
    frames = i;
    if (attackTimer > 0) {
      attackTimer--;
      if (attackTimer === 0) input.setTouchButton('attack', false);
    }
    // ---- bot brain ----
    let target: any = null;
    let bestD = Infinity;
    for (const e of world.enemies) {
      if (e.dying) continue;
      const d = Math.abs(e.x - p.x) + Math.abs(e.z - p.z) * 2;
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    let ax = 0;
    let az = 0;
    if (target) {
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const inReach = Math.abs(dx) < 34 && Math.abs(dz) < 12;
      if (!inReach) {
        ax = Math.abs(dx) > 6 ? Math.sign(dx) : 0;
        az = Math.abs(dz) > 3 ? Math.sign(dz) : 0;
      } else if (attackTimer === 0) {
        if (p.musou >= p.maxMusou && Math.random() < 0.2) pressOnce('special');
        else pressOnce('attack');
      }
    } else if (!world.waveLocked) {
      ax = 1;
      az = 0;
    }
    input.setTouchAxis(ax, az);
    input.update();
    if (verbose) p.hp = p.maxHp;
    world.update(FIXED_DT, input, audio);
    for (const ev of world.takeEvents()) {
      if (ev.type === 'boss-appear') {
        bossSeen = true;
        log.push(`boss appear @${(i / 60).toFixed(1)}s`);
      }
      if (ev.type === 'boss-down') {
        bossDown = true;
        log.push(`boss down @${(i / 60).toFixed(1)}s`);
      }
      if (ev.type === 'go') log.push(`GO @${(i / 60).toFixed(1)}s waveIndex=${world.waveIndex}`);
      if (ev.type === 'finale-appear') log.push(`finale ${ev.enemy.name} @${(i / 60).toFixed(1)}s`);
      if (ev.type === 'boss-escape') log.push(`boss escaped @${(i / 60).toFixed(1)}s`);
    }
    if (p.deadFlag) {
      log.push('player died');
      break;
    }
    // avoid endless stalls in the harness
    if (bossDown && !world.finaleActive) break;
    if (world.escaped) break;
  }

  console.log(`stage=${stageIdx} hero=${hero} time=${(frames / 60).toFixed(1)}s`);
  console.log(log.join('\n'));
  console.log(
    JSON.stringify({
      cam: Math.round(world.camera.x),
      waveIndex: world.waveIndex,
      bossSeen,
      bossDown,
      enemies: world.enemies.length,
      playerState: p.state,
      hp: p.hp,
      score: world.player.score,
      combo: world.player.combo,
      width: world.script.width,
      zBounds: [Z_MIN, Z_MAX],
    })
  );
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
