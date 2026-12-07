// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { dominantBranch, getUnitSpriteUrl, unitSpriteLayout } from '@render/units';

describe('战场部队小人', () => {
  it('三种兵种的像素布局互不相同，且都带阵营旗', () => {
    const sig = (b: 'inf' | 'archer' | 'cav') =>
      unitSpriteLayout(b, 0xff0000)
        .map((x) => `${x.x},${x.y},${x.w},${x.h},${x.color}`)
        .join('|');
    const inf = sig('inf');
    const archer = sig('archer');
    const cav = sig('cav');
    expect(new Set([inf, archer, cav]).size).toBe(3);
    for (const s of [inf, archer, cav]) {
      expect(s).toContain('#ff0000');
      expect(s.length).toBeGreaterThan(120);
    }
  });

  it('骑兵有马腿，步兵持盾，弓兵持弓', () => {
    const cav = unitSpriteLayout('cav', 0x00ff00).filter((b) => b.y >= 13 && b.w === 1);
    expect(cav.length).toBeGreaterThanOrEqual(4);
    const inf = unitSpriteLayout('inf', 0x00ff00).filter((b) => b.w === 2 && b.h === 7);
    expect(inf.length).toBe(1);
    const archer = unitSpriteLayout('archer', 0x00ff00).filter((b) => b.h === 9 && b.w === 1);
    expect(archer.length).toBe(1);
  });

  it('阵营色决定旗帜色，左右朝向互为镜像', () => {
    const right = unitSpriteLayout('inf', 0x123456);
    const left = unitSpriteLayout('inf', 0x123456, 'left');
    expect(right.at(-1)!.color).toBe('#123456');
    // 高度与尺寸不变，x 位置被镜像
    expect(right.map((b) => `${b.y},${b.w},${b.h}`)).toEqual(
      left.map((b) => `${b.y},${b.w},${b.h}`),
    );
    expect(right.some((b, i) => b.x !== left[i]!.x)).toBe(true);
  });

  it('按兵种+阵营色缓存，重复取用返回同一串', () => {
    const a = getUnitSpriteUrl('cav', 0xabcdef);
    expect(typeof a).toBe('string');
    expect(getUnitSpriteUrl('cav', 0xabcdef)).toBe(a);
    // happy-dom 无 canvas 实现时会是空串；真实浏览器里应为 data URL
    if (a) expect(a.startsWith('data:image/')).toBe(true);
  });

  it('主力兵种按配比取过半者，否则算步兵', () => {
    expect(dominantBranch({ inf: 6, archer: 2, cav: 2 })).toBe('inf');
    expect(dominantBranch({ inf: 2, archer: 6, cav: 2 })).toBe('archer');
    expect(dominantBranch({ inf: 2, archer: 2, cav: 6 })).toBe('cav');
    expect(dominantBranch({ inf: 0, archer: 0, cav: 0 })).toBe('inf');
    expect(dominantBranch({ inf: 4, archer: 4, cav: 2 })).toBe('inf');
  });
});
