/* Offline frame compositor: renders a real gameplay frame to PNG without a browser.
   Usage: npx tsx tools/render.ts <stageIdx> <hero> [frames] */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createCanvas } from './domsim';

const g = globalThis as any;
g.window = g;
g.document = createCanvas.document;
Object.defineProperty(g, 'navigator', { value: { userAgent: 'node' }, configurable: true });
g.HTMLCanvasElement = createCanvas.HTMLCanvasElement;
g.devicePixelRatio = 1;
g.matchMedia = () => ({ matches: false });
g.addEventListener = () => {};
g.removeEventListener = () => {};

import { Painter } from '../src/art/Painter';
import { buildScenery } from '../src/art/Scenery';

function crc32(buf: Buffer): number {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = t[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const ty = Buffer.from(type, 'ascii');
  const cb = Buffer.alloc(4);
  cb.writeUInt32BE(crc32(Buffer.concat([ty, data])));
  return Buffer.concat([len, ty, data, cb]);
}
export function writePng(p: Painter, path: string, scale = 1) {
  const W = p.w * scale;
  const H = p.h * scale;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  let o = 0;
  for (let y = 0; y < H; y++) {
    raw[o++] = 0;
    for (let x = 0; x < W; x++) {
      const i = (Math.floor(y / scale) * p.w + Math.floor(x / scale)) * 4;
      raw[o++] = p.data[i];
      raw[o++] = p.data[i + 1];
      raw[o++] = p.data[i + 2];
      raw[o++] = p.data[i + 3];
    }
  }
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(W, 0);
  ih.writeUInt32BE(H, 4);
  ih[8] = 8;
  ih[9] = 6;
  fs.writeFileSync(
    path,
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ih),
      chunk('IDAT', zlib.deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ])
  );
}

async function main() {
  const { SpriteBank, ANIM_FPS } = await import('../src/art/SpriteBank');
  SpriteBank.init();
  SpriteBank.ensure(`hero:${process.argv[3] ?? 'guanyu'}`);
  for (const e of ['soldier','spearman','archer','brute','assassin']) SpriteBank.ensure(`enemy:${e}`);
  for (const k of ['lidian','xiahoudun','xuchu','caoren','chunyu','yanming','xiahoujie','zhangliao','xuhuang','lubu','caocao']) SpriteBank.ensure(`enemy:${k}`);
  const { Input } = await import('../src/core/Input');
  const { Audio } = await import('../src/core/Audio');
  const { World } = await import('../src/world/World');
  const { STAGES } = await import('../src/world/Stages');
  const { FIXED_DT, VIEW_WIDTH, VIEW_HEIGHT, HORIZON_Y } = await import('../src/core/types');
  const { drawHudToPainter } = await import('../src/ui/HudPainter');
  const { buildFighterSheet } = await import('../src/art/FighterArt');
  const { Chars } = await import('../src/art/Chars');

  const stageIdx = Number(process.argv[2] ?? 0);
  const hero = (process.argv[3] ?? 'guanyu') as any;
  const frames = Number(process.argv[4] ?? 600);
  const script = STAGES[stageIdx];

  const input = new Input();
  const audio = new Audio();
  const world = new World();
  world.load(script, hero);
  const p = world.player;
  p.x = 260;

  let bossSeen = false;
  const bossMode = process.argv.includes('--boss');
  for (let i = 0; i < frames; i++) {
    input.setTouchAxis(i % 220 < 200 ? 1 : 0, 0);
    if (i % 10 === 0) input.setTouchButton('attack', true);
    else if (i % 10 === 3) input.setTouchButton('attack', false);
    input.update();
    p.hp = p.maxHp; // keep the demo frame alive
    world.update(FIXED_DT, input, audio);
    for (const ev of world.takeEvents()) if (ev.type === 'boss-appear') bossSeen = true;
    if (bossMode) {
      // fast-forward: clear the grunt waves instantly, stop once the boss is on screen
      for (const e of world.enemies) if (!e.isBoss && !e.dying) e.hurt(999, 0, 0, 4, true, 0);
      if (bossSeen && world.boss) {
        for (let k = 0; k < 40; k++) {
          world.update(FIXED_DT, input, audio);
        }
        break;
      }
    } else if (bossSeen) {
      break;
    }
  }

  // ---- compose the frame by hand (mirrors what Pixi does on screen) ----
  const out = new Painter(VIEW_WIDTH, VIEW_HEIGHT);
  const camX = Math.round(world.camera.x);
  const layers = buildScenery(script.theme, 7);
  const tile = (src: Painter, parallax: number, y = 0) => {
    const off = Math.round((camX * parallax) % src.w);
    for (let x = -off; x < VIEW_WIDTH; x += src.w) out.blit(src, x, y);
  };
  tile(layers.sky, 0);
  tile(layers.far, 0.25);
  tile(layers.mid, 0.55);
  tile(layers.near, 0.8);
  tile(layers.ground, 1);

  // props (sorted with actors by z)
  type Item = { z: number; draw: () => void };
  const items: Item[] = [];
  for (const pr of world.stage.props) {
    if (pr.broken) continue;
    const art = (await import('../src/art/StageProps')) as any;
    const fn = { crate: () => art.drawCrate(false), barrel: () => art.drawBarrel(), tent: () => art.drawTent(), tree: () => art.drawTree(), lantern: () => art.drawLantern(), hay: () => art.drawHaystack(), rock: () => art.drawRock() }[pr.kind] ?? (() => art.drawCrate(false));
    items.push({ z: pr.z, draw: () => out.blit(fn(), Math.round(pr.x - camX - fn().w / 2), Math.round(pr.z - fn().h)) });
  }
  for (const h of world.stage.horses) {
    if (h.used) continue;
    const art = (await import('../src/art/StageProps')).drawHorseProp(0);
    items.push({ z: h.z, draw: () => out.blit(art, Math.round(h.x - camX - art.w / 2), Math.round(h.z - art.h)) });
  }

  const drawFighter = (f: typeof p, sheetKey: string, mounted: boolean) => {
    const chars = sheetKey.startsWith('enemy:')
      ? Chars.enemy(sheetKey.slice(6))
      : Chars.hero((f as any).heroId ?? hero);
    const sheet = buildFighterSheet(chars, { scale: 1.35 });
    items.push({
      z: f.z,
      draw: () => {
        const sx = Math.round(f.x - camX);
        // shadow
        const sw = 22;
        out.ellipse(sx, Math.round(f.z), sw * (1 - Math.min(0.55, f.y / 140)), 6, 0x000000, 120);
        let frame: Painter | null = null;
        if (mounted) {
          const rider = buildFighterSheet(Chars.hero((f as any).heroId ?? hero), { scale: 1.35 });
          frame = rider.anims.idle[0];
        } else {
          const anim = f.animFor();
          const list = (sheet.anims as any)[anim] ?? sheet.anims.idle;
          const fps = (ANIM_FPS as any)[anim] ?? 10;
          const idx = Math.floor((f.stateTimer / 60) * fps) % list.length;
          frame = list[idx];
        }
        if (!frame) return;
        const art = f.facing === -1 ? frame.mirrorX() : frame;
        out.blit(art, sx - sheet.centerX, Math.round(f.z - f.y - sheet.groundY));
        if (f.flash > 0) {
          const flash = art.whitened(0.8);
          out.blitAlpha(flash, sx - sheet.centerX, Math.round(f.z - f.y - sheet.groundY), 0.6);
        }
      },
    });
  };
  for (const e of world.enemies) drawFighter(e as any, `enemy:${e.enemyKind}`, false);
  drawFighter(p as any, `hero:${hero}`, p.isMounted);

  items.sort((a, b) => a.z - b.z).forEach((it) => it.draw());

  // VFX are Pixi Text objects in the live game; the offline dump skips them.
  drawHudToPainter(out, {
    hero,
    stage: `ROUND ${script.id}  ${script.name}`,
    cn: script.cn,
    score: world.player.score,
    lives: 3,
    hp: world.player.hp,
    maxHp: world.player.maxHp,
    musou: world.player.musou,
    combo: world.player.combo,
    boss: world.boss
      ? { name: world.boss.name, cn: world.boss.cnName, ratio: world.bossRatio(), badge: world.boss.enemyKind }
      : null,
    go: world.goTimer > 0,
  });

  writePng(out, `/tmp/frame-${stageIdx}.png`, 2);
  console.log('wrote /tmp/frame-' + stageIdx + '.png  boss=' + bossSeen + ' cam=' + camX + ' enemies=' + world.enemies.length);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
