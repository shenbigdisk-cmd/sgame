// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { isSfxEnabled, playSfx, setSfxEnabled } from '@client/sfx';
import { sfxOn, toggleSfx } from '@client/store';

describe('音效开关', () => {
  it('默认开启，可切换', () => {
    expect(isSfxEnabled()).toBe(true);
    setSfxEnabled(false);
    expect(isSfxEnabled()).toBe(false);
    setSfxEnabled(true);
  });

  it('store 的 toggleSfx 与底层状态同步', () => {
    const before = sfxOn.value;
    toggleSfx();
    expect(sfxOn.value).toBe(!before);
    expect(isSfxEnabled()).toBe(sfxOn.value);
    toggleSfx();
    expect(sfxOn.value).toBe(before);
  });

  it('无 AudioContext 时播放不抛错', () => {
    expect(() => playSfx('click')).not.toThrow();
    expect(() => playSfx('capture')).not.toThrow();
  });
});
