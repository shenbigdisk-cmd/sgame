import { describe, expect, it } from 'vitest';
import { castleLayout, castleVariant } from '@render/map/pixelArt';

describe('城池贴图差异化', () => {
  it('按地形与人口选外观：关隘优先、水城次之、再按人口', () => {
    expect(castleVariant('pass', 70000)).toBe('pass');
    expect(castleVariant('plain', 82000)).toBe('large');
    expect(castleVariant('plain', 26000)).toBe('small');
    expect(castleVariant('water', 24000)).toBe('water');
    expect(castleVariant('mountain', 52000)).toBe('large');
  });

  it('四种外观的像素块布局互不相同', () => {
    const variants = ['large', 'small', 'pass', 'water'] as const;
    const sigs = variants.map((v) =>
      castleLayout(0xff0000, v)
        .map((b) => `${b.x},${b.y},${b.w},${b.h},${b.color}`)
        .join('|'),
    );
    expect(new Set(sigs).size).toBe(4);
    for (const s of sigs) expect(s.length).toBeGreaterThan(80);
  });

  it('势力旗颜色跟着势力色走', () => {
    const red = castleLayout(0xff0000, 'small');
    const blue = castleLayout(0x0000ff, 'small');
    expect(red.at(-2)!.color).toBe('#ff0000');
    expect(blue.at(-2)!.color).toBe('#0000ff');
    expect(red.length).toBe(blue.length);
  });
});

describe('地图 FC 调色板', () => {
  it('陆地/海洋/沙地取暗色系，避免霓虹绿', async () => {
    const src = (await import('node:fs')).readFileSync('src/render/map/pixelArt.ts', 'utf8');
    // 陆地
    expect(src).toContain('#3a8f2a');
    expect(src).not.toContain('#60e520');
    // 海洋
    expect(src).toContain('#0a1a86');
    expect(src).not.toContain('#0010b8');
    // 沙地
    expect(src).toContain('#c46a12');
    expect(src).not.toContain('#e87810');
  });
});
