import { describe, expect, it } from 'vitest';
import { FC_PALETTE, nearestFcColor } from '@render/portraits';

describe('FC 头像调色板', () => {
  it('调色板恰好 16 色且都是合法十六进制', () => {
    expect(FC_PALETTE.length).toBe(16);
    for (const c of FC_PALETTE) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(FC_PALETTE).size).toBe(16);
  });

  it('颜色吸附：完全命中时不改色', () => {
    for (const c of FC_PALETTE) expect(nearestFcColor(c)).toBe(c);
  });

  it('近似色吸到最近一格，远色也落在调色板内', () => {
    // 接近纯黑的深蓝 → 黑
    expect(nearestFcColor('#000010')).toBe('#000000');
    // 接近肤色的橙 → 肤色档
    expect(nearestFcColor('#f0c49a')).toBe('#f0c49a');
    const near = nearestFcColor('#c8382d');
    expect(FC_PALETTE).toContain(near);
    // 任意随机色都必须在调色板内
    for (const c of ['#60e520', '#0010b8', '#e87810', '#7d4aff']) {
      expect(FC_PALETTE).toContain(nearestFcColor(c));
    }
  });

  it('三段亮度同一色相不会吸到同一格', () => {
    expect(nearestFcColor('#8a5a3a')).not.toBe(nearestFcColor('#f7e0c0'));
  });
});
