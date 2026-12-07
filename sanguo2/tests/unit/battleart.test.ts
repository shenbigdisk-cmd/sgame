// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { castleShape, castleSpriteLayout, getCastleArtUrl } from '@render/battleArt';

const grid = (cols: number, rows: number, cityCount: number): string[][] =>
  Array.from({ length: rows }, () =>
    Array.from({ length: cols }, (_, q) => (q >= cols - cityCount ? 'city' : 'plain')),
  );

describe('战场城郭立绘', () => {
  it('按地形找出城墙列数与城门行', () => {
    const shape = castleShape(grid(13, 9, 2));
    expect(shape).toBeDefined();
    expect(shape!.walls).toBe(2);
    expect(shape!.gateRow).toBe(4);
    expect(shape!.towers).toBe(2);
  });

  it('没有城墙格时返回 undefined（野战）', () => {
    const open = Array.from({ length: 9 }, () => Array.from({ length: 13 }, () => 'plain'));
    expect(castleShape(open)).toBeUndefined();
  });

  it('单列城墙只立一座城楼，水城带护城河', () => {
    const one = castleShape(
      Array.from({ length: 9 }, () => Array.from({ length: 13 }, (_, q) => (q === 12 ? 'city' : 'plain'))),
    );
    expect(one!.walls).toBe(1);
    expect(castleSpriteLayout(0x123456, one!).filter((b) => b.color === '#123456').length).toBeGreaterThan(0);
    const wet = castleShape(grid(13, 9, 2), { moat: true });
    const blocks = castleSpriteLayout(0xff0000, wet!);
    expect(blocks.some((b) => b.color === '#1f4a78')).toBe(true);
    expect(blocks.some((b) => b.y >= 37)).toBe(true);
  });

  it('主体、城门、垛口、旗帜都在画布 32×40 内', () => {
    const blocks = castleSpriteLayout(0xff0000, castleShape(grid(13, 9, 2))!);
    for (const b of blocks) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(32);
      expect(b.y + b.h).toBeLessThanOrEqual(40);
    }
    expect(blocks.some((b) => b.color === '#241a12')).toBe(true); // 城门洞
    expect(blocks.some((b) => b.color === '#ff0000')).toBe(true); // 旗帜
  });

  it('data URL 按外形缓存', () => {
    const shape = castleShape(grid(13, 9, 2), { moat: true })!;
    const a = getCastleArtUrl(0xabcdef, shape);
    expect(getCastleArtUrl(0xabcdef, shape)).toBe(a);
    if (a) expect(a.startsWith('data:image/')).toBe(true);
  });
});
