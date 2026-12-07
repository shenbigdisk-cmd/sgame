/**
 * Offline tooling: no DOM, no canvas. A Painter is a plain byte buffer so we can
 * render every sprite sheet to PNG for visual review during development.
 */
import { Painter } from '../src/art/Painter';
import { FighterSprites, buildFighterSheet, buildRiderSheet } from '../src/art/FighterArt';
import { HEROES } from '../src/core/types';
import { Chars } from '../src/art/Chars';
import fs from 'node:fs';
import zlib from 'node:zlib';

function crc32(buf: Buffer): number {
  let c: number;
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crcBuf]);
}

export function painterToPng(p: Painter, scale = 1): Buffer {
  const W = p.w * scale;
  const H = p.h * scale;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  let o = 0;
  for (let y = 0; y < H; y++) {
    raw[o++] = 0;
    const sy = Math.floor(y / scale);
    for (let x = 0; x < W; x++) {
      const sx = Math.floor(x / scale);
      const i = (sy * p.w + sx) * 4;
      raw[o++] = p.data[i];
      raw[o++] = p.data[i + 1];
      raw[o++] = p.data[i + 2];
      raw[o++] = p.data[i + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function background(w: number, h: number): Painter {
  const p = new Painter(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = ((x >> 3) + (y >> 3)) % 2 === 0 ? 0x232a3d : 0x1b2130;
      p.px(x, y, c);
    }
  }
  return p;
}

function sheetOf(frames: Painter[], cellW: number, cellH: number, cols: number, scale = 2): Painter {
  const rows = Math.ceil(frames.length / cols);
  const p = background(cols * cellW, rows * cellH);
  frames.forEach((f, i) => {
    const cx = (i % cols) * cellW;
    const cy = Math.floor(i / cols) * cellH;
    p.blit(f, cx + Math.floor((cellW - f.w) / 2), cy + cellH - f.h);
  });
  return scale === 1 ? p : upscale(p, scale);
}

function upscale(p: Painter, s: number): Painter {
  const out = new Painter(p.w * s, p.h * s);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const i = (Math.floor(y / s) * p.w + Math.floor(x / s)) * 4;
      const j = (y * out.w + x) * 4;
      out.data[j] = p.data[i];
      out.data[j + 1] = p.data[i + 1];
      out.data[j + 2] = p.data[i + 2];
      out.data[j + 3] = p.data[i + 3];
    }
  }
  return out;
}

const outDir = new URL('./out/', import.meta.url).pathname;
fs.mkdirSync(outDir, { recursive: true });

// Roster of every character we want to look at
const roster: { key: string; chars: Chars }[] = [
  ...HEROES.map((h: { id: string }) => ({ key: h.id, chars: Chars.hero(h.id) })),
  { key: 'soldier', chars: Chars.enemy('soldier') },
  { key: 'spearman', chars: Chars.enemy('spearman') },
  { key: 'archer', chars: Chars.enemy('archer') },
  { key: 'brute', chars: Chars.enemy('brute') },
  { key: 'lidian', chars: Chars.enemy('lidian') },
  { key: 'xuchu', chars: Chars.enemy('xuchu') },
  { key: 'caocao', chars: Chars.enemy('caoren') },
  { key: 'assassin', chars: Chars.enemy('assassin') },
];

for (const entry of roster) {
  const sheet: FighterSprites = buildFighterSheet(entry.chars);
  const frames: Painter[] = [];
  const names: string[] = [];
  for (const [state, arr] of Object.entries(sheet.anims)) {
    for (const f of arr) {
      frames.push(f);
      names.push(state);
    }
  }
  fs.writeFileSync(`${outDir}${entry.key}.png`, painterToPng(sheetOf(frames, 96, 96, 6, 2)));
  fs.writeFileSync(`${outDir}${entry.key}-raw.png`, painterToPng(sheetOf(frames, 96, 96, 6, 1)));
  console.log(entry.key, names.length, 'frames');
}

{
  const rider = buildRiderSheet(Chars.hero('guanyu'));
  const frames: Painter[] = [];
  for (const arr of Object.values(rider.anims)) frames.push(...arr);
  fs.writeFileSync(`${outDir}rider.png`, painterToPng(sheetOf(frames, 130, 110, 3, 2)));
  console.log('rider', frames.length);
}

// a fun little mood board
{
  const p = new Painter(420, 120);
  p.rect(0, 0, 420, 120, 0x101624);
  const guan = buildFighterSheet(Chars.hero('guanyu')).anims.idle[0];
  const zhang = buildFighterSheet(Chars.hero('zhangfei')).anims.idle[0];
  const zhao = buildFighterSheet(Chars.hero('zhaoyun')).anims.idle[0];
  const sol = buildFighterSheet(Chars.enemy('soldier')).anims.idle[0];
  const li = buildFighterSheet(Chars.enemy('lidian')).anims.idle[0];
  p.blit(guan, 10, 120 - 54);
  p.blit(zhang, 80, 120 - 54);
  p.blit(zhao, 150, 120 - 54);
  p.blit(sol, 220, 120 - 54);
  p.blit(li, 280, 120 - 54);
  p.ellipse(40, 112, 30, 4, 0x000000, 120);
  p.ellipse(110, 112, 32, 4, 0x000000, 120);
  p.ellipse(180, 112, 30, 4, 0x000000, 120);
  p.ellipse(245, 112, 26, 4, 0x000000, 120);
  p.ellipse(315, 112, 34, 4, 0x000000, 120);
  fs.writeFileSync(`${outDir}moodboard.png`, painterToPng(p, 3));
}

console.log('wrote to', outDir);

// close-up inspection sheets
function closeup(chars: Chars, names: string[], file: string, scale = 5): void {
  const sheet = buildFighterSheet(chars);
  const p = background(names.length * 80, 80);
  names.forEach((n, i) => {
    const arr = (sheet.anims as Record<string, Painter[]>)[n];
    if (!arr) return;
    const f = arr[Math.min(1, arr.length - 1)];
    p.blit(f, i * 80 + 20, -14);
  });
  fs.writeFileSync(`${outDir}${file}`, painterToPng(p, scale));
}

closeup(Chars.hero('guanyu'), ['idle','walk','run','attack1','attack2','attack3'], 'zoom-guanyu.png', 5);
closeup(Chars.hero('zhangfei'), ['idle','walk','attack1','attack2','special'], 'zoom-zhangfei.png', 5);
closeup(Chars.enemy('soldier'), ['idle','walk','attack1','hurt'], 'zoom-soldier.png', 5);
closeup(Chars.enemy('lidian'), ['idle','walk','attack1','special'], 'zoom-lidian.png', 5);
