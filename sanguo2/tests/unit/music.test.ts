// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isMusicEnabled, setMusicEnabled, toggleMusic } from '@client/music';
import { playSfx } from '@client/sfx';

describe('背景音乐', () => {
  beforeEach(() => {
    setMusicEnabled(false);
    vi.useRealTimers();
  });

  it('默认关闭，开启后可关闭', () => {
    expect(isMusicEnabled()).toBe(false);
    setMusicEnabled(true);
    expect(isMusicEnabled()).toBe(true);
    setMusicEnabled(false);
    expect(isMusicEnabled()).toBe(false);
  });

  it('toggleMusic 返回新状态', () => {
    setMusicEnabled(false);
    expect(toggleMusic()).toBe(true);
    expect(toggleMusic()).toBe(false);
  });

  it('没有 AudioContext 时静默降级', () => {
    expect(() => {
      setMusicEnabled(true);
      playSfx('click');
      setMusicEnabled(false);
    }).not.toThrow();
  });
});
